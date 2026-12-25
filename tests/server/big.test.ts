// Somebody with 20,000 emails, next to somebody else with as many. Everything on the screen stays quick.

import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Me, MessageSummary, Offer, Page } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { ALEX, SAM, WORK } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

const TODAY = '2026-11-20';
const MANY = 20_000;

let world: World;
let alex: Browser;
let accounts: string[];

beforeAll(async () => {
  world = await startWorld([ALEX, WORK, SAM].map((email) => ({ email, name: 'Somebody', emails: [] })));
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await alex.addMailbox(WORK);
  const sam = await world.member('sam');
  await sam.addMailbox(SAM);
  accounts = (await alex.get<Me>(`/api/me?today=${TODAY}`)).body.accounts.map(({ id }) => id);
  await fill(accounts);
  await fill([(await sam.get<Me>(`/api/me?today=${TODAY}`)).body.accounts[0]!.id]);
  // Alex has used half of the codes, and Sam none. The database guesses four or so while it has no
  // statistics, and a query that relies on that guess takes several times as long.
  await db.query(
    `insert into one_inbox.code_marks (user_id, store_key, code_key, status)
     select distinct user_id, store_key, code_key, 'used' from one_inbox.offers where account_id = any($1::uuid[]) and code_key like '%5'`,
    [accounts],
  );
}, 120_000);
afterAll(() => world.close());

/** An email every 13 minutes, half a year's worth. Two in five are adverts, and half of those have a code. */
async function fill(ids: string[]): Promise<void> {
  await db.query(
    `insert into one_inbox.messages (user_id, account_id, outlook_id, from_name, from_address, subject, preview, received_at,
       is_read, has_attachments, box, why, store, store_key, codes, deal, search, round)
     select a.user_id, a.id, 'made-up-' || n, 'Sender ' || n % 700, 'news@sender' || n % 700 || '.example', subject, preview,
       '2026-11-20T12:00:00Z'::timestamptz - n * interval '13 minutes', n % 3 > 0, n % 9 = 0,
       case when n % 5 < 2 then 'promos' else 'inbox' end, case when n % 5 < 2 then 'Selling something' end,
       'Sender ' || n % 700, 'sender' || n % 700 || '.example',
       case when n % 5 = 0 then array['CODE' || n % 2000] else '{}' end, case when n % 5 < 2 then '20% off' end,
       lower('Sender ' || n % 700 || ' news@sender' || n % 700 || '.example ' || subject || ' ' || preview), 1
     from generate_series(1, $2::int) n
     join one_inbox.accounts a on a.id = ($1::uuid[])[1 + n % cardinality($1::uuid[])]
     cross join lateral (select 'About the delivery number ' || n as subject,
       repeat('A few words about jackets, the garden and what else there is to say. ', 3) || n as preview) words`,
    [ids, MANY],
  );
  await db.query(
    `insert into one_inbox.offers (message_id, user_id, account_id, store, store_key, code, code_key, headline, expires_on, received_at)
     select id, user_id, account_id, store, store_key, codes[1], codes[1], deal,
       case when length(outlook_id) % 2 = 0 then received_at::date + 20 end, received_at
     from one_inbox.messages where account_id = any($1::uuid[]) and codes <> '{}'`,
    [ids],
  );
}

/** The quickest of five: what else this computer is doing meanwhile says nothing about us. */
async function time<T>(path: string): Promise<{ body: T; ms: number }> {
  let ms = Infinity;
  let body: T;
  for (let turn = 0; turn < 5; turn++) {
    const started = performance.now();
    const answer = await alex.get<T>(path);
    ms = Math.min(ms, performance.now() - started);
    expect(answer.status).toBe(200);
    body = answer.body;
  }
  if (process.env.SHOW_TIMES) console.log(`${ms.toFixed(1).padStart(7)} ms  ${path.slice(0, 90)}`);
  return { body: body!, ms };
}

test('the list, a page far down, and searching', async () => {
  const pages: [query: string, found: number][] = [
    ['box=inbox', 50],
    ['box=promos', 50],
    ['box=all&limit=100', 100],
    ['box=inbox&unread=1', 50],
    [`box=promos&accountId=${accounts[1]}`, 50],
    ['box=all&q=jackets', 50],
    ['box=all&q=delivery+number+19999', 1],
    ['box=all&q=nowhere+to+be+found', 0], // has to look at every single one
    [`box=inbox&unread=1&accountId=${accounts[0]}&q=nowhere`, 0],
  ];
  for (const [query, found] of pages) {
    const { body, ms } = await time<Page<MessageSummary>>(`/api/messages?${query}`);
    expect(body.items).toHaveLength(found);
    expect(ms, query).toBeLessThan(100);
  }
  const [far] = await db.query<{ id: string; received_at: Date }>(
    'select id, received_at from one_inbox.messages where user_id = (select user_id from one_inbox.accounts where id = $1) order by received_at desc offset 15000 limit 1',
    [accounts[0]],
  );
  const cursor = Buffer.from(`${far!.received_at.getTime()} ${far!.id}`).toString('base64url');
  const { body, ms } = await time<Page<MessageSummary>>(`/api/messages?box=inbox&cursor=${cursor}`);
  expect(body.items).toHaveLength(50);
  expect(ms).toBeLessThan(100);
});

test('the counts, and the codes', async () => {
  const me = await time<Me>(`/api/me?today=${TODAY}`);
  expect(me.body.accounts.reduce((sum, { loaded }) => sum + loaded, 0)).toBe(MANY);
  expect(me.ms).toBeLessThan(100);
  const active = await time<{ items: Offer[] }>(`/api/offers?today=${TODAY}`);
  expect(active.body.items).toHaveLength(me.body.counts.codes);
  expect(active.body.items.length).toBeGreaterThan(100);
  expect(active.ms).toBeLessThan(100);
  // Thousands in one answer, so this one may take longer. It is here for a query that goes badly wrong.
  const past = await time<{ items: Offer[] }>(`/api/offers?today=${TODAY}&show=past&q=sender`);
  expect(past.body.items.length).toBeGreaterThan(2000);
  expect(past.ms).toBeLessThan(500);
});
