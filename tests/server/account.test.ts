// What people can do with the mailboxes they have connected, their settings, and themselves.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Account, Me } from '../../lib/types.ts';
import { listAccounts, ownAccount } from '../../lib/server/accounts.ts';
import { db } from '../../lib/server/db.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let count = 0;
beforeAll(async () => {
  world = await startWorld();
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(() => world.close());

/** Somebody who is logged in and has connected this many mailboxes. */
async function member(mailboxes = 1): Promise<{ browser: Browser; userId: string; ids: string[] }> {
  const browser = await world.member(`person.${++count}`);
  const ids: string[] = [];
  for (let index = 0; index < mailboxes; index++) {
    const email = `box.${++count}@outlook.example`;
    world.microsoft.addMailbox({ email, name: 'Somebody' });
    ids.push((await browser.addMailbox(email)).searchParams.get('added')!);
  }
  return { browser, ids, userId: (await browser.get<Me>('/api/me')).body.user.id };
}

const me = async (browser: Browser) => (await browser.get<Me>('/api/me?today=2026-11-20')).body;

/** Puts an email in the database, as if it had been loaded. */
async function email(userId: string, accountId: string, values: { place?: string; box?: string; is_read?: boolean } = {}): Promise<string> {
  const { place = 'inbox', box = 'inbox', is_read = false } = values;
  const [message] = await db.query<{ id: string }>(
    `insert into one_inbox.messages (user_id, account_id, outlook_id, from_name, from_address, subject, preview, received_at, is_read,
       has_attachments, place, box, store, store_key, search, round)
     values ($1, $2, gen_random_uuid()::text, 'Harbour Books', 'news@harbour-books.example', 'Hello', '', '2026-11-20', $3, false, $4, $5, 'Harbour Books', 'harbour-books', '', 1)
     returning id`,
    [userId, accountId, is_read, place, box],
  );
  return message!.id;
}

test('unread, loaded and total are counted per mailbox, and oldest comes first', async () => {
  const { browser, userId, ids } = await member(2);
  const [first, second] = ids as [string, string];
  await email(userId, first);
  await email(userId, first);
  await email(userId, first, { is_read: true });
  await email(userId, first, { box: 'promos' });
  await email(userId, first, { place: 'archive' });
  await email(userId, second, { box: 'promos' });
  await email(userId, second, { box: 'promos', place: 'trash' });
  await db.query('update one_inbox.accounts set sync_loading = false, synced_at = $2, total = 9 where id = $1', [first, new Date('2026-11-20T12:00:00Z')]);

  const { accounts, counts } = await me(browser);
  expect(accounts.map(({ id }) => id)).toEqual([first, second]);
  expect(accounts[0]).toMatchObject({ status: 'ok', unread: 2, loaded: 4, total: 9, syncedAt: '2026-11-20T12:00:00.000Z' });
  expect(accounts[1]).toMatchObject({ status: 'syncing', unread: 0, loaded: 1, syncedAt: null });
  expect(counts).toEqual({ inboxUnread: 2, promosUnread: 2, codes: 0 });
  expect(await listAccounts(userId)).toEqual(accounts);
});

test('a problem shows while there is one, also while loading', async () => {
  const { browser, ids } = await member();
  await db.query(`update one_inbox.accounts set status = 'error', problem = 'Outlook is not answering.' where id = $1`, [ids[0]]);
  expect((await me(browser)).accounts).toMatchObject([{ status: 'error', problem: 'Outlook is not answering.' }]);
  await db.query(`update one_inbox.accounts set status = 'ok' where id = $1`, [ids[0]]);
  expect((await me(browser)).accounts).toMatchObject([{ status: 'syncing', problem: null }]);
});

test('a nickname', async () => {
  const { browser, ids } = await member();
  const path = `/api/accounts/${ids[0]}`;
  const name = async (nickname: unknown) => {
    const { status, body } = await browser.patch<Account>(path, { nickname });
    return status === 200 ? body.nickname : status;
  };
  expect(await name('  Old   shopping\n\taddress \u0000')).toBe('Old shopping address');
  expect((await me(browser)).accounts[0]!.nickname).toBe('Old shopping address');
  expect(await name('🎁'.repeat(40))).toBe('🎁'.repeat(40));
  expect(await name('x'.repeat(41))).toBe(400);
  expect(await name(` ${'x'.repeat(40)} `)).toBe('x'.repeat(40));
  expect(await name('half an emoji \uD83C')).toMatch(/^half an emoji/);
  for (const wrong of [5, true, ['x'], { x: 1 }]) expect(await name(wrong)).toBe(400);
  expect((await me(browser)).accounts[0]!.nickname).toMatch(/^half an emoji/);
  expect(await name('   ')).toBeNull();
  expect(await name('Back')).toBe('Back');
  expect(await name(null)).toBeNull();
});

test('a colour', async () => {
  const { browser, ids } = await member();
  const path = `/api/accounts/${ids[0]}`;
  expect((await browser.patch(path, { color: 11 })).body).toMatchObject({ id: ids[0], color: 11 });
  for (const color of [12, -1, 1.5, '3', null, [1], 1e99]) {
    const { status, body } = await browser.patch(path, { color, nickname: 'Not this either' });
    expect(status).toBe(400);
    expect(body.error.code).toBe('bad-request');
  }
  expect((await browser.patch(path, {})).body).toMatchObject({ color: 11, nickname: null });
  expect((await browser.patch(path, { email: 'x@evil.example', status: 'ok', user_id: 'x', color: 0 })).body).toMatchObject({ color: 0, email: expect.stringMatching(/@outlook\.example$/) });
});

test('what is sent has to be readable', async () => {
  const { browser, ids } = await member();
  for (const body of ['[]', '"text"', '{', 'null', '5']) {
    for (const path of [`/api/accounts/${ids[0]}`, '/api/settings']) {
      expect((await browser.send('PATCH', path, { body })).status).toBe(400);
    }
  }
});

test("somebody else's mailbox is as good as not there", async () => {
  const [alex, billie] = [await member(), await member()];
  const theirs = alex.ids[0]!;
  const before = await me(alex.browser);
  for (const id of [theirs, crypto.randomUUID(), 'nonsense', "'; drop table one_inbox.users", '%00']) {
    const path = `/api/accounts/${encodeURIComponent(id)}`;
    for (const { status, body } of [await billie.browser.patch(path, { color: 3 }), await billie.browser.delete(path)]) {
      expect(status).toBe(404);
      expect(body.error.code).toBe('not-found');
    }
    await expect(ownAccount(billie.userId, id)).rejects.toMatchObject({ code: 'not-found' });
  }
  expect(await me(alex.browser)).toEqual(before);
  expect((await me(billie.browser)).accounts.map(({ id }) => id)).toEqual(billie.ids);
  expect(await ownAccount(alex.userId, theirs)).toMatchObject({ id: theirs, user_id: alex.userId });
});

test('disconnecting deletes the mail and codes of that mailbox, and nobody is logged out', async () => {
  const { browser, userId, ids } = await member(2);
  const [first, second] = ids as [string, string];
  for (const account of ids) {
    await db.query(
      `insert into one_inbox.offers (user_id, account_id, message_id, store, store_key, code, code_key, headline, received_at, expires_on)
       select user_id, account_id, id, store, store_key, 'BOOKS-' || $2, 'BOOKS-' || $2, '20% off', received_at, '2026-12-31'
       from one_inbox.messages where id = $1`,
      [await email(userId, account), ids.indexOf(account)],
    );
  }
  expect((await me(browser)).counts.codes).toBe(2);

  expect((await browser.delete(`/api/accounts/${first}`)).body).toEqual({ ok: true });
  const left = await me(browser);
  expect(left.accounts.map(({ id }) => id)).toEqual([second]);
  expect(left.counts.codes).toBe(1);
  for (const table of ['messages', 'offers']) {
    expect(await db.query(`select account_id from one_inbox.${table} where user_id = $1`, [userId])).toEqual([{ account_id: second }]);
  }
  expect((await browser.delete(`/api/accounts/${first}`)).status).toBe(404);
  expect((await browser.delete(`/api/accounts/${second}`)).body).toEqual({ ok: true });
  expect((await me(browser)).accounts).toEqual([]);
});

test('deleting everything about somebody', async () => {
  const [alex, billie] = [await member(), await member()];
  const phone = world.browser();
  await phone.logIn(alex.browser.person!);
  for (const { userId, ids } of [alex, billie]) {
    await email(userId, ids[0]!);
    await db.query(`insert into one_inbox.sender_rules (user_id, address, box) values ($1, 'news@harbour-books.example', 'promos')`, [userId]);
  }
  for (const { browser } of [alex, billie]) {
    await db.query(`insert into one_inbox.adding (discord_id, token, until) values ($1, 'sealed', now() + interval '14 minutes')`, [browser.person!.id]);
  }
  const { status, body, headers } = await alex.browser.delete('/api/me');
  expect([status, body]).toEqual([200, { ok: true }]);
  expect(headers.getSetCookie()).toEqual(['one-inbox=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax']);
  expect((await phone.get('/api/me')).status).toBe(401);
  // Every table that says whose something is, also the ones that are added later.
  const tables = await db.query<{ name: string; whose: string }>(
    `select table_name as name, column_name as whose from information_schema.columns
     where table_schema = 'one_inbox' and column_name in ('user_id', 'discord_id')`,
  );
  expect(tables.length).toBeGreaterThanOrEqual(8);
  for (const { name, whose } of tables) {
    const id = whose === 'user_id' ? alex.userId : alex.browser.person!.id;
    expect(await db.query(`select 1 from one_inbox.${name} where ${whose} = $1`, [id]), name).toEqual([]);
  }
  expect((await me(billie.browser)).accounts).toHaveLength(1);
  expect(await db.query('select 1 from one_inbox.adding where discord_id = $1', [billie.browser.person!.id])).toHaveLength(1);

  // Coming back is starting again.
  await phone.logIn(alex.browser.person!);
  const again = await me(phone);
  expect(again.user.id).not.toBe(alex.userId);
  expect(again.accounts).toEqual([]);
});

test('the settings', async () => {
  const { browser } = await member(0);
  expect((await me(browser)).settings).toEqual({ showPictures: false });
  expect((await browser.patch('/api/settings', { showPictures: true })).body).toEqual({ showPictures: true });
  expect((await browser.patch('/api/settings', {})).body).toEqual({ showPictures: true });
  expect((await browser.patch('/api/settings', { somethingElse: 1 })).body).toEqual({ showPictures: true });
  for (const showPictures of ['yes', 1, null, []]) {
    expect((await browser.patch('/api/settings', { showPictures })).status).toBe(400);
  }
  expect((await me(browser)).settings).toEqual({ showPictures: true });
  expect((await browser.patch('/api/settings', { showPictures: false })).body).toEqual({ showPictures: false });
});

test('codes can be shared once the site has a channel', async () => {
  const { browser } = await member(0);
  expect((await me(browser)).sharing).toBe(true);
  await db.query('update one_inbox.site set channel_id = null');
  expect((await me(browser)).sharing).toBe(false);
  await db.query('update one_inbox.site set channel_id = $1', [world.discord.channelId]);
});

test('today has to be a date, and may be left out', async () => {
  const { browser } = await member(0);
  expect((await browser.get('/api/me')).status).toBe(200);
  for (const today of ['yesterday', '2026-02-30', '2026-1-1', "' or 1=1"]) {
    expect((await browser.get(`/api/me?today=${encodeURIComponent(today)}`)).status).toBe(400);
  }
});

test('another website cannot change anything', async () => {
  const { browser, ids } = await member();
  const before = await me(browser);
  const doors: [string, string, string][] = [
    ['PATCH', `/api/accounts/${ids[0]}`, '{"color":5}'],
    ['DELETE', `/api/accounts/${ids[0]}`, ''],
    ['PATCH', '/api/settings', '{"showPictures":true}'],
    ['DELETE', '/api/me', ''],
  ];
  for (const [method, path, body] of doors) {
    for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: '', 'sec-fetch-site': 'same-site' }] as Record<string, string>[]) {
      const response = await browser.send(method, path, { headers, body: body || undefined });
      expect(response.status).toBe(403);
    }
  }
  expect(await me(browser)).toEqual(before);
});
