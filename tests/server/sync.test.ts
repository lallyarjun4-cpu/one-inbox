import { afterEach, expect, test, vi } from 'vitest';
import type { Account, Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { syncPerson } from '../../lib/server/sync.ts';
import { advert, ALEX, find, JO, letters, list, listAll, NOON, SAM, subjects, sync, syncAll, WORK } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;
afterEach(() => world.close());

async function start(emails = letters(3)) {
  world = await startWorld([
    { email: ALEX, name: 'Alex Morgan', emails },
    { email: SAM, name: 'Sam Rivers', emails: letters(2) },
    { email: WORK, name: 'Alex Morgan', kind: 'work', emails: letters(2) },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
}

const me = async (person = alex) => (await person.get<Me>('/api/me?today=2026-11-20')).body;
const account = async () => (await me()).accounts[0] as Account;
const graphCalls = () => world.microsoft.requests.filter((request) => /^\/v1\.0\/me\/.*messages/i.test(request.path));

test('the first load brings in the whole Inbox, page after page, and then says so', async () => {
  await start(letters(260));
  const [result] = await syncAll(alex);
  expect(result).toMatchObject({ state: 'done' });
  expect(await account()).toMatchObject({ status: 'ok', loaded: 260, total: 260, unread: 130, problem: null });
  expect((await listAll(alex)).map((message) => message.subject)).toEqual(letters(260).map((email) => email.subject));
  expect(world.microsoft.busiest(ALEX)).toBeLessThanOrEqual(4);
  // Without this in every single request, the ids of emails change under our feet.
  expect(graphCalls().every((request) => request.prefer.includes('IdType="ImmutableId"'))).toBe(true);
});

test('the first load carries on where it stopped, newest first', async () => {
  await start(letters(110));
  const { user } = await me();
  const seen = new Set<number>();
  for (let more = true; more; ) {
    ({ more } = await syncPerson(user.id, 5)); // time for a page or so
    const loaded = (await listAll(alex)).map((message) => message.subject);
    expect(loaded).toEqual(letters(110).slice(0, loaded.length).map((email) => email.subject));
    seen.add(loaded.length);
    if (more && loaded.length) expect(await account()).toMatchObject({ status: 'syncing', loaded: loaded.length, total: 110 });
  }
  expect(seen.size).toBeGreaterThan(2);
  expect(await account()).toMatchObject({ status: 'ok', loaded: 110 });
});

test('new mail shows at once while the older mail is still loading', async () => {
  await start(letters(110));
  const { user } = await me();
  await syncPerson(user.id, 5);
  world.microsoft.deliver(ALEX, { from: JO, subject: 'Just in', receivedAt: new Date(NOON + 1000) });
  await syncPerson(user.id, 5);
  expect((await subjects(alex))[0]).toBe('Just in');
  await syncAll(alex);
  const all = (await listAll(alex)).map((message) => message.subject);
  expect(all).toHaveLength(111);
  expect(new Set(all).size).toBe(111);
});

test('what happens in another app during the first load is right at the end', async () => {
  await start(letters(110));
  const { user } = await me();
  await syncPerson(user.id, 5);
  await syncPerson(user.id, 5);
  const inOutlook = world.microsoft.list(ALEX);
  world.microsoft.move(ALEX, inOutlook[3]!.id, 'archive'); // already here
  world.microsoft.erase(ALEX, inOutlook[4]!.id);
  world.microsoft.move(ALEX, inOutlook[100]!.id, 'deleteditems'); // not here yet
  world.microsoft.setRead(ALEX, inOutlook[5]!.id, true);
  await syncAll(alex);
  const all = await listAll(alex);
  expect(all.map((message) => message.subject)).toEqual(world.microsoft.list(ALEX).map((email) => email.subject));
  expect(all).toHaveLength(107);
  expect(all.find((message) => message.subject === 'Letter 6')).toMatchObject({ isRead: true });
});

test('after the first load, only what changed is fetched', async () => {
  await start(letters(60));
  await syncAll(alex);
  const before = graphCalls().length;
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'done', added: 0 }] });
  expect(graphCalls().length - before).toBe(1);

  const [first, second, third, fourth] = world.microsoft.list(ALEX);
  world.microsoft.setRead(ALEX, first!.id, false);
  world.microsoft.setRead(ALEX, second!.id, true);
  world.microsoft.move(ALEX, third!.id, 'archive');
  world.microsoft.erase(ALEX, fourth!.id);
  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'done', added: 1 }] });
  const messages = await listAll(alex);
  expect(messages.slice(0, 4).map(({ subject, isRead }) => [subject, isRead])).toEqual([
    ['New', false], ['Letter 1', false], ['Letter 2', true], ['Letter 5', true],
  ]);
  expect(messages).toHaveLength(59);

  world.microsoft.move(ALEX, third!.id, 'inbox');
  await sync(alex);
  expect(await subjects(alex)).toContain('Letter 3');
});

