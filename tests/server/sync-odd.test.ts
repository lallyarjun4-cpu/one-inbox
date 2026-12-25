// Things Outlook does now and then, or that go wrong at the worst moment.

import { afterEach, expect, test, vi } from 'vitest';
import type { Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { syncPerson } from '../../lib/server/sync.ts';
import { advert, ALEX, find, interfere, JO, leaveAlone, letters, list, listAll, NOON, subjects, sync, syncAll } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;
afterEach(async () => {
  leaveAlone();
  vi.restoreAllMocks();
  await world.close();
});

async function start(emails = letters(3)) {
  world = await startWorld([{ email: ALEX, name: 'Alex Morgan', emails }]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
}

const account = async () => (await alex.get<Me>('/api/me?today=2026-11-20')).body.accounts[0]!;
const inOutlook = (subject: string) => world.microsoft.list(ALEX).find((email) => email.subject === subject)!.id;
const act = (id: string, action: string) => alex.post('/api/messages/actions', { ids: [id], action });

/** Changes the pages of the change list on their way to us. */
function changePages(change: (page: any, url: string) => any): void {
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!url.includes('/delta') || !response.ok) return response;
    const page = await response.json();
    return Response.json(change(page, url) ?? page);
  });
}

test('odd emails are kept as well as they can be', async () => {
  const noisy = vi.spyOn(console, 'error').mockImplementation(() => {});
  await start([
    { from: JO, subject: `Nothing\0 to see \u202Ehere\u2069 ${'very '.repeat(2000)}long`, text: 'Hi', receivedAt: new Date(NOON) },
    { from: { name: `Half \uD83D`, address: 'HALF@Fairweather.Example' }, subject: 'Half an emoji \uDE00', html: '<p>\uD83D</p>', receivedAt: new Date(NOON - 1000) },
    { from: JO, subject: 'Padded', html: `<p>Now to read${'&#847;&zwnj;&nbsp;'.repeat(60)}</p><p>The rest</p>`, receivedAt: new Date(NOON - 2000) },
    { from: JO, subject: 'Enormous', html: `<p>${'All work and no play. '.repeat(150_000)}</p>`, receivedAt: new Date(NOON - 3000) },
    { from: JO, subject: 'Nobody', html: '<p>Hello</p>', receivedAt: new Date(NOON - 4000) },
    { from: JO, subject: 'Empty', html: '', receivedAt: new Date(NOON - 5000) },
    { from: { name: 'Family 👨‍👩‍👧', address: 'family@fairweather.example' }, subject: 'Picnic 👨‍👩‍👧 on Sunday', html: '<p>👨‍👩‍👧</p>', receivedAt: new Date(NOON - 9000) },
  ]);
  changePages((page) => {
    for (const email of page.value) {
      if (email.subject === 'Nobody') Object.assign(email, { from: null, sender: null, receivedDateTime: null, isRead: 'true' });
      if (email.subject === 'Empty') Object.assign(email, { subject: null, body: null, bodyPreview: null, receivedDateTime: '0001-01-01T00:00:00Z', sentDateTime: null, hasAttachments: null, from: { emailAddress: {} } });
    }
    page.value.push(null, {}, { id: 7 });
  });
  await syncAll(alex);
  const messages = await list(alex);
  expect(messages).toHaveLength(7);
  const [now, first, half, padded, enormous, nobody, family] = messages;
  expect(now).toMatchObject({ subject: '(no subject)', from: { name: 'Unknown sender', address: '' }, preview: '', isRead: false });
  expect(Math.abs(Date.now() - Date.parse(now!.receivedAt))).toBeLessThan(60_000);
  expect(first!.subject).toMatch(/^Nothing to see here very very /);
  expect(first!.subject.length).toBeLessThanOrEqual(500);
  expect(half).toMatchObject({ from: { name: 'Half \uFFFD', address: 'half@fairweather.example' }, subject: 'Half an emoji \uFFFD' });
  expect(padded!.preview).toBe('Now to read The rest');
  expect(enormous!.subject).toBe('Enormous');
  expect(nobody).toMatchObject({ from: { name: 'Unknown sender', address: '' }, isRead: true, receivedAt: new Date(NOON - 6000).toISOString() });
  expect(family).toMatchObject({ subject: 'Picnic 👨‍👩‍👧 on Sunday', from: { name: 'Family 👨‍👩‍👧' } });
  expect(noisy).not.toHaveBeenCalled();
});

