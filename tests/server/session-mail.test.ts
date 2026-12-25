// What logging out, leaving the Discord server and deleting yourself mean for the mail: who stops being read.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Me, SyncResult } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { syncEverybody } from '../../lib/server/sync.ts';
import { accessToken } from '../../lib/server/tokens.ts';
import type { FakeEmail } from '../fake-microsoft/types.ts';
import { readLog, withSettings } from './auth-helpers.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let count = 0;
beforeAll(async () => {
  world = await startWorld();
}, 60_000);
afterEach(() => {
  world.microsoft.setDelay(0);
  world.discord.fail({ times: 0, status: 500 });
  vi.restoreAllMocks();
});
afterAll(() => world.close());

const letter = (subject: string, hour = 12): FakeEmail => ({
  from: { name: 'Jo Fairweather', address: 'jo@fairweather.example' },
  subject,
  text: 'Hello',
  receivedAt: new Date(Date.UTC(2026, 10, 20, hour)),
});

/** Somebody with a mailbox whose mail has been loaded. */
async function member(emails: FakeEmail[] = [letter('The first one')]) {
  const email = `box.${++count}@outlook.example`;
  world.microsoft.addMailbox({ email, name: 'Somebody', emails });
  const browser = await world.member(`person.${count}`);
  const id = (await browser.addMailbox(email)).searchParams.get('added')!;
  return { browser, email, id, userId: (await browser.get<Me>('/api/me')).body.user.id };
}
type Member = Awaited<ReturnType<typeof member>>;

const sync = async (browser: Browser) => (await browser.post<SyncResult>('/api/sync')).body;
const daily = () =>
  withSettings({ CRON_SECRET: 'only-for-tests-0123456789' }, async () => {
    const response = await world.browser().send('GET', '/api/cron/sync', { headers: { authorization: 'Bearer only-for-tests-0123456789' } });
    expect(response.status).toBe(200);
  });
const subjects = async ({ id }: Member) =>
  (await db.query<{ subject: string }>('select subject from one_inbox.messages where account_id = $1 order by received_at', [id])).map(({ subject }) => subject);
const sessions = async ({ userId }: Member) => (await db.query('select 1 from one_inbox.sessions where user_id = $1', [userId])).length;
/** Calls to Outlook for this mailbox, and requests for new tokens. */
const reads = ({ email }: Member) => world.microsoft.requests.filter(({ mailbox }) => mailbox === email).length;
const questions = ({ browser }: Member) => world.discord.requests.filter(({ path }) => path.endsWith(`/members/${browser.person!.id}`)).length;
/** As if they were last here two days ago. */
const away = async ({ userId }: Member) => {
  await db.query(`update one_inbox.sessions set used_at = used_at - interval '2 days' where user_id = $1`, [userId]);
  await db.query(`update one_inbox.users set seen_at = seen_at - interval '2 days' where id = $1`, [userId]);
};

test('an ordinary log out leaves the daily check going', async () => {
  const alex = await member();
  await sync(alex.browser);
  await alex.browser.post('/api/auth/signout');
  expect(await sessions(alex)).toBe(0);
  world.microsoft.deliver(alex.email, letter('While they were out', 13));
  await daily();
  expect(await subjects(alex)).toEqual(['The first one', 'While they were out']);
});

test('logging out everywhere stops all reading until the next log in', async () => {
  const [alex, billie] = [await member(), await member()];
  await sync(alex.browser);
  await sync(billie.browser);
  const phone = world.browser();
  await phone.logIn(alex.browser.person!);
  await phone.post('/api/auth/signout', { everywhere: true });
  expect(await sessions(alex)).toBe(0);

  const before = reads(alex);
  for (const { email } of [alex, billie]) world.microsoft.deliver(email, letter('Later', 13));
  await daily();
  await expect(accessToken(alex.id)).rejects.toMatchObject({ code: 'signed-out' });
  expect(reads(alex)).toBe(before);
  expect(await subjects(alex)).toEqual(['The first one']);
  expect(await subjects(billie)).toEqual(['The first one', 'Later']);
  // Theirs come last in the daily check, so that they don't take the place of somebody who is waiting.
  expect((await syncEverybody(0)).accounts.at(-1)).toMatchObject({ id: alex.id });

  await phone.logIn(alex.browser.person!);
  await sync(phone);
  expect(await subjects(alex)).toEqual(['The first one', 'Later']);
  expect((await phone.get<Me>('/api/me')).body.accounts).toMatchObject([{ id: alex.id, status: 'ok', problem: null }]);
});

test('somebody who left the server without coming back is noticed by the daily check', async () => {
  const [alex, billie] = [await member(), await member()];
  const second = `box.${++count}@outlook.example`;
  world.microsoft.addMailbox({ email: second, name: 'Somebody', emails: [letter('In the second mailbox')] });
  await alex.browser.addMailbox(second);
  await sync(alex.browser);
  await sync(billie.browser);
  await away(alex);
  await away(billie);
  world.discord.setMember(alex.browser.person!.id, false);
  for (const { email } of [alex, billie]) world.microsoft.deliver(email, letter('Later', 13));

  const both = () => [reads(alex), reads({ ...alex, email: second })];
  const [before, asked, other] = [both(), questions(alex), questions(billie)];
  await daily();
  expect(both()).toEqual(before);
  expect(await sessions(alex)).toBe(0);
  expect((await alex.browser.get('/api/me')).status).toBe(401);
  expect(await subjects(alex)).toEqual(['The first one']);
  expect(await subjects(billie)).toEqual(['The first one', 'Later']);
  // One question each, however many mailboxes and calls to Outlook there are.
  expect(questions(alex)).toBe(asked + 1);
  expect(questions(billie)).toBe(other + 1);
  // Being checked is not the same as being here: 90 days without them, and everything is deleted.
  expect(await db.query(`select 1 from one_inbox.users where id = $1 and seen_at > now() - interval '1 day'`, [billie.userId])).toEqual([]);

  // From now on there is nothing to ask any more.
  await daily();
  expect(questions(alex)).toBe(asked + 1);
  expect(both()).toEqual(before);

  // Coming back picks up where it stopped.
  world.discord.setMember(alex.browser.person!.id, true);
  await alex.browser.logIn(alex.browser.person!);
  await sync(alex.browser);
  expect(await subjects(alex)).toEqual(['The first one', 'Later']);
});

