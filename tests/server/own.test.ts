// Addresses the site makes itself: who gets one, what comes in, who can read it, and how it ends.

import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Account, Me, MessageDetail, MessageSummary, Page } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import type { FakePerson, Shown } from '../fake-discord/index.ts';
import { withSettings } from './auth-helpers.ts';
import { buttons, linkIn, text } from './bot-world.ts';
import { setupStatusFor } from './own-helpers.ts';
import { startWorld, type Browser, type World } from './world.ts';

const SECRET = 'only-for-tests-mail-0123456789-0123456789';
const CRON = 'a-made-up-secret-for-tests';
let world: World;
let panel: Shown;
let sam: FakePerson;
beforeEach(async () => {
  world = await startWorld([], { MAIL_DOMAIN: 'inbox.example', MAIL_SECRET: SECRET, CRON_SECRET: CRON, MICROSOFT_CLIENT_ID: '', MICROSOFT_CLIENT_SECRET: '' });
  panel = await world.panel();
  sam = world.discord.addPerson({ username: 'sam', name: 'Sam' });
}, 60_000);
afterEach(() => world.close());

const press = (who: FakePerson, label: string, on: Shown = panel) => world.ask(world.discord.press(who, on, label));
const addressIn = (shown: Shown) => /`([a-z]+\d{4}@inbox\.example)`/.exec(shown.message.content ?? '')?.[1] ?? '';
const logIn = async (person: FakePerson) => {
  const browser = world.browser();
  await browser.logIn(person);
  return browser;
};
const mail = (parts: { subject?: string; html?: string; from?: string; file?: string } = {}) =>
  [
    `From: ${parts.from ?? 'Northway Outdoor <news@northway.example>'}`,
    'To: Somebody <somebody@inbox.example>',
    `Subject: ${parts.subject ?? '20% off everything'}`,
    'Date: Thu, 1 Jan 1998 10:00:00 +0000',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="b"',
    '', '--b', 'Content-Type: text/html; charset=utf-8', '',
    parts.html ?? '<p>20% off everything. Use code <b>NORTH20</b> at checkout.</p><p>Unsubscribe</p>',
    ...(parts.file ? ['--b', 'Content-Type: text/html; name="page.html"', 'Content-Disposition: attachment; filename="page.html"', '', parts.file] : []),
    '--b--', '',
  ].join('\r\n');
const deliver = async (to: string, raw: string | Uint8Array = mail(), secret = SECRET) =>
  (await world.browser().send('POST', '/api/mail', { body: raw as BodyInit, headers: { origin: '', authorization: `Bearer ${secret}`, 'x-mail-to': to } })).status;
const all = async (browser: Browser, query = 'box=all') => (await browser.get<Page<MessageSummary>>(`/api/messages?${query}`)).body.items;
const me = async (browser: Browser) => (await browser.get<Me>('/api/me?today=2026-12-26')).body;
const daily = () => world.browser().send('GET', '/api/cron/sync', { headers: { authorization: `Bearer ${CRON}` } });

test('one press makes an address, mail to it arrives, and the code comes out in Discord and on the site', async () => {
  expect(buttons(panel)).toEqual(['Get an email', 'Grab promo codes', 'Past promos', 'My inbox', 'Website']);
  const shown = await press(sam, 'Get an email');
  expect(shown.onlyFor).toBe(sam);
  const address = addressIn(shown);
  expect(address).not.toBe('');
  expect(await deliver(address)).toBe(200);
  expect(text(await press(sam, 'My inbox'))).toContain('No emails here');
  expect(text(await press(sam, 'Grab promo codes'))).toContain('NORTH20');
  expect(text(await press(sam, 'Past promos'))).toContain('NORTH20');

  const browser = await logIn(sam);
  expect((await me(browser)).accounts).toMatchObject([{ email: address, kind: 'own', status: 'ok', loaded: 1 }]);
  expect((await me(browser)).canAdd).toEqual({ outlook: false, own: false });
  const [email] = await all(browser);
  expect(email).toMatchObject({ box: 'promos', codes: ['NORTH20'], from: { address: 'news@northway.example' } });
  expect(Date.parse(email!.receivedAt)).toBeGreaterThan(Date.now() - 60_000); // not the date the sender made up
  const { body } = await browser.get<MessageDetail>(`/api/messages/${email!.id}`);
  expect(body.html).toContain('NORTH20');
  expect(body).toMatchObject({ canReply: false, outlookUrl: null });
  expect((await browser.post(`/api/messages/${email!.id}/reply`, { text: 'Hi' })).status).toBe(400);
  expect((await browser.post('/api/sync')).body).toEqual({ accounts: [], more: false });
});