test('something else where text belongs does no harm', async () => {
  await start(letters(60));
  const { user } = (await alex.get<Me>('/api/me?today=2026-11-20')).body;
  const nonsense = [null, 7, 'words', [], { id: 8, subject: 'No id' }, { id: 'a\0b', subject: 'Not an id' }, { id: '', subject: 'Empty id' }];
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!/\/messages(\/delta)?\?/.test(url) || !response.ok) return response;
    const page = await response.json();
    page.value.unshift(...nonsense);
    const letter = (number: number) => page.value.find((email: any) => email?.subject === `Letter ${number}`) ?? {};
    Object.assign(letter(1), { subject: 42, bodyPreview: { a: 1 }, body: 'just this', from: 'Jo', sender: { emailAddress: { name: [], address: 5 } } });
    Object.assign(letter(2), { body: { contentType: 3, content: ['x'] }, receivedDateTime: {}, sentDateTime: 12, isRead: 1, hasAttachments: 'yes' });
    return Response.json(page);
  });
  await syncPerson(user.id, 5); // a page or so, then the newest ones are asked for as well
  expect(await syncAll(alex)).toMatchObject([{ state: 'done' }]);
  const messages = await listAll(alex, 'box=all');
  expect(messages).toHaveLength(60);
  expect(messages.find(({ subject }) => subject === '(no subject)')).toMatchObject({ from: { name: 'Unknown sender', address: '' }, preview: '', receivedAt: new Date(NOON).toISOString() });
  expect(messages.find(({ subject }) => subject === 'Letter 2')).toMatchObject({ isRead: false, hasAttachments: false });

  const { id } = messages.find(({ subject }) => subject === 'Letter 3')!;
  interfere(async () => Response.json({ body: { contentType: {}, content: 9 }, toRecipients: 'everybody', ccRecipients: [null, 4, { emailAddress: { address: 6 } }], webLink: 1 }));
  expect(await alex.get(`/api/messages/${id}`)).toMatchObject({ status: 200, body: { html: '', to: [], cc: [], attachments: [], outlookUrl: null } });
});

test('an email the database will not take is left out, and the rest go through', async () => {
  const noisy = vi.spyOn(console, 'error').mockImplementation(() => {});
  await start([...letters(3), { ...letters(1)[0]!, subject: 'Poison' }, advert('POISON'), advert('SAVE20')]);
  await db.query(`create function one_inbox.refuse() returns trigger language plpgsql as $$ begin raise exception 'no: %', new; end $$`);
  await db.query(`create trigger refuse before insert on one_inbox.messages for each row when (new.subject = 'Poison') execute function one_inbox.refuse()`);
  await db.query(`create trigger refuse before insert on one_inbox.offers for each row when (new.code = 'POISON') execute function one_inbox.refuse()`);
  expect(await syncAll(alex)).toMatchObject([{ state: 'done' }]);
  const messages = await list(alex, 'box=all');
  expect(messages.map(({ subject }) => subject).sort()).toEqual(['20% off everything this week', '20% off everything this week', 'Letter 1', 'Letter 2', 'Letter 3']);
  // The one whose code was refused is there without it.
  expect(messages.flatMap(({ codes }) => codes)).toEqual(['SAVE20']);
  // What the database says about it has the email in it. The log must not.
  expect(noisy).toHaveBeenCalled();
  expect(JSON.stringify(noisy.mock.calls)).not.toMatch(/Poison|garden|checkout/);
});

test('half an email, the same one twice, and one that is both here and gone', async () => {
  await start(letters(6));
  await syncAll(alex);
  const [first, second, third, fourth, fifth] = world.microsoft.list(ALEX);
  world.microsoft.move(ALEX, fourth!.id, 'archive');
  const missed = world.microsoft.deliver(ALEX, { from: JO, subject: 'Missed', receivedAt: new Date(NOON + 1000) });
  changePages((page) => {
    page.value = page.value.filter((email: { id: string }) => email.id !== missed);
    page.value.unshift({ id: first!.id, '@removed': { reason: 'deleted' } }, { id: fourth!.id, isRead: false });
    page.value.push(
      { id: first!.id, isRead: true }, // still here, whatever the line above says
      { id: second!.id, '@removed': { reason: 'deleted' } }, { id: second!.id, isRead: false }, { id: second!.id, '@removed': { reason: 'deleted' } },
      { id: third!.id, isRead: 'true' }, { id: third!.id, isRead: false },
      { id: missed, isRead: false }, // never seen before, and nothing but this
      { id: fifth!.id, categories: ['Blue'] },
    );
  });
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'done', added: 1 }] });
  expect(await list(alex)).toMatchObject([
    { subject: 'Missed', isRead: false }, { subject: 'Letter 1', isRead: true }, { subject: 'Letter 2', isRead: false },
    { subject: 'Letter 3', isRead: false }, { subject: 'Letter 5', isRead: true }, { subject: 'Letter 6', isRead: false },
  ]);
});

