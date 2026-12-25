import { afterEach, beforeEach, expect, test } from 'vitest';
import type { FakePerson, Shown } from '../fake-discord/index.ts';
import { read } from '../fake-discord/read.ts';
import { db } from '../../lib/server/db.ts';
import { buttons, linkIn, startBotWorld, text, type BotWorld } from './bot-world.ts';
import { SITE, type Browser } from './world.ts';

let it: BotWorld;
beforeEach(async () => {
  it = await startBotWorld();
});
afterEach(() => it.world.close());

/** Opens the link and goes through with it: `who` is logged in to Discord in that browser, and signs in to
 *  this mailbox. Answers with where it ends, and whose pages they saw on the way. */
async function signIn(browser: Browser, link: string, who: FakePerson, email: string) {
  const { discord, microsoft } = it.world;
  const saw: string[] = [];
  let at = await browser.open(link);
  if (at.origin === discord.origin) {
    saw.push('Discord');
    at = await browser.open(await discord.approve(at.href, who.id));
  }
  if (at.origin === microsoft.origin) {
    saw.push('Microsoft');
    at = await browser.open(await microsoft.pick(at.href, email));
  }
  await it.world.settled();
  return { end: at.pathname + at.search, saw };
}

const mailboxesOf = async (who: FakePerson) =>
  (await db.query<{ email: string }>('select a.email from one_inbox.accounts a join one_inbox.users u on u.id = a.user_id where u.discord_id = $1 order by a.created_at', [who.id])).map(({ email }) => email);

test('somebody new adds a mailbox from Discord, and grabs its codes there', async () => {
  const before = it.everybodySees();
  const kit = it.world.discord.addPerson({ username: 'kit' });
  const browser = it.world.browser(); // nobody has ever logged in here
  const shown = await it.press('Add email', it.panel, kit);
  expect(shown.onlyFor).toBe(kit);
  expect(text(shown)).toMatch(/^Add your email/);
  expect(text(shown)).toMatch(/Microsoft’s own page/);

  const { end, saw } = await signIn(browser, linkIn(shown, 'Sign in with Microsoft'), kit, 'robin@outlook.example');
  expect(saw).toEqual(['Discord', 'Microsoft']);
  expect(end).toMatch(/^\/\?added=[0-9a-f-]{36}&from=discord$/);
  expect(await mailboxesOf(kit)).toEqual(['robin@outlook.example']);

  // Back in Discord, the same message says so, and carries on from there.
  expect(text(shown)).toMatch(/^robin@outlook\.example is connected/);
  expect(buttons(shown)).toEqual(['Grab promo codes', 'My inbox', 'Add another']);
  const count = it.world.discord.channel.length;
  await it.press('Grab promo codes', shown, kit);
  await it.world.settled();
  expect(text(shown)).toContain('READ5');
  expect(it.world.discord.channel).toHaveLength(count);
  expect(it.everybodySees()).toBe(before);

  // And they are logged in on the site.
  const { body } = await browser.get('/api/me?today=2026-12-25');
  expect(body.accounts).toMatchObject([{ email: 'robin@outlook.example' }]);
});

test('logged in on the site already, it goes straight to Microsoft', async () => {
  const shown = await it.press('Add email');
  expect(text(shown)).toContain('Connected so far: sam@outlook.example');
  const { end, saw } = await signIn(it.sam, linkIn(shown, 'Sign in with Microsoft'), it.person, 'sam.work@hotmail.example');
  expect(saw).toEqual(['Microsoft']);
  expect(end).toMatch(/^\/\?added=/);
  expect(await mailboxesOf(it.person)).toEqual(['sam@outlook.example', 'sam.work@hotmail.example']);
  expect(text(shown)).toMatch(/^sam\.work@hotmail\.example is connected/);

  // As many as they have, from the same message.
  await it.press('Add another', shown);
  expect(text(shown)).toContain('Connected so far: sam@outlook.example, sam.work@hotmail.example');
  await signIn(it.sam, linkIn(shown, 'Sign in with Microsoft'), it.person, 'robin@outlook.example');
  expect(text(shown)).toMatch(/^robin@outlook\.example is connected/);
});

