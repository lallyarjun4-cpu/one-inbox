import { afterEach, expect, test } from 'vitest';
import type { ActionResult, Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { advert, ALEX, find, interfere, JO, leaveAlone, letters, list, listAll, NOON, SAM, SHOP, subjects, sync, syncAll, WORK } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;
afterEach(async () => {
  leaveAlone();
  await world.close();
});

async function start(first = letters(6), second = letters(4, NOON - 1_800_000)) {
  world = await startWorld([
    { email: ALEX, name: 'Alex Morgan', emails: first },
    { email: WORK, name: 'Alex Morgan', kind: 'work', emails: second },
    { email: SAM, name: 'Sam Rivers', emails: letters(2) },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await alex.addMailbox(WORK);
  await syncAll(alex);
}

const act = (ids: string[], action: string, always?: boolean) => alex.post<ActionResult>('/api/messages/actions', { ids, action, always });
const inFolder = (folder: 'inbox' | 'archive' | 'deleteditems', mailbox = ALEX) => world.microsoft.list(mailbox, folder).map(({ subject }) => subject);

test('each button does in Outlook what it says, over several mailboxes at once', async () => {
  await start();
  const both = (await listAll(alex)).filter(({ subject }) => subject === 'Letter 2');
  const ids = both.map(({ id }) => id);
  expect(new Set(both.map(({ accountId }) => accountId)).size).toBe(2);
  const isRead = () => [ALEX, WORK].map((mailbox) => ['inbox', 'archive', 'deleteditems'].flatMap((folder) => world.microsoft.list(mailbox, folder as 'inbox')).find(({ subject }) => subject === 'Letter 2')!.isRead);

  expect(await act(ids, 'read')).toMatchObject({ status: 200, body: { done: ids, failed: [] } });
  expect(isRead()).toEqual([true, true]);
  expect(await list(alex, 'unread=1&q=letter+2')).toEqual([]);
  await act(ids, 'unread');
  expect(isRead()).toEqual([false, false]);

  await act(ids, 'archive');
  expect([inFolder('archive'), inFolder('archive', WORK)]).toEqual([['Letter 2'], ['Letter 2']]);
  expect(await subjects(alex)).not.toContain('Letter 2');
  expect((await act(ids, 'restore')).body.done).toEqual(ids);
  expect([inFolder('archive'), inFolder('archive', WORK)]).toEqual([[], []]);
  expect(await subjects(alex)).toContain('Letter 2');

  await act(ids, 'trash');
  expect(inFolder('deleteditems')).toEqual(['Letter 2']);
  await sync(alex); // Outlook says so too by now, and undo still works
  expect((await act(ids, 'restore')).body.done).toEqual(ids);
  expect((await find(alex, 'Letter 2')).id).toBe(ids.find((id) => id === both[0]!.id));
  expect(world.microsoft.busiest(ALEX)).toBeLessThanOrEqual(4);
});

test('some fail, the rest go through, and only those change here', async () => {
  await start();
  const messages = await list(alex);
  const ids = messages.map(({ id }) => id);
  const refused = world.microsoft.list(ALEX)[2]!.id;
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!url.endsWith('$batch')) return response;
    const { responses } = await response.json();
    const own = world.microsoft.requests.filter(({ method, path }) => method === 'POST' && path.includes(refused)).length;
    return Response.json({ responses: own ? responses.map((one: any) => (one.body?.id === refused ? { id: one.id, status: 403, body: { error: { code: 'ErrorAccessDenied', message: 'secret' } } } : one)) : responses });
  });
  const missing = crypto.randomUUID();
  const { body } = await act([...ids, missing, 'nonsense'], 'archive');
  const failed = messages.find(({ subject, accountId }) => subject === 'Letter 3' && accountId === messages[0]!.accountId)!.id;
  expect(body.done).toEqual(ids.filter((id) => id !== failed));
  expect(body.failed).toEqual(expect.arrayContaining([
    { id: failed, message: 'Outlook did not allow that.' },
    { id: missing, message: 'That email is not here any more.' },
    { id: 'nonsense', message: 'That email is not here any more.' },
  ]));
  expect(await list(alex)).toMatchObject([{ id: failed }]);
});

test('an email that is gone already is as good as archived or deleted', async () => {
  await start();
  const [first, second, third] = world.microsoft.list(ALEX);
  const ids = await Promise.all(['Letter 1', 'Letter 2', 'Letter 3'].map(async (subject) => (await list(alex)).find((one) => one.subject === subject)!.id));
  for (const email of [first, second, third]) world.microsoft.erase(ALEX, email!.id);
  expect((await act([ids[0]!], 'archive')).body).toEqual({ done: [ids[0]], failed: [] });
  expect((await act([ids[1]!], 'trash')).body).toEqual({ done: [ids[1]], failed: [] });
  expect((await act([ids[2]!], 'read')).body).toEqual({ done: [], failed: [{ id: ids[2], message: 'This email is no longer in Outlook.' }] });
  expect((await listAll(alex, 'box=all')).map(({ id }) => id)).not.toEqual(expect.arrayContaining([ids[0]]));
});