test('the site gives the same address as the bot, and never a second one', async () => {
  const browser = await logIn(sam);
  expect((await me(browser)).canAdd.own).toBe(true);
  const made = await Promise.all([1, 2, 3].map(() => browser.post<Account>('/api/accounts')));
  expect(new Set(made.map(({ body }) => body.email)).size).toBe(1);
  expect(addressIn(await press(sam, 'Get an email'))).toBe(made[0]!.body.email);
  const months = (Date.parse(made[0]!.body.closesAt!) - Date.now()) / 86_400_000;
  expect(months).toBeGreaterThan(180);
  expect(months).toBeLessThan(185);
  expect((await world.browser().post('/api/accounts')).status).toBe(401);
});

test('nobody else can read, open, change or download what somebody was sent', async () => {
  const robin = world.discord.addPerson({ username: 'robin' });
  const address = addressIn(await press(sam, 'Get an email'));
  await press(robin, 'Get an email');
  await deliver(address, mail({ subject: 'Only for Sam', file: '<script>alert(1)</script>' }));
  const [mine, theirs] = [await logIn(sam), await logIn(robin)];
  const [email] = await all(mine);
  const detail = (await mine.get<MessageDetail>(`/api/messages/${email!.id}`)).body;
  const file = detail.attachments[0]!.url;

  expect(await all(theirs)).toEqual([]);
  expect((await theirs.get(`/api/messages/${email!.id}`)).status).toBe(404);
  expect((await theirs.send('GET', file)).status).toBe(404);
  expect((await theirs.post('/api/messages/actions', { ids: [email!.id], action: 'trash' })).body.done).toEqual([]);
  expect((await theirs.delete(`/api/accounts/${email!.accountId}`)).status).toBe(404);
  expect(text(await press(robin, 'My inbox'))).not.toContain('Only for Sam');
  expect((await world.browser().send('GET', file)).status).toBe(401);

  // A page somebody sent is only ever a download.
  const download = await mine.send('GET', file);
  expect(await download.text()).toContain('alert(1)');
  expect(download.headers.get('content-type')).toBe('application/octet-stream');
  expect(download.headers.get('content-disposition')).toMatch(/^attachment/);

  // And the database only has it locked.
  const [row] = await db.query<{ raw: string }>('select raw from one_inbox.letters');
  expect(row!.raw).not.toContain('Only for Sam');
  expect(row!.raw.startsWith('v1.')).toBe(true);
});

test('only the mail program gets in, and only to addresses that are open', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  for (const wrong of ['', 'x', `${SECRET}x`]) expect(await deliver(address, mail(), wrong)).toBe(403);
  await withSettings({ MAIL_SECRET: '' }, async () => expect(await deliver(address, mail(), '')).toBe(403));
  expect(await deliver('nobody1234@inbox.example')).toBe(404);
  expect(await deliver(`${address}' or 1=1`)).toBe(404);
  expect(await deliver(address, new Uint8Array(2_500_001))).toBe(413);
  const raw = mail();
  expect(await deliver(address.toUpperCase(), raw)).toBe(200);
  expect(await deliver(address, raw)).toBe(200); // the same one again
  expect(await deliver(address.replace('@', '+shop@'), mail({ subject: 'With a plus' }))).toBe(200);
  expect(await all(await logIn(sam))).toHaveLength(2);
});

test('odd emails are kept too', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  const odd = ['', 'no headers at all', 'Subject: \0\r\n\r\n\0', mail({ from: '', subject: '' }), new Uint8Array([255, 0, 254, 13, 10, 200])];
  for (const raw of odd) expect(await deliver(address, raw)).toBe(200);
  const browser = await logIn(sam);
  const items = await all(browser);
  expect(items).toHaveLength(odd.length);
  for (const { id } of items) expect((await browser.get(`/api/messages/${id}`)).status).toBe(200);
});

