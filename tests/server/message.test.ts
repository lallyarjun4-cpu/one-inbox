import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import type { Me, MessageDetail, MessageSummary, Page } from '../../lib/types.ts';
import { listMessages, textToHtml } from '../../lib/server/messages.ts';
import { advert, ALEX, find, interfere, JO, leaveAlone, letters, list, listAll, NOON, SAM, subjects, sync, syncAll, WORK } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;
let sam: Browser;

beforeAll(async () => {
  world = await startWorld([
    {
      email: ALEX,
      name: 'Alex Morgan',
      emails: [
        ...letters(45),
        advert('SAVE20', { receivedAt: NOON - 1000 }),
        { from: JO, subject: 'The shed is 50% done, see C:\\garden_tools', text: 'Nearly there!\r\nSee https://jo.example/a?b=1&c=2.\r\n<b>Not bold</b>', receivedAt: new Date(NOON - 2000) },
        {
          from: JO,
          subject: 'Photos',
          html: '<p>Look: <img src="cid:sun@jo"></p>',
          receivedAt: new Date(NOON - 3000),
          to: [{ name: 'Alex Morgan', address: 'Alex@Outlook.example' }, { name: '', address: 'kim@fairweather.example' }],
          cc: [{ name: 'Sam Rivers', address: SAM }],
          attachments: [
            { name: 'sun.png', contentType: 'image/png', content: 'png', isInline: true, contentId: 'sun@jo' },
            { name: 'list.txt', contentType: 'text/plain', content: 'eggs' },
          ],
        },
        { from: JO, subject: 'Just a picture', html: '<img src="cid:moon">', receivedAt: new Date(NOON - 4000), attachments: [{ name: 'moon.gif', contentType: 'image/gif', content: 'gif', isInline: true, contentId: 'moon' }] },
        { from: JO, subject: 'Lost picture', html: '<p>No picture here</p>', receivedAt: new Date(NOON - 5000), attachments: [{ name: 'lost.jpg', contentType: 'image/jpeg', content: 'jpg', isInline: true, contentId: 'lost' }, { name: 'b.txt', contentType: 'text/plain', content: 'b' }] },
      ],
    },
    { email: WORK, name: 'Alex Morgan', kind: 'work', emails: letters(5, NOON - 1_800_000) },
    { email: SAM, name: 'Sam Rivers', emails: [{ from: JO, subject: 'For Sam only', receivedAt: new Date(NOON) }] },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await alex.addMailbox(WORK);
  await syncAll(alex);
  sam = await world.member('sam');
  await sam.addMailbox(SAM);
  await syncAll(sam);
});
afterEach(leaveAlone);
afterAll(() => world.close());

const accounts = async () => (await alex.get<Me>('/api/me?today=2026-11-20')).body.accounts;
const open = async (subject: string) => (await alex.get<MessageDetail>(`/api/messages/${(await find(alex, subject)).id}`)).body;
const calls = () => world.microsoft.requests.filter((request) => request.path.startsWith('/v1.0/me/messages')).length;

test('lists newest first over all mailboxes, and each filter keeps to itself', async () => {
  const everything = await listAll(alex, 'box=all');
  expect(everything).toHaveLength(55);
  const times = everything.map(({ receivedAt }) => receivedAt);
  expect(times).toEqual([...times].sort().reverse());

  expect(await subjects(alex, 'box=promos')).toEqual(['20% off everything this week']);
  const inbox = await listAll(alex, 'box=inbox');
  expect(inbox).toHaveLength(54);
  expect(await listAll(alex)).toEqual(inbox); // the Inbox when nothing is said

  const [first, second] = await accounts();
  expect(await listAll(alex, `box=all&accountId=${first!.id}`)).toHaveLength(50);
  expect((await listAll(alex, `accountId=${second!.id}`)).every(({ accountId }) => accountId === second!.id)).toBe(true);
  const unread = await listAll(alex, 'unread=1');
  expect(unread.length).toBe(inbox.filter(({ isRead }) => !isRead).length);
  expect(unread.every(({ isRead }) => !isRead)).toBe(true);

  expect(everything.find(({ codes }) => codes.length)).toMatchObject({
    from: { name: 'Northway Outdoor', address: 'offers@northway-outdoor.example' }, codes: ['SAVE20'], box: 'promos', isRead: false, hasAttachments: false,
  });
});

test('pages follow on from each other, even while new mail comes in', async () => {
  const expected = (await listAll(alex, 'box=all')).map(({ id }) => id);
  const seen: string[] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const { body }: { body: Page<MessageSummary> } = await alex.get(`/api/messages?box=all&limit=7&cursor=${cursor}`);
    seen.push(...body.items.map(({ id }) => id));
    cursor = body.nextCursor;
    if (seen.length === 14) {
      world.microsoft.deliver(ALEX, { from: JO, subject: 'In between', receivedAt: new Date(NOON + 60_000) });
      await sync(alex);
    }
  }
  expect(seen).toEqual(expected);
  world.microsoft.move(ALEX, world.microsoft.list(ALEX)[0]!.id, 'archive');
  await sync(alex);
});

test('emails that arrived in the same second are all there, once', async () => {
  const together = Array.from({ length: 9 }, (_, index) => world.microsoft.deliver(WORK, { from: JO, subject: `Together ${index}`, receivedAt: new Date(NOON + 5000) }));
  await sync(alex);
  const seen: string[] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const { body }: { body: Page<MessageSummary> } = await alex.get(`/api/messages?q=together&limit=2&cursor=${cursor}`);
    expect(body.items.length).toBeGreaterThan(0);
    seen.push(...body.items.map(({ subject }) => subject));
    cursor = body.nextCursor;
  }
  expect(new Set(seen).size).toBe(9);
  expect(seen).toHaveLength(9);
  for (const id of together) world.microsoft.erase(WORK, id);
  await sync(alex);
});