test('a page too big for Outlook is taken in small bites', async () => {
  await start(letters(40));
  const sizes: number[] = [];
  interfere(async (url, init, answer) => {
    const size = Number(/maxpagesize=(\d+)/.exec(new Headers(init?.headers).get('prefer') ?? '')?.[1]);
    if (!url.includes('/delta')) return answer();
    sizes.push(size);
    return size > 1 && sizes.length < 3 ? new Response('<html>Gateway Timeout</html>', { status: 504 }) : answer();
  });
  expect(await syncAll(alex)).toMatchObject([{ state: 'done', added: 40 }]);
  expect(sizes.slice(0, 6)).toEqual([25, 25, 1, 2, 4, 8]);
});

test('an answer that leads nowhere is not followed for ever', async () => {
  await start(letters(30));
  let answers = 0;
  let first: string | undefined;
  changePages((page, url) => {
    answers++;
    if (url.includes('$select')) return void (first = page['@odata.nextLink']);
    page['@odata.nextLink'] = first; // the same place again
    delete page['@odata.deltaLink'];
  });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(answers).toBeLessThan(5);

  changePages((page) => {
    delete page['@odata.nextLink'];
    delete page['@odata.deltaLink'];
  });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  leaveAlone();
  expect(await syncAll(alex)).toMatchObject([{ state: 'done' }]);
  expect(await account()).toMatchObject({ status: 'ok', loaded: 30 });
});

test('a link to anywhere but Outlook is never followed', async () => {
  await start(letters(3));
  const asked: string[] = [];
  interfere(async (url, _, answer) => {
    asked.push(new URL(url).origin);
    const response = await answer();
    if (!url.includes('/delta')) return response;
    const page = await response.json();
    return Response.json({ ...page, '@odata.nextLink': 'https://elsewhere.example/v1.0/me/messages/delta?$skiptoken=1', '@odata.deltaLink': undefined });
  });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(new Set(asked)).toEqual(new Set([world.microsoft.origin]));
});

test.each([
  [400, 'ErrorInvalidSyncStateData', 'done'],
  [404, 'ErrorItemNotFound', 'done'],
  [400, 'resyncRequired', 'done'],
  [404, 'MailboxNotEnabledForRESTAPI', 'error'], // about the mailbox, so starting again is no use
  [403, 'ErrorAccessDenied', 'error'],
])('a saved place that Outlook answers with %i %s', async (status, code, state) => {
  await start(letters(3));
  await syncAll(alex);
  const starts: string[] = [];
  interfere(async (url, _, answer) => {
    if (url.includes('$deltatoken') && !starts.length) {
      return Response.json({ error: { code: 'BadRequest', message: '', innerError: { code } } }, { status });
    }
    if (url.includes('/delta')) starts.push(url);
    return answer();
  });
  const accounts = await syncAll(alex);
  expect(accounts).toMatchObject([{ state }]);
  expect(starts.length > 0).toBe(state === 'done');
  expect(await list(alex)).toHaveLength(3);
});

test('a saved place that never works again is left after an hour, for a way round it', async () => {
  await start(letters(3));
  await syncAll(alex);
  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  const dead = world.microsoft.requests.length;
  let broken = '';
  interfere(async (url, _, answer) => {
    // The first saved place we use is the one that is broken from now on.
    if (url.includes('$deltatoken')) broken ||= url;
    return url === broken ? new Response('', { status: 500 }) : answer();
  });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(world.microsoft.requests).toHaveLength(dead); // it could be over in a minute, so nothing drastic yet
  expect(await list(alex)).toHaveLength(3);

  await db.query(`update one_inbox.accounts set synced_at = now() - interval '61 minutes'`);
  expect(await syncAll(alex)).toMatchObject([{ state: 'done' }]);
  expect(await subjects(alex)).toEqual(['New', 'Letter 1', 'Letter 2', 'Letter 3']);
  expect(await account()).toMatchObject({ status: 'ok', problem: null });
});

test('when all of Outlook is down for hours, the saved place is kept', async () => {
  await start(letters(3));
  await syncAll(alex);
  const places = () => db.query('select sync_link, sync_loading, sync_round from one_inbox.accounts');
  const before = await places();
  await db.query(`update one_inbox.accounts set synced_at = now() - interval '5 hours'`);
  interfere(async (url, _, answer) => (url.includes('/v1.0/') ? new Response('', { status: 502 }) : answer()));
  for (let turn = 0; turn < 2; turn++) expect(await sync(alex)).toMatchObject({ more: false, accounts: [{ state: 'error' }] });
  expect(await account()).toMatchObject({ status: 'error', problem: 'Outlook is not answering properly right now.' });
  expect(await places()).toEqual(before);
  leaveAlone();
  world.microsoft.deliver(ALEX, { from: JO, subject: 'New', receivedAt: new Date(NOON + 1000) });
  expect(await sync(alex)).toMatchObject({ accounts: [{ state: 'done', added: 1 }] });
  expect(await account()).toMatchObject({ status: 'ok', problem: null });
});