test('a link that is passed on connects nothing, and logs nobody in', async () => {
  const shown = await it.press('Add email');
  const link = linkIn(shown, 'Sign in with Microsoft');
  const robin = await it.world.member('robin');
  const stranger = it.world.discord.addPerson({ username: 'stranger' });
  const empty = it.world.browser();
  for (const [browser, who] of [[robin, robin.person!], [empty, stranger]] as const) {
    const { end, saw } = await signIn(browser, link, who, 'robin@outlook.example');
    expect(saw).toEqual(['Discord']); // never as far as Microsoft
    expect(end).toBe('/?problem=somebody-else');
  }
  expect(await mailboxesOf(it.person)).toEqual(['sam@outlook.example']);
  expect(await mailboxesOf(robin.person!)).toEqual([]);
  expect((await empty.get('/api/me?today=2026-12-25')).status).toBe(401);
  expect((await robin.get('/api/me?today=2026-12-25')).body.user.name).toBe('robin'); // still themselves
  expect(text(shown)).toMatch(/^Add your email/);
});

test('somebody who is not in the server gets no further than the login', async () => {
  const shown = await it.press('Add email');
  const kit = it.world.discord.addPerson({ username: 'kit' });
  const theirs = await it.press('Add email', it.panel, kit);
  it.world.discord.setMember(kit.id, false);
  expect((await signIn(it.world.browser(), linkIn(theirs, 'Sign in with Microsoft'), kit, 'robin@outlook.example')).end).toBe('/?problem=not-member');
  expect(text(shown)).toMatch(/^Add your email/);
});

test('a mailbox Microsoft wants signed in to again is one press away', async () => {
  await db.query(`update one_inbox.accounts set status = 'reconnect'`);
  const grabbed = await it.press('Grab promo codes');
  expect(text(grabbed)).toContain('Microsoft wants you to sign in to sam@outlook.example again: Sign in');
  const [{ id }] = (await db.query<{ id: string }>('select id from one_inbox.accounts')) as [{ id: string }];
  const link = `${SITE}/api/auth/microsoft?member=${it.person.id}&account=${id}`;
  expect(read(grabbed.message.content).links).toEqual([link]);

  const shown = await it.press('Add email');
  expect(linkIn(shown, 'Sign in again: sam@outlook.example')).toBe(link);
  const fresh = it.world.browser(); // the login in between doesn't forget which mailbox it was
  const { end, saw } = await signIn(fresh, link, it.person, 'sam@outlook.example');
  expect(saw).toEqual(['Discord', 'Microsoft']);
  expect(end).toBe(`/?added=${id}&from=discord`);
  expect(await db.query('select status from one_inbox.accounts')).toEqual([{ status: 'ok' }]);
});

test('when the message in Discord can no longer be changed, adding still works', async () => {
  const shown = await it.press('Add email');
  const link = linkIn(shown, 'Sign in with Microsoft');
  it.world.discord.fail({ times: 9, status: 404, path: /@original$/ });
  expect((await signIn(it.sam, link, it.person, 'sam.work@hotmail.example')).end).toMatch(/^\/\?added=/);
  expect(text(shown)).toMatch(/^Add your email/);

  // Later than Discord allows, it isn't even tried.
  await db.query(`update one_inbox.adding set until = now() - interval '1 minute'`);
  const asked = it.world.discord.requests.length;
  await signIn(it.sam, link, it.person, 'robin@outlook.example');
  expect(it.world.discord.requests.slice(asked).filter(({ path }) => path.includes('@original'))).toEqual([]);
});

test('the key to the message is stored locked', async () => {
  await it.press('Add email');
  const [row] = await db.query<{ token: string }>('select token from one_inbox.adding');
  expect(row!.token).toMatch(/^v1\./);
});