test('search looks for every word, exactly as typed', async () => {
  const search = (q: string, box = 'all') => subjects(alex, `box=${box}&q=${encodeURIComponent(q)}`);
  expect(await search('letter 7')).toEqual(['Letter 7', 'Letter 27', 'Letter 37', 'Letter 17'].sort((a, b) => Number(a.slice(7)) - Number(b.slice(7))));
  expect(await search('  FAIRWEATHER   photos ')).toEqual(['Photos']);
  expect(await search('save20')).toEqual(['20% off everything this week']); // a code
  expect(await search('northway')).toEqual(['20% off everything this week']); // a shop
  expect(await search('save20', 'inbox')).toEqual([]);
  // Signs that mean something to a database are just signs.
  expect(await search('50%')).toEqual(['The shed is 50% done, see C:\\garden_tools']);
  expect(await search('C:\\garden_')).toEqual(['The shed is 50% done, see C:\\garden_tools']);
  expect(await search('l_tter')).toEqual([]);
  expect(await search('%')).toHaveLength(2);
  expect(await search("'; drop table one_inbox.messages; --")).toEqual([]);
  expect(await search('\0')).toHaveLength(55);
  expect(await search('nothing like it')).toEqual([]);
  expect(await search(`letter ${'x'.repeat(5000)}`)).toEqual([]);
});