test('a forgotten place starts again without emptying the screen', async () => {
  await start([...letters(80), advert('SAVE20')]);
  await syncAll(alex);
  const moved = await find(alex, 'Letter 7');
  await alex.post('/api/messages/actions', { ids: [moved.id], action: 'to-promos' });
  const before = new Map((await listAll(alex, 'box=all')).map((message) => [message.subject, message.id]));

  world.microsoft.forgetDelta(ALEX);
  world.microsoft.erase(ALEX, world.microsoft.list(ALEX)[79]!.id); // nobody will ever tell us
  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  const { user } = await me();
  const { more } = await syncPerson(user.id, 5);
  expect(more).toBe(true);
  expect(await listAll(alex, 'box=all')).toHaveLength(82);
  await syncAll(alex);

  const after = await listAll(alex, 'box=all');
  expect(after).toHaveLength(81);
  // The same rows as before, so whatever is open on the screen stays open.
  for (const { subject, id } of after) if (subject !== 'New') expect(before.get(subject)).toBe(id);
  expect(await find(alex, 'Letter 7')).toMatchObject({ box: 'promos' });
});

test('a short pause Outlook asks for is waited out', async () => {
  await start(letters(60));
  world.microsoft.fail(ALEX, { times: 2, status: 429, retryAfter: 1 });
  const [result] = await syncAll(alex);
  expect(result).toMatchObject({ state: 'done' });
  expect(await account()).toMatchObject({ loaded: 60, status: 'ok' });
});

test('a long pause is respected, and the mailbox carries on after it', async () => {
  await start(letters(60));
  world.microsoft.fail(ALEX, { times: 1, status: 429, retryAfter: 600 });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'busy' }] });
  const calls = graphCalls().length;
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'busy' }] });
  expect(graphCalls()).toHaveLength(calls);
  const [row] = await db.query<{ seconds: number }>('select extract(epoch from wait_until - now())::int as seconds from one_inbox.accounts');
  expect(row!.seconds).toBeGreaterThan(590);
  // It isn't the mailbox's fault, so nothing alarming is said about it.
  expect(await account()).toMatchObject({ problem: null });
});

test('trouble at Outlook halfway leaves what was loaded, and the next check carries on', async () => {
  await start(letters(110));
  const { user } = await me();
  await syncPerson(user.id, 5);
  world.microsoft.fail(ALEX, { times: 8, status: 502 }); // enough for one check, however often it tries
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(await account()).toMatchObject({ status: 'error', problem: 'Outlook is not answering properly right now.', loaded: 25 });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'done' }] });
  expect(await account()).toMatchObject({ status: 'ok', problem: null, loaded: 110 });
});

test('a mailbox whose owner took back access asks to be connected again, then carries on', async () => {
  await start(letters(60));
  await syncAll(alex);
  world.microsoft.revoke(ALEX);
  world.microsoft.expireAccessTokens(ALEX);
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'reconnect' }] });
  expect(await account()).toMatchObject({ status: 'reconnect', problem: 'Microsoft wants you to sign in to this mailbox again.' });
  expect(await subjects(alex)).toHaveLength(60);
  const calls = graphCalls().length;
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'reconnect' }] });
  expect(graphCalls()).toHaveLength(calls);

  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  await alex.addMailbox(ALEX, (await account()).id);
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'done', added: 1 }] });
  expect(await account()).toMatchObject({ status: 'ok', loaded: 61 });
});