test('a mailbox without an Archive folder keeps its emails', async () => {
  await start();
  const { id } = await find(alex, 'Letter 5');
  interfere(async (url, init, answer) => {
    if (!url.endsWith('$batch') || !String(init?.body).includes('/move')) return answer();
    const { requests } = JSON.parse(String(init!.body));
    return Response.json({ responses: requests.map((one: any) => ({ id: one.id, status: 404, body: { error: { code: 'ErrorItemNotFound' } } })) });
  });
  const { body } = await act([id], 'archive');
  expect(body).toEqual({ done: [], failed: [{ id, message: expect.stringContaining('no Archive folder yet') }] });
  expect(await subjects(alex)).toContain('Letter 5');
});

test('when Outlook is busy or a mailbox is locked, everything stays as it was', async () => {
  await start();
  const messages = await list(alex);
  const { accounts } = (await alex.get<Me>('/api/me?today=2026-11-20')).body;
  const own = (email: string) => messages.filter(({ accountId }) => accountId === accounts.find((one) => one.email === email)!.id);
  world.microsoft.revoke(ALEX);
  world.microsoft.expireAccessTokens(ALEX);
  world.microsoft.fail(WORK, { times: 20, status: 429, retryAfter: 300 });
  const { body } = await act(messages.map(({ id }) => id), 'trash');
  expect(body.done).toEqual([]);
  const words = (email: string) => new Set(own(email).map(({ id }) => body.failed.find((one) => one.id === id)?.message));
  expect(words(ALEX)).toEqual(new Set(['Microsoft wants you to sign in to this mailbox again.']));
  expect(words(WORK)).toEqual(new Set(['Outlook asked us to slow down. Try again in a minute.']));
  expect(await list(alex)).toEqual(messages);
});

test('a short hiccup in the middle of a batch is nobody\'s business', async () => {
  await start();
  world.microsoft.fail(ALEX, { times: 2, status: 429, retryAfter: 1 });
  world.microsoft.fail(ALEX, { times: 1, status: 500 });
  const ids = (await list(alex)).map(({ id }) => id);
  expect((await act(ids, 'archive')).body).toEqual({ done: ids, failed: [] });
  expect(await list(alex)).toEqual([]);
  expect(inFolder('inbox')).toEqual([]);
});

test('200 emails go in one request', async () => {
  await start(letters(130), letters(90, NOON - 1_800_000));
  const ids = (await listAll(alex)).slice(0, 200).map(({ id }) => id);
  const { body } = await act(ids, 'archive');
  expect(body.done).toHaveLength(200);
  expect(await listAll(alex)).toHaveLength(20);
  expect(inFolder('archive').length + inFolder('archive', WORK).length).toBe(200);
  expect(world.microsoft.busiest(ALEX)).toBeLessThanOrEqual(4);
  expect(world.microsoft.busiest(WORK)).toBeLessThanOrEqual(4);
}, 30_000);

test('a check that notices first does not take undo away, or the code in the email', async () => {
  await start([...letters(2), advert('SAVE20')]);
  const { id } = await find(alex, '20% off everything this week');
  interfere(async (url, _, answer) => {
    const response = await answer();
    // Outlook has moved it, and before we can write that down a check comes by.
    if (url.endsWith('$batch')) await sync(alex);
    return response;
  });
  expect((await act([id], 'archive')).body.done).toEqual([id]);
  leaveAlone();
  const codes = async () => (await alex.get('/api/offers?today=2026-11-20')).body.items.map((offer: { code: string }) => offer.code);
  expect(await codes()).toEqual(['SAVE20']);
  await sync(alex);
  expect(await subjects(alex, 'box=all')).not.toContain('20% off everything this week');
  expect((await act([id], 'restore')).body.done).toEqual([id]);
  expect(await subjects(alex, 'box=promos')).toEqual(['20% off everything this week']);
  await act([id], 'trash');
  expect(await codes()).toEqual([]);
});

test('moving to Promos and back never bothers Outlook, and stays', async () => {
  await start([...letters(4), advert('SAVE20')]);
  const calls = world.microsoft.requests.length;
  const letter = await find(alex, 'Letter 2');
  const promo = await find(alex, '20% off everything this week');
  expect((await act([letter.id], 'to-promos')).body).toEqual({ done: [letter.id], failed: [] });
  await act([promo.id], 'to-inbox');
  expect(world.microsoft.requests).toHaveLength(calls);
  expect(await subjects(alex, 'box=promos')).toEqual(['Letter 2']);
  expect((await alex.get(`/api/messages/${letter.id}`)).body.why).toBe('You moved it here.');
  expect((await alex.get(`/api/messages/${promo.id}`)).body.why).toBeNull();

  // Outlook telling us about them again changes nothing.
  world.microsoft.setRead(ALEX, world.microsoft.list(ALEX).find(({ subject }) => subject === 'Letter 2')!.id, true);
  await sync(alex);
  expect(await list(alex, 'box=promos')).toMatchObject([{ subject: 'Letter 2', isRead: true }]);
  // This one only: the next letter from the same person is an ordinary one.
  world.microsoft.deliver(ALEX, { from: JO, subject: 'Next', receivedAt: new Date(NOON + 1000) });
  await sync(alex);
  expect(await subjects(alex, 'box=inbox')).toContain('Next');
});