test('reading, archiving, deleting and undoing work without Outlook, and archived mail is still found', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  await deliver(address, mail({ subject: 'Receipt', html: '<p>Hello</p>' }));
  const browser = await logIn(sam);
  const [{ id }] = (await all(browser)) as [MessageSummary];
  const act = async (action: string) => expect((await browser.post('/api/messages/actions', { ids: [id], action })).body).toEqual({ done: [id], failed: [] });
  await act('read');
  expect((await all(browser))[0]!.isRead).toBe(true);
  await act('archive');
  expect(await all(browser)).toHaveLength(0);
  expect(await all(browser, 'box=all&q=receipt')).toHaveLength(1);
  await db.query(`update one_inbox.messages set touched_at = now() - interval '60 days'`);
  expect((await daily()).status).toBe(200);
  await act('restore');
  expect(await all(browser)).toHaveLength(1);
  await act('trash');
  expect(await all(browser, 'box=all&q=receipt')).toHaveLength(0);
  await db.query(`update one_inbox.messages set touched_at = now() - interval '31 days'`);
  await daily();
  expect(await db.query('select 1 from one_inbox.letters')).toHaveLength(0);
});

test('a full mailbox drops its oldest emails and never the newest', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  for (const subject of ['First', 'Second', 'Third']) await deliver(address, mail({ subject }));
  await db.query('update one_inbox.letters set size = 3000000');
  await deliver(address, mail({ subject: 'Fourth' }));
  expect((await all(await logIn(sam))).map(({ subject }) => subject).sort()).toEqual(['Fourth', 'Third']);
});

test('people are told before it closes, then it closes, and nobody gets that address again', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  await deliver(address);
  await db.query(`update one_inbox.users set seen_at = now() - interval '120 days'`);
  await daily();
  expect(world.discord.direct).toEqual([]);
  await db.query(`update one_inbox.addresses set closes_at = now() + interval '10 days'`);
  await daily();
  await daily();
  expect(world.discord.direct).toHaveLength(1);
  expect(world.discord.direct[0]).toMatchObject({ to: sam.id, content: expect.stringContaining(address) });
  expect(text(await press(sam, 'My inbox'))).toContain('closes on');

  await db.query(`update one_inbox.addresses set closes_at = now() - interval '1 second'`);
  expect(await deliver(address)).toBe(404); // at once, not only after the daily check
  await daily();
  expect(await db.query('select 1 from one_inbox.letters')).toHaveLength(0);
  expect(addressIn(await press(sam, 'Get an email'))).not.toBe(address);
  expect(await db.query('select 1 from one_inbox.addresses')).toHaveLength(2);
});

test('closing it early, or deleting everything, is no way to get more of them', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  const browser = await logIn(sam);
  await browser.delete(`/api/accounts/${(await me(browser)).accounts[0]!.id}`);
  expect(await deliver(address)).toBe(404);
  expect(text(await press(sam, 'Get an email'))).toContain('You can get a new one from');
  await browser.delete('/api/me');
  expect(text(await press(sam, 'Get an email'))).toContain('You can get a new one from');
  // What stays doesn't say who it was.
  expect(JSON.stringify(await db.query('select * from one_inbox.addresses'))).not.toContain(sam.id);
});

test('the owner can switch somebody off and on again, and nobody else can', async () => {
  const address = addressIn(await press(sam, 'Get an email'));
  const say = async (who: FakePerson, allowed: boolean) =>
    text(await world.ask(world.discord.command(who, 'email', {}, [{ name: 'member', value: sam.id }, { name: 'allowed', value: allowed }])));
  expect(world.discord.commands.map(({ name }) => name)).toEqual(['setup', 'email']);
  expect(await say(sam, false)).toContain('Only the owner');
  expect(await deliver(address)).toBe(200);
  await say(world.discord.owner, false);
  expect(await deliver(address, mail({ subject: 'Later' }))).toBe(404);
  const browser = await logIn(sam);
  expect(await all(browser)).toHaveLength(1);
  await say(world.discord.owner, true);
  expect(await deliver(address, mail({ subject: 'Later' }))).toBe(200);
});

test('without the settings for mail there is no button, and nothing to press', async () => {
  await withSettings({ MAIL_DOMAIN: '' }, async () => {
    expect(buttons(await world.panel())).not.toContain('Get an email');
    expect(text(await press(sam, 'Get an email'))).toContain('can’t make email addresses');
  });
});

test('the site opens with mail or with Microsoft, but not with neither', async () => {
  expect((await setupStatusFor()).ready).toBe(true);
  await withSettings({ MAIL_SECRET: 'short' }, async () => expect((await setupStatusFor()).ready).toBe(false));
  await withSettings({ MAIL_DOMAIN: 'https://inbox.example' }, async () => expect((await setupStatusFor()).ready).toBe(false));
});

test('somebody without a mailbox is offered one, whichever button they press', async () => {
  for (const label of ['My inbox', 'Grab promo codes', 'Past promos']) expect(buttons(await press(sam, label))).toEqual(['Get an email']);
  expect(linkIn(panel, 'Website')).toBeTruthy();
});
