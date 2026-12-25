import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Me, Offer } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { countCodes, findOffer, listOffers } from '../../lib/server/offers.ts';
import { advert, ALEX, find, letters, NOON, SAM, sync, syncAll, WORK } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

const DAY = 86_400_000;
const PEBBLE = { name: 'Pebble & Pine', address: 'news@pebble-pine.example' };

let world: World;
let alex: Browser;
let sam: Browser;

beforeEach(async () => {
  world = await startWorld([
    {
      email: ALEX,
      name: 'Alex Morgan',
      emails: [
        ...letters(2),
        advert('SAVE20', { ends: '30 November 2026', receivedAt: NOON - 5 * DAY }),
        advert('SOON15', { ends: '22 November 2026', receivedAt: NOON - 4 * DAY, percent: 15, from: PEBBLE }),
        advert('ALWAYS10', { receivedAt: NOON - 3 * DAY, percent: 10 }),
        advert('GONE25', { ends: '19 November 2026', receivedAt: NOON - 2 * DAY, percent: 25 }),
      ],
    },
    {
      email: WORK,
      name: 'Alex Morgan',
      kind: 'work',
      emails: [advert('save20', { receivedAt: NOON - DAY }), advert('SAVE20', { from: PEBBLE, receivedAt: NOON - DAY })],
    },
    { email: SAM, name: 'Sam Rivers', emails: [advert('SAVE20', { receivedAt: NOON }), advert('SAMONLY5', { percent: 5 })] },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await alex.addMailbox(WORK);
  await syncAll(alex);
  sam = await world.member('sam');
  await sam.addMailbox(SAM);
  await syncAll(sam);
});
afterEach(() => world.close());

const offers = async (query = '', person = alex) => {
  const { status, body } = await person.get<{ items: Offer[] }>(`/api/offers?today=2026-11-20&${query}`);
  expect(status).toBe(200);
  return body.items;
};
const codes = async (query = '', person = alex) => (await offers(query, person)).map(({ code }) => code);
const me = async (person = alex, today = '2026-11-20') => (await person.get<Me>(`/api/me?today=${today}`)).body;

test('the ones ending soonest come first, then the newest without an end', async () => {
  // SAVE20 of Northway came twice, to two mailboxes, once in small letters. It is one code.
  expect(await codes()).toEqual(['SOON15', 'save20', 'SAVE20', 'ALWAYS10']);
  expect(await codes('show=past')).toEqual(['GONE25']);
  const [soon, both] = await offers();
  expect(soon).toMatchObject({ store: 'Pebble & Pine', expiresOn: '2026-11-22', status: 'active', shared: false, subject: '15% off everything this week' });
  expect(soon!.headline).toMatch(/15% off/i);
  const { accounts, counts } = await me();
  expect(both!.accountIds.sort()).toEqual(accounts.map(({ id }) => id).sort());
  // The newest email leaves out the last day. The one before it had said.
  expect(both).toMatchObject({ store: 'Northway Outdoor', expiresOn: '2026-11-30', receivedAt: new Date(NOON - DAY).toISOString() });
  expect(both!.messageId).toBe((await alex.get(`/api/messages?box=promos&accountId=${accounts[1]!.id}&q=northway`)).body.items[0].id);
  expect(counts.codes).toBe(4);
});

test('whether a code still works goes by the person\'s own date', async () => {
  const on = async (today: string) => (await alex.get<{ items: Offer[] }>(`/api/offers?today=${today}`)).body.items.map(({ code }) => code);
  expect(await on('2026-11-19')).toContain('GONE25'); // the last day counts
  expect(await on('2026-11-22')).toContain('SOON15');
  expect(await on('2026-11-23')).not.toContain('SOON15');
  // Without a last day, 90 days after it came.
  expect(await on('2027-02-15')).toContain('ALWAYS10');
  expect(await on('2027-02-16')).not.toContain('ALWAYS10');
  for (const today of ['2026-11-19', '2026-11-23', '2027-02-15', '2027-02-16', '2027-06-01']) {
    expect((await me(alex, today)).counts.codes).toBe((await on(today)).length);
  }
});

test('used and removed codes stay that way, even when the store sends them again', async () => {
  const [soon, both, pebble] = await offers();
  expect((await alex.patch<Offer>(`/api/offers/${both!.id}`, { status: 'used' })).body).toEqual({ ...both, status: 'used' });
  expect((await alex.patch<Offer>(`/api/offers/${soon!.id}`, { status: 'hidden' })).body.status).toBe('hidden');
  expect(await codes()).toEqual(['SAVE20', 'ALWAYS10']); // the one of the other store is another code
  expect((await offers())[0]!.id).toBe(pebble!.id);
  expect((await offers('show=past')).map(({ code, status }) => [code, status])).toEqual([['save20', 'used'], ['GONE25', 'active']]);

  world.microsoft.deliver(ALEX, advert('SAVE20', { ends: '24 December 2026', receivedAt: NOON + 1000 }));
  world.microsoft.deliver(ALEX, advert('SOON15', { receivedAt: NOON + 2000, from: PEBBLE, percent: 15 }));
  await sync(alex);
  expect(await codes()).toEqual(['SAVE20', 'ALWAYS10']);
  expect(await offers('show=past')).toMatchObject([{ id: both!.id, code: 'SAVE20', status: 'used', expiresOn: '2026-12-24' }, { code: 'GONE25' }]);

  await alex.patch(`/api/offers/${both!.id}`, { status: 'active' });
  await alex.patch(`/api/offers/${soon!.id}`, { status: 'active' });
  // The new SOON15 email doesn't give a last day, but the first one did, and that day is still to come.
  expect((await offers()).map(({ code, expiresOn }) => [code, expiresOn])).toEqual([
    ['SOON15', '2026-11-22'], ['SAVE20', '2026-12-24'], ['SAVE20', null], ['ALWAYS10', null],
  ]);
});

test('a code lives as long as an email with it is not deleted', async () => {
  const letter = await find(alex, '15% off everything this week');
  await alex.post('/api/messages/actions', { ids: [letter.id], action: 'archive' });
  expect(await codes()).toContain('SOON15');
  await alex.post('/api/messages/actions', { ids: [letter.id], action: 'trash' });
  expect(await codes()).not.toContain('SOON15');
  await alex.post('/api/messages/actions', { ids: [letter.id], action: 'restore' });
  expect(await codes()).toContain('SOON15');
  await alex.delete(`/api/accounts/${(await me()).accounts[0]!.id}`);
  expect(await codes()).toEqual(['save20', 'SAVE20']);
});

test('filters and search', async () => {
  const { accounts } = await me();
  expect(await codes(`accountId=${accounts[1]!.id}`)).toEqual(['save20', 'SAVE20']);
  expect(await codes('q=pebble')).toEqual(['SOON15', 'SAVE20']);
  expect(await codes('q=PINE+save')).toEqual(['SAVE20']);
  expect(await codes('q=%25')).toHaveLength(4);
  expect(await codes('q=100%25')).toEqual([]);
  expect(await codes('q=_')).toEqual([]);
});

test('a share is remembered for 30 days', async () => {
  const [soon, both] = await offers();
  await db.query(`insert into one_inbox.shares (store_key, code_key, shared_at) values ('northway-outdoor.example', 'SAVE20', now() - interval '29 days'), ('pebble-pine.example', 'SOON15', now() - interval '31 days')`);
  expect(await offers()).toMatchObject([{ id: soon!.id, shared: false }, { id: both!.id, shared: true }, { shared: false }, { shared: false }]);
  // The same store and code, whoever shared it.
  expect((await offers('', sam)).find(({ code }) => code === 'SAVE20')).toMatchObject({ shared: true });
});

test('findOffer gives what sharing needs, and only for one\'s own codes', async () => {
  const { user } = await me();
  const [, both] = await offers();
  expect(await findOffer(user.id, both!.id)).toEqual({ offer: both, storeKey: 'northway-outdoor.example', codeKey: 'SAVE20' });
  const secret = (await offers('', sam)).find(({ code }) => code === 'SAMONLY5')!;
  await expect(findOffer(user.id, secret.id)).rejects.toMatchObject({ code: 'not-found' });
  expect(await listOffers(user.id, { today: '2026-11-20', show: 'active' })).toEqual(await offers());
  expect(await countCodes(user.id, '2026-11-20')).toBe(4);
});

test('nobody sees or changes the codes of somebody else', async () => {
  expect((await codes('', sam)).sort()).toEqual(['SAMONLY5', 'SAVE20']);
  const secret = (await offers('', sam)).find(({ code }) => code === 'SAMONLY5')!;
  expect(await alex.patch(`/api/offers/${secret.id}`, { status: 'used' })).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  // Both have this one. What one of them does with it is nobody else's business.
  const [, both] = await offers();
  await alex.patch(`/api/offers/${both!.id}`, { status: 'hidden' });
  expect(await codes('', sam)).toContain('SAVE20');
  expect((await alex.get(`/api/offers?today=2026-11-20&accountId=${(await me(sam)).accounts[0]!.id}`)).status).toBe(404);
  const stranger = world.browser();
  expect((await stranger.get('/api/offers?today=2026-11-20')).status).toBe(401);
  expect((await stranger.patch(`/api/offers/${both!.id}`, { status: 'used' })).status).toBe(401);
});

test('nonsense gets a plain answer, never a crash', async () => {
  for (const query of ['', 'today=', 'today=yesterday', 'today=2026-13-01', 'today=2026-02-30', "today=2026-11-20'", 'today=2026-11-20&show=all']) {
    expect(await alex.get(`/api/offers?${query}`)).toMatchObject({ status: 400, body: { error: { code: 'bad-request' } } });
  }
  expect((await alex.get('/api/offers?today=2026-11-20&accountId=nope')).status).toBe(404);
  const [soon] = await offers();
  for (const body of [{}, { status: 'gone' }, { status: null }]) expect((await alex.patch(`/api/offers/${soon!.id}`, body)).status).toBe(400);
  for (const id of ['x', '%00', Buffer.from('a\n\0').toString('base64url'), Buffer.from("'; --\nX").toString('base64url'), 'x'.repeat(5000)]) {
    expect(await alex.patch(`/api/offers/${id}`, { status: 'used' })).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  }
});