test('"always" also goes for everything already here and everything to come', async () => {
  const other = { name: 'Kim', address: 'Kim@Fairweather.example' };
  await start([...letters(3), advert('SAVE20'), { from: other, subject: 'From Kim', receivedAt: new Date(NOON) }], [...letters(2), advert('SPRING10', { receivedAt: NOON + 1 })]);
  await act([(await find(alex, 'Letter 3')).id], 'to-inbox'); // by hand, and still the rule goes for it
  await act([(await find(alex, 'Letter 1')).id], 'to-promos', true);
  expect(await listAll(alex, 'box=promos')).toHaveLength(7);
  expect(await subjects(alex, 'box=inbox')).toEqual(['From Kim']);

  const shop = await find(alex, '20% off everything this week');
  await act([shop.id, (await find(alex, 'From Kim')).id], 'to-inbox', true);
  world.microsoft.deliver(WORK, advert('NEW30', { receivedAt: NOON + 2000 }));
  world.microsoft.deliver(WORK, { from: JO, subject: 'Another', receivedAt: new Date(NOON + 3000) });
  world.microsoft.deliver(WORK, { from: { ...JO, address: 'JO@fairweather.example' }, subject: 'In capitals', receivedAt: new Date(NOON + 4000) });
  await sync(alex);
  expect(await subjects(alex, 'box=promos&q=another')).toEqual(['Another']);
  expect(await subjects(alex, 'box=promos&q=capitals')).toEqual(['In capitals']);
  expect((await list(alex, 'box=inbox')).filter(({ from }) => from.address === SHOP.address)).toHaveLength(3);
  // Codes in emails that show in the Inbox still count.
  expect((await alex.get('/api/offers?today=2026-11-20')).body.items).toHaveLength(3);
  // And changing one's mind works.
  await act([(await find(alex, 'Another')).id], 'to-inbox', true);
  expect(await subjects(alex, 'box=promos')).toEqual([]);
  expect((await db.query<{ box: string }>('select box from one_inbox.sender_rules')).every(({ box }) => box === 'inbox')).toBe(true);
});

test('nobody can touch what belongs to somebody else', async () => {
  await start();
  const sam = await world.member('sam');
  await sam.addMailbox(SAM);
  await syncAll(sam);
  const mine = (await list(alex)).map(({ id }) => id);
  const before = await listAll(alex, 'box=all');
  const calls = world.microsoft.requests.length;
  for (const action of ['read', 'unread', 'archive', 'trash', 'restore', 'to-promos', 'to-inbox']) {
    const { body } = await sam.post<ActionResult>('/api/messages/actions', { ids: mine, action, always: true });
    expect(body.done).toEqual([]);
    expect(body.failed).toHaveLength(mine.length);
  }
  expect(world.microsoft.requests).toHaveLength(calls);
  expect(await listAll(alex, 'box=all')).toEqual(before);
  // A rule is only for the person who made it.
  await sam.post('/api/messages/actions', { ids: [(await list(sam))[0]!.id], action: 'to-promos', always: true });
  expect(await listAll(alex, 'box=all')).toEqual(before);
  world.microsoft.deliver(ALEX, { from: JO, subject: 'Next', receivedAt: new Date(NOON + 1000) });
  await sync(alex);
  expect(await subjects(alex, 'box=inbox')).toContain('Next');
  expect((await world.browser().post('/api/messages/actions', { ids: mine, action: 'read' })).status).toBe(401);
});

test('requests that make no sense are turned down whole', async () => {
  await start();
  const [message] = await list(alex);
  const wrong = [
    {}, { ids: [], action: 'read' }, { ids: message!.id, action: 'read' }, { ids: [message!.id], action: 'explode' }, { ids: [message!.id] },
    { ids: [message!.id, 3], action: 'read' }, { ids: [message!.id], action: 'toString' }, { ids: Array.from({ length: 201 }, () => crypto.randomUUID()), action: 'read' },
  ];
  for (const body of wrong) expect(await alex.post('/api/messages/actions', body)).toMatchObject({ status: 400, body: { error: { code: 'bad-request' } } });
  // The same one twice is one, and a number of nothings is still an answer.
  expect((await act([message!.id, message!.id], 'read')).body).toEqual({ done: [message!.id], failed: [] });
  const { accounts } = (await alex.get<Me>('/api/me?today=2026-11-20')).body;
  expect(accounts.map(({ status }) => status)).toEqual(['ok', 'ok']);
});