test('an access token that has run out is renewed without anybody noticing', async () => {
  await start();
  await syncAll(alex);
  world.microsoft.expireAccessTokens(ALEX);
  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'done', added: 1 }] });
});

test('two checks at once: one works, the other steps aside', async () => {
  await start(letters(110));
  world.microsoft.setDelay(10);
  const results = await Promise.all([sync(alex), sync(alex), sync(alex)]);
  expect(results.map(({ accounts }) => accounts[0]!.state).sort()).toEqual(['busy', 'busy', 'done']);
  expect(await listAll(alex)).toHaveLength(110);
  expect(world.microsoft.busiest(ALEX)).toBeLessThanOrEqual(4);
});

test('a check left half done by a crash is picked up again', async () => {
  await start();
  await db.query(`update one_inbox.accounts set lock_id = gen_random_uuid(), lock_until = now() + interval '1 minute'`);
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'busy' }] });
  await db.query(`update one_inbox.accounts set lock_until = now() - interval '1 second'`);
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'done', added: 3 }] });
});

test('one mailbox in trouble does not hold up the others', async () => {
  await start();
  await alex.addMailbox(WORK);
  world.microsoft.revoke(ALEX);
  world.microsoft.expireAccessTokens(ALEX);
  const { accounts, more } = await sync(alex);
  expect(more).toBe(false);
  expect(accounts.map(({ state }) => state).sort()).toEqual(['done', 'reconnect']);
  expect(await list(alex)).toHaveLength(2);
});

test('with many mailboxes everybody gets a turn', async () => {
  world = await startWorld(Array.from({ length: 9 }, (_, index) => ({ email: `box${index}@outlook.example`, name: 'Alex Morgan', emails: letters(30) })));
  alex = await world.member('alex');
  for (let index = 0; index < 9; index++) await alex.addMailbox(`box${index}@outlook.example`);
  const { accounts, more } = await sync(alex);
  expect(more).toBe(false);
  expect(accounts).toHaveLength(9);
  expect(accounts.every(({ state, added }) => state === 'done' && added === 30)).toBe(true);
  expect((await me()).counts.inboxUnread).toBe(9 * 15);
});

test('a mailbox disconnected during a check leaves nothing behind', async () => {
  await start(letters(110));
  world.microsoft.setDelay(30);
  const checking = sync(alex);
  await vi.waitFor(async () => expect((await account()).loaded).toBeGreaterThan(0));
  await alex.delete(`/api/accounts/${(await account()).id}`);
  expect((await checking).more).toBe(false);
  expect(await db.query('select 1 from one_inbox.messages')).toEqual([]);
});

test('each person only ever sees their own mail', async () => {
  await start();
  const sam = await world.member('sam');
  await sam.addMailbox(SAM);
  expect((await sync(sam)).accounts).toHaveLength(1);
  expect(await list(alex)).toEqual([]);
  await sync(alex);
  expect(await list(alex)).toHaveLength(3);
  expect(await list(sam)).toHaveLength(2);
  expect((await alex.post(`/api/accounts/${(await me(sam)).accounts[0]!.id}/rescan`)).status).toBe(404);
  expect((await alex.post('/api/accounts/not-an-id/rescan')).status).toBe(404);
});

test('nobody gets anywhere without logging in', async () => {
  await start();
  const { id } = await account();
  const stranger = world.browser();
  for (const path of ['/api/sync', `/api/accounts/${id}/rescan`]) {
    expect(await stranger.post(path)).toMatchObject({ status: 401, body: { error: { code: 'signed-out' } } });
    expect((await alex.send('POST', path, { headers: { origin: 'https://elsewhere.example' } })).status).toBe(403);
  }
});
