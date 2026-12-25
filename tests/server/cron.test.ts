import { afterEach, expect, test } from 'vitest';
import type { Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { advert, ALEX, find, letters, list, SAM, syncAll } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

const SECRET = 'a-made-up-secret-for-tests';
let world: World;
let alex: Browser;
let sam: Browser;
afterEach(() => world.close());

async function start(settings: Record<string, string> = { CRON_SECRET: SECRET }) {
  world = await startWorld(
    [
      { email: ALEX, name: 'Alex Morgan', emails: [...letters(5), advert('SAVE20', { receivedAt: Date.now() - 40 * 86_400_000 }), advert('OLD10', { ends: '1 October 2026', receivedAt: Date.UTC(2026, 8, 1) })] },
      { email: SAM, name: 'Sam Rivers', emails: letters(3) },
    ],
    settings,
  );
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  sam = await world.member('sam');
  await sam.addMailbox(SAM);
}

const daily = async (authorization?: string) => {
  const response = await world.browser().send('GET', '/api/cron/sync', { headers: authorization ? { authorization } : {} });
  return { status: response.status, body: await response.json() };
};
const count = async (table: string) => (await db.query<{ count: number }>(`select count(*)::int as count from one_inbox.${table}`))[0]!.count;

test('only somebody who knows the secret can start the daily check', async () => {
  await start();
  for (const wrong of [undefined, 'Bearer ', `Bearer ${SECRET}x`, SECRET, `bearer ${SECRET}`, 'Bearer undefined']) {
    expect(await daily(wrong)).toMatchObject({ status: 403, body: { error: { code: 'forbidden' } } });
  }
  // Being logged in is not enough either.
  expect((await alex.get('/api/cron/sync')).status).toBe(403);
  expect(await count('messages')).toBe(0);
});

test('without a secret there is no daily check', async () => {
  await start({});
  for (const guess of [undefined, 'Bearer ', 'Bearer undefined']) expect(await daily(guess)).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  expect(await count('messages')).toBe(0);
});

test('it checks everybody\'s mailboxes and says nothing about whose they are', async () => {
  await start();
  const { status, body } = await daily(`Bearer ${SECRET}`);
  expect(status).toBe(200);
  expect(body).toEqual({ cleared: { people: 0, sessions: 0, emails: 0 }, mailboxes: 2, added: 10, more: false });
  expect(await list(alex, 'box=all')).toHaveLength(7);
  expect(await list(sam, 'box=all')).toHaveLength(3);

  // One that needs its owner is left alone, the rest go on.
  world.microsoft.revoke(SAM);
  world.microsoft.expireAccessTokens(SAM);
  world.microsoft.deliver(ALEX, { ...letters(1)[0]!, subject: 'New' });
  expect((await daily(`Bearer ${SECRET}`)).body).toMatchObject({ mailboxes: 2, added: 1 });
  expect((await daily(`Bearer ${SECRET}`)).body).toMatchObject({ mailboxes: 1, added: 0 });
  expect((await sam.get<Me>('/api/me?today=2026-11-20')).body.accounts[0]).toMatchObject({ status: 'reconnect' });
});

test('people who have not been here for 90 days go, with everything of theirs', async () => {
  await start();
  await syncAll(alex);
  await syncAll(sam);
  const seen = (name: string, days: number) => db.query(`update one_inbox.users set seen_at = now() - $2 * interval '1 day' where name = $1`, [name, days]);
  const names = async () => (await db.query<{ name: string }>('select name from one_inbox.users order by name')).map(({ name }) => name);
  const [first, second] = await names();
  await seen(first!, 91);
  await seen(second!, 89);
  expect((await daily(`Bearer ${SECRET}`)).body).toMatchObject({ cleared: { people: 1 }, mailboxes: 1 });
  expect(await names()).toEqual([second]);
  expect([await count('accounts'), await count('sessions'), await count('messages')]).toEqual([1, 1, 3]);
  expect(await count('offers')).toBe(0);
  expect((await alex.get('/api/me?today=2026-11-20')).status).toBe(401);
  expect((await sam.get('/api/me?today=2026-11-20')).status).toBe(200);
});

test('old sessions go, and emails moved away long ago unless their code still works', async () => {
  await start();
  await syncAll(alex);
  await db.query(`insert into one_inbox.sessions (token_hash, user_id, expires_at) select 'old', id, now() - interval '1 second' from one_inbox.users limit 1`);
  const ids = await Promise.all(['Letter 1', 'Letter 2', 'Letter 3'].map(async (subject) => (await find(alex, subject)).id));
  const adverts = (await list(alex, 'box=promos')).map(({ id }) => id);
  await alex.post('/api/messages/actions', { ids: [ids[0], ids[1], ...adverts], action: 'archive' });
  await alex.post('/api/messages/actions', { ids: [ids[2]], action: 'trash' });
  expect((await daily(`Bearer ${SECRET}`)).body.cleared).toEqual({ people: 0, sessions: 1, emails: 0 });

  // Two archived letters and one deleted, one of them only just now.
  await db.query(`update one_inbox.messages set touched_at = now() - interval '31 days' where place <> 'inbox' and id <> $1`, [ids[1]]);
  expect((await daily(`Bearer ${SECRET}`)).body.cleared).toEqual({ people: 0, sessions: 0, emails: 3 });
  const left = await db.query<{ id: string }>(`select id from one_inbox.messages where place <> 'inbox'`);
  expect(left).toHaveLength(2);
  expect(left).toContainEqual({ id: ids[1] });
  expect((await alex.get(`/api/offers?today=${new Date().toISOString().slice(0, 10)}`)).body.items).toMatchObject([{ code: 'SAVE20' }]);
  expect(await list(alex, 'box=all')).toHaveLength(2);
});