test('a check under way does not undo what somebody does meanwhile', async () => {
  await start(letters(12));
  await syncAll(alex);
  // Outlook gives its answers now, but they only arrive after the buttons have been pressed.
  for (const { id, isRead } of world.microsoft.list(ALEX)) world.microsoft.setRead(ALEX, id, !isRead);
  world.microsoft.setDelay(250);
  const checking = sync(alex);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const [read, archived, trashed, moved] = await list(alex);
  world.microsoft.setDelay(0);
  await Promise.all([act(read!.id, 'read'), act(archived!.id, 'archive'), act(trashed!.id, 'trash'), act(moved!.id, 'to-promos')]);
  await checking;
  for (let again = 0; again < 2; again++) {
    const now = await list(alex, 'box=all');
    expect(now.map(({ subject }) => subject)).not.toContain(archived!.subject);
    expect(now.map(({ subject }) => subject)).not.toContain(trashed!.subject);
    expect(now).toHaveLength(10);
    expect(now.find(({ id }) => id === read!.id)).toMatchObject({ isRead: true });
    expect(now.find(({ id }) => id === moved!.id)).toMatchObject({ box: 'promos', isRead: true });
    await sync(alex);
  }
});

test('archive and undo, over and over, ends up in the Inbox', async () => {
  await start(letters(3));
  await syncAll(alex);
  const { id } = await find(alex, 'Letter 2');
  await act(id, 'archive');
  await act(id, 'restore');
  await sync(alex);
  expect(await subjects(alex)).toEqual(['Letter 1', 'Letter 2', 'Letter 3']);
  await act(id, 'trash');
  await sync(alex);
  await act(id, 'restore');
  await act(id, 'archive');
  await sync(alex);
  expect(await subjects(alex)).toEqual(['Letter 1', 'Letter 3']);
  await act(id, 'restore');
  await sync(alex);
  expect((await find(alex, 'Letter 2')).id).toBe(id);
});

test('an email moved back from here at the very end of a full load is not thrown away', async () => {
  await start(letters(30));
  await syncAll(alex);
  const { id, subject } = await find(alex, 'Letter 28');
  await act(id, 'archive');
  await sync(alex);
  await alex.post(`/api/accounts/${(await account()).id}/rescan`);
  let looks = 0;
  interfere(async (url, _, answer) => {
    const response = await answer();
    // The last look has been given: from here on, only our own table knows that it is back.
    if (url.includes('/delta') && url.includes('$deltatoken') && !looks++) await act(id, 'restore');
    return response;
  });
  await syncAll(alex);
  expect(looks).toBeGreaterThan(0);
  expect(await subjects(alex)).toContain(subject);
});

test('a rescan reads everything again and forgets nothing the person did', async () => {
  await start([...letters(30), advert('SAVE20'), advert('EXTRA15', { from: { name: 'Pebble & Pine', address: 'news@pebble-pine.example' } })]);
  await syncAll(alex);
  const offers = async (show: string) => (await alex.get(`/api/offers?today=2026-11-20&show=${show}`)).body.items as { id: string; code: string }[];
  const used = (await offers('active')).find(({ code }) => code === 'SAVE20')!;
  await alex.patch(`/api/offers/${used.id}`, { status: 'used' });
  await act((await find(alex, 'Letter 9')).id, 'to-promos');
  const shop = (await list(alex, 'box=promos')).find(({ codes }) => codes.includes('EXTRA15'))!;
  await alex.post('/api/messages/actions', { ids: [shop.id], action: 'to-inbox', always: true });
  const before = await list(alex, 'box=all');

  await alex.post(`/api/accounts/${(await account()).id}/rescan`);
  expect(await account()).toMatchObject({ status: 'syncing', loaded: 32 });
  expect(await list(alex, 'box=all')).toEqual(before);
  await syncAll(alex);
  expect(await list(alex, 'box=all')).toEqual(before);
  expect((await offers('active')).map(({ code }) => code)).toEqual(['EXTRA15']);
  expect((await offers('past')).map(({ code }) => code)).toEqual(['SAVE20']);
  expect(await account()).toMatchObject({ status: 'ok' });
});
