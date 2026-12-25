import { afterEach, beforeEach, expect, test } from 'vitest';
import { read } from '../fake-discord/read.ts';
import { db } from '../../lib/server/db.ts';
import { ago, letter, linkIn, startBotWorld, text, type BotWorld } from './bot-world.ts';
import { SITE } from './world.ts';

let it: BotWorld;
beforeEach(async () => {
  it = await startBotWorld();
});
afterEach(() => it.world.close());

test('My inbox shows who wrote and about what, never what it says', async () => {
  await it.sam.addMailbox('sam.work@hotmail.example');
  const before = it.everybodySees();
  const shown = await it.press('My inbox');
  await it.world.settled();
  expect(shown.onlyFor).toBe(it.person);
  expect(text(shown)).toMatch(/● Priya Shah to sam@outlook\.example, \[.{16}\]\nDinner on Friday\? Open/);
  expect(text(shown).indexOf('Priya')).toBeLessThan(text(shown).indexOf('Jo Bright'));
  expect(JSON.stringify(shown.message)).not.toContain('secret middle');
  expect(it.everybodySees()).toBe(before);

  // The link opens that email on the site.
  const { body } = await it.sam.get('/api/messages?box=inbox');
  expect(read(shown.message.content).links).toEqual(body.items.map(({ id }: { id: string }) => `${SITE}/#/inbox/${id}`));

  await it.press('sam.work@hotmail.example', shown);
  expect(text(shown)).toContain('Jo Bright');
  expect(text(shown)).not.toContain('Priya');
  await it.press('All mailboxes', shown);
  expect(text(shown)).toContain('Priya');
});

test('older emails are a button away', async () => {
  for (let i = 1; i <= 12; i++) it.world.microsoft.deliver('sam@outlook.example', letter(`Friend ${i}`, `Letter ${i}`, ago(10 + i)));
  const shown = await it.press('My inbox');
  expect(text(shown)).toContain('page 1 of 3');
  await it.press('Older', shown);
  await it.press('Older', shown);
  expect(text(shown)).toContain('Letter 12');
  expect(() => it.world.discord.press(it.person, shown, 'Older')).toThrow();
  await it.press('Newer', shown);
  expect(text(shown)).toContain('page 2 of 3');
});

test('somebody without a mailbox gets the way to add one, whatever they press', async () => {
  const visitor = it.world.discord.addPerson({ username: 'visitor' });
  const empty = await it.world.member('empty'); // logged in on the site, but nothing more
  for (const who of [visitor, empty.person!]) {
    for (const label of ['Grab promo codes', 'Past promos', 'My inbox']) {
      const shown = await it.press(label, it.panel, who);
      expect(shown.onlyFor).toBe(who);
      expect(text(shown)).toMatch(/^You haven’t added your email yet/);
      expect(linkIn(shown, 'Sign in with Microsoft')).toBe(`${SITE}/api/auth/microsoft?member=${who.id}`);
    }
  }
});

test('what strangers write is shown as they wrote it, and does nothing', async () => {
  const nasty = '@everyone **hi** [win](https://evil.example/x) <@123456789012345678> https://evil.example `x` ||s||';
  it.world.microsoft.deliver('sam@outlook.example', letter(nasty, `${nasty} ${'long '.repeat(80)}`, ago(0)));
  const shown = await it.press('My inbox');
  const { text: seen, links, pings } = read(shown.message.content);
  expect(seen).toContain('@everyone **hi** [win]');
  expect(pings).toEqual([]);
  expect(links.every((link) => link.startsWith(SITE))).toBe(true);
  expect(shown.message.allowed_mentions).toEqual({ parse: [] });
});

test('the longest names still fit in one message', async () => {
  const long = '*_~`|>#[](){}!'.repeat(30);
  await db.query(`update one_inbox.accounts set nickname = $1, status = 'reconnect'`, [long.slice(0, 40)]);
  await db.query(
    `insert into one_inbox.messages (user_id, account_id, outlook_id, from_name, from_address, subject, preview, received_at, is_read, has_attachments, box, store, store_key, search, round)
     select user_id, id, 'o' || n, $1, 'a@b.example', $1, '', now() - n * interval '1 minute', false, false, 'inbox', $1, 's' || n, '', 1
     from one_inbox.accounts, generate_series(1, 30) n`,
    [long],
  );
  await db.query(
    `insert into one_inbox.offers (message_id, user_id, account_id, store, store_key, code, code_key, headline, expires_on, received_at)
     select id, user_id, account_id, $1, store_key, repeat('X', 40), repeat('X', 40), $1, current_date + 200, received_at from one_inbox.messages where outlook_id like 'o%'`,
    [long],
  );
  // `ask` throws when Discord would refuse a message.
  const grabbed = await it.press('Grab promo codes');
  await it.world.settled();
  expect(text(grabbed)).toMatch(/30 new promo codes|3\d new promo codes/);
  for (const label of ['Past promos', 'My inbox', 'Add email']) await it.press(label);
});

test('when Outlook is slow, Discord shows that it is thinking and the answer follows', async () => {
  it.world.microsoft.setDelay(900);
  const shown = await it.press('Grab promo codes');
  expect(shown).toMatchObject({ thinking: true, onlyFor: it.person });
  await it.world.settled();
  expect(shown.thinking).toBe(false);
  expect(shown.onlyFor).toBe(it.person);
  expect(text(shown)).toContain('NORTH-20');
  it.world.microsoft.setDelay(0);
  expect(text(await it.press('Grab promo codes'))).toContain('No new promo codes.');
});

test('trouble is told in plain words, and nothing counts as seen', async () => {
  await it.press('My inbox'); // the mailbox is up to date
  await db.query('alter table one_inbox.offers rename to away');
  expect(text(await it.press('Grab promo codes'))).toBe('That didn’t work. Try again in a minute.');
  await db.query('alter table one_inbox.away rename to offers');
  await it.world.settled();
  expect(text(await it.press('Grab promo codes'))).toContain('2 new promo codes');
});

test('using the bot counts as using the site', async () => {
  await db.query(`update one_inbox.users set seen_at = now() - interval '80 days'`);
  await it.press('Past promos');
  const [row] = await db.query<{ days: number }>(`select extract(day from now() - seen_at)::int as days from one_inbox.users where discord_id = $1`, [it.person.id]);
  expect(row!.days).toBe(0);
});