test('somebody who left the server and still comes by is not read any more either', async () => {
  const alex = await member();
  await sync(alex.browser);
  await away(alex);
  world.discord.setMember(alex.browser.person!.id, false);
  world.microsoft.deliver(alex.email, letter('Later', 13));
  expect((await alex.browser.get('/api/me')).status).toBe(401);
  const before = reads(alex);
  await daily();
  expect(reads(alex)).toBe(before);
  expect(await subjects(alex)).toEqual(['The first one']);
});

test('logging in does not cut short a pause Microsoft asked for', async () => {
  const alex = await member();
  await sync(alex.browser);
  await db.query(`update one_inbox.accounts set wait_until = now() + interval '30 minutes' where id = $1`, [alex.id]);
  const before = reads(alex);
  const phone = world.browser();
  await phone.logIn(alex.browser.person!);
  expect((await sync(phone)).accounts).toEqual([{ id: alex.id, state: 'busy', added: 0 }]);
  expect(reads(alex)).toBe(before);
});

test('when Discord does not say, the daily check carries on', async () => {
  const alex = await member();
  await sync(alex.browser);
  await away(alex);
  world.microsoft.deliver(alex.email, letter('Later', 13));
  world.discord.fail({ times: 50, status: 500, path: /\/members\// });
  await daily();
  expect(await subjects(alex)).toEqual(['The first one', 'Later']);
  expect(await sessions(alex)).toBe(1);
});

test('a check that is under way stops when they log out everywhere', async () => {
  const alex = await member(Array.from({ length: 200 }, (_, index) => letter(`Letter ${index}`, index / 60)));
  const phone = world.browser();
  await phone.logIn(alex.browser.person!);
  world.microsoft.setDelay(150);
  const checking = sync(alex.browser);
  // The second page of 25 is in, so the third is on its way and must not be saved any more.
  await vi.waitFor(async () => expect((await subjects(alex)).length).toBeGreaterThan(25), { timeout: 15_000, interval: 10 });
  await phone.post('/api/auth/signout', { everywhere: true });
  const [saved, before] = [(await subjects(alex)).length, reads(alex)];
  expect(saved).toBeLessThan(200);
  await checking;
  await daily();
  expect(await subjects(alex)).toHaveLength(saved);
  // At most what was already on its way.
  expect(reads(alex)).toBeLessThanOrEqual(before + 4);

  world.microsoft.setDelay(0);
  await phone.logIn(alex.browser.person!);
  for (let tries = 0; tries < 10 && (await sync(phone)).more; tries++);
  expect(await subjects(alex)).toHaveLength(200);
});

test('deleting yourself during a check leaves nothing behind', async () => {
  const log = readLog();
  const alex = await member(Array.from({ length: 200 }, (_, index) => letter(`Letter ${index}`, index / 60)));
  const phone = world.browser();
  await phone.logIn(alex.browser.person!);
  world.microsoft.setDelay(150);
  const checking = alex.browser.post('/api/sync');
  await vi.waitFor(async () => expect((await subjects(alex)).length).toBeGreaterThan(0), { timeout: 15_000, interval: 20 });
  expect((await phone.delete('/api/me')).body).toEqual({ ok: true });
  const before = reads(alex);
  await checking;
  await daily();
  expect(reads(alex)).toBeLessThanOrEqual(before + 4);
  for (const table of ['sessions', 'accounts', 'messages', 'offers']) {
    expect(await db.query(`select 1 from one_inbox.${table} where user_id = $1`, [alex.userId]), table).toEqual([]);
  }
  expect((await alex.browser.get('/api/me')).status).toBe(401);
  await expect(accessToken(alex.id)).rejects.toMatchObject({ code: 'not-found' });
  expect(log()).not.toContain('@');
});

test('disconnecting one mailbox during a check leaves the others alone', async () => {
  const alex = await member();
  const second = `box.${++count}@outlook.example`;
  world.microsoft.addMailbox({ email: second, name: 'Somebody', emails: Array.from({ length: 100 }, (_, index) => letter(`Letter ${index}`, index / 60)) });
  const id = (await alex.browser.addMailbox(second)).searchParams.get('added')!;
  world.microsoft.setDelay(100);
  const checking = sync(alex.browser);
  await vi.waitFor(async () => expect((await subjects({ ...alex, id })).length).toBeGreaterThan(0), { timeout: 15_000, interval: 20 });
  await alex.browser.delete(`/api/accounts/${id}`);
  await checking;
  expect(await subjects({ ...alex, id })).toEqual([]);
  expect(await subjects(alex)).toEqual(['The first one']);
});