test('opening an email gets its text, its people and its files from Outlook', async () => {
  const before = calls();
  const photos = await open('Photos');
  expect(calls() - before).toBe(2);
  expect(photos).toMatchObject({
    subject: 'Photos', hasAttachments: true, why: null,
    from: JO,
    to: [{ name: 'Alex Morgan', address: 'alex@outlook.example' }, { name: 'kim@fairweather.example', address: 'kim@fairweather.example' }],
    cc: [{ name: 'Sam Rivers', address: SAM }],
  });
  expect(photos.html).toContain('<img src="cid:sun@jo">');
  expect(photos.outlookUrl).toMatch(/^https:\/\/outlook\.live\.com\//);
  expect(photos.attachments).toEqual([
    { id: expect.any(String), name: 'sun.png', contentType: 'image/png', size: 3, isInline: true, contentId: 'sun@jo', url: expect.stringMatching(/^\/api\/messages\/[0-9a-f-]+\/attachments\/[\w%-]+$/) },
    { id: expect.any(String), name: 'list.txt', contentType: 'text/plain', size: 4, isInline: false, contentId: null, url: expect.any(String) },
  ]);
  // It is the screen that decides when an email counts as read.
  expect(await find(alex, 'Photos')).toMatchObject({ isRead: false });

  expect((await open('Letter 4')).attachments).toEqual([]);
  expect((await open('20% off everything this week')).why).toEqual(expect.any(String));
});

test('pictures inside an email are found even when Outlook says there are no files', async () => {
  expect(await find(alex, 'Just a picture')).toMatchObject({ hasAttachments: false });
  expect((await open('Just a picture')).attachments).toMatchObject([{ name: 'moon.gif', isInline: true, contentId: 'moon' }]);
  // A picture the email never shows is a file like any other, or nobody would ever see it.
  expect((await open('Lost picture')).attachments).toMatchObject([{ name: 'lost.jpg', isInline: false }, { name: 'b.txt', isInline: false }]);
});

test('a plain email keeps its lines, and nothing in it becomes HTML', async () => {
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!url.includes('$select=body')) return response;
    const email = await response.json();
    return Response.json({ ...email, body: { contentType: 'text', content: 'Nearly there!\r\nSee https://jo.example/a?b=1&c=2.\r\n<b>Not bold</b>' }, webLink: 'javascript:alert(1)' });
  });
  const detail = await open('The shed is 50% done, see C:\\garden_tools');
  expect(detail.html).toBe(
    '<div>Nearly there!<br>See <a href="https://jo.example/a?b=1&amp;c=2">https://jo.example/a?b=1&amp;c=2</a>.<br>&lt;b&gt;Not bold&lt;/b&gt;</div>',
  );
  expect(detail.outlookUrl).toBeNull();
  expect(textToHtml('"><img src=x onerror=alert(1)> http://a.example/"onmouseover="x')).not.toMatch(/<img|"on/);
});

test('an email that is gone in Outlook says so', async () => {
  const { id } = await find(alex, 'Letter 44');
  world.microsoft.erase(ALEX, world.microsoft.list(ALEX).find(({ subject }) => subject === 'Letter 44')!.id);
  expect(await alex.get(`/api/messages/${id}`)).toMatchObject({ status: 404, body: { error: { code: 'not-found', message: 'This email is no longer in Outlook.' } } });
  await sync(alex);
  expect(await alex.get(`/api/messages/${id}`)).toMatchObject({ status: 404, body: { error: { code: 'not-found', message: 'That email is not here any more.' } } });
});

test('somebody else can neither list nor open what is mine', async () => {
  const mine = await find(alex, 'Photos');
  const [account] = await accounts();
  expect(await subjects(sam, 'box=all')).toEqual(['For Sam only']);
  expect(await subjects(sam, 'box=all&q=photos')).toEqual([]);
  const notFound = { status: 404, body: { error: { code: 'not-found' } } };
  const before = calls();
  expect(await sam.get(`/api/messages/${mine.id}`)).toMatchObject(notFound);
  expect(await sam.get(`/api/messages?accountId=${account!.id}`)).toMatchObject(notFound);
  // A page of my list read with somebody else's cursor is still a page of my list.
  const { body } = await alex.get<Page<MessageSummary>>('/api/messages?box=all&limit=3');
  expect((await sam.get(`/api/messages?box=all&cursor=${body.nextCursor}`)).body.items).toEqual([]);
  expect(calls()).toBe(before);
  const stranger = world.browser();
  for (const path of ['/api/messages', `/api/messages/${mine.id}`]) expect(await stranger.get(path)).toMatchObject({ status: 401 });
});

test('nonsense gets a plain answer, never a crash', async () => {
  for (const query of ['box=spam', 'limit=0', 'limit=101', 'limit=ten', 'limit=1.5', 'cursor=%00', 'cursor=bm9wZQ', `cursor=${Buffer.from("1 '").toString('base64url')}`]) {
    expect(await alex.get(`/api/messages?${query}`)).toMatchObject({ status: 400, body: { error: { code: 'bad-request' } } });
  }
  for (const id of ['1', 'undefined', '%00', "'", '00000000-0000-0000-0000-000000000000']) {
    expect(await alex.get(`/api/messages/${id}`)).toMatchObject({ status: 404 });
  }
  expect(await alex.get('/api/messages?accountId=nope')).toMatchObject({ status: 404 });
});

test('the Discord bot gets the same list', async () => {
  const { user } = (await alex.get<Me>('/api/me?today=2026-11-20')).body;
  const page = await listMessages(user.id, { box: 'inbox', limit: 5 });
  expect(page.items).toEqual((await list(alex)).slice(0, 5));
});
