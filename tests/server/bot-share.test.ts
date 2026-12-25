import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Offer } from '../../lib/types.ts';
import { read } from '../fake-discord/read.ts';
import { db } from '../../lib/server/db.ts';
import { day, startBotWorld, words, type BotWorld } from './bot-world.ts';

let it: BotWorld;
beforeEach(async () => {
  it = await startBotWorld();
});
afterEach(() => it.world.close());

// "Share on Discord" on the site.

async function codeOf(browser = it.sam, code = 'NORTH-20'): Promise<Offer> {
  await browser.post('/api/sync');
  const { body } = await browser.get<{ items: Offer[] }>(`/api/offers?show=active&today=${new Date().toISOString().slice(0, 10)}`);
  return body.items.find((offer) => offer.code === code)!;
}
const share = (offer: Offer, browser = it.sam) => browser.post<Offer & { error?: { message: string } }>(`/api/offers/${offer.id}/share`);
const posts = () => it.world.discord.channel.filter((shown) => !shown.onlyFor).slice(1); // without the panel

test('sharing posts the code, what it is for, its last day and who shared it, once', async () => {
  const offer = await codeOf();
  const shared = await share(offer);
  expect(shared.body).toMatchObject({ code: 'NORTH-20', shared: true });
  expect(posts()).toHaveLength(1);
  const { text: seen, links, pings } = read(posts()[0]!.message.content);
  expect(seen).toMatch(/^Northway Outdoor: 20% off everything/i);
  expect(seen).toContain(`NORTH-20\nLast day: ${words(day(4))}\nShared by @${it.person.id}`);
  expect(pings).toEqual([`@${it.person.id}`]);
  expect(posts()[0]!.message.allowed_mentions).toEqual({ parse: [] }); // a name, not a ping
  expect(links).toEqual([]);
  expect(posts()[0]!.message.content).not.toContain('4711'); // the link in the email was Sam's own

  expect((await share(offer)).body.shared).toBe(true);
  expect(posts()).toHaveLength(1);
});

test('the same code from somebody else, or twice at once, is one post', async () => {
  const robin = await it.world.member('robin');
  await robin.addMailbox('robin@outlook.example');
  const [mine, theirs] = [await codeOf(it.sam, 'BREW15'), await codeOf(robin, 'BREW15')];
  const answers = await Promise.all([share(mine), share(theirs, robin), share(mine)]);
  expect(answers.map(({ body }) => body.shared)).toEqual([true, true, true]);
  expect(posts()).toHaveLength(1);
  // After a month it may be shared again.
  await db.query(`update one_inbox.shares set shared_at = now() - interval '31 days'`);
  await share(mine);
  expect(posts()).toHaveLength(2);
});

test('only your own codes, only ones that work, and not more than ten a day', async () => {
  const offer = await codeOf();
  const robin = await it.world.member('robin');
  expect((await share(offer, robin)).status).toBe(404);
  expect((await share(offer, it.world.browser())).status).toBe(401);
  await db.query(`insert into one_inbox.shares (store_key, code_key, user_id) select 's' || n, 'c', u.id from generate_series(1, 10) n, one_inbox.users u where discord_id = $1`, [it.person.id]);
  expect((await share(offer)).body.error!.message).toMatch(/10 codes a day/);
  await db.query('delete from one_inbox.shares');
  await db.query('update one_inbox.offers set expires_on = current_date - 3');
  expect((await share(offer)).body.error!.message).toMatch(/run out/);
  expect(posts()).toHaveLength(0);
});

test('when Discord does not take it, it is not marked as shared', async () => {
  const offer = await codeOf();
  it.world.discord.canPost = false;
  expect((await share(offer)).body.error!.message).toMatch(/type \/setup again/);
  it.world.discord.canPost = true;
  it.world.discord.fail({ times: 1, status: 500, path: /messages$/ });
  expect((await share(offer)).body.error!.message).toMatch(/Try again in a minute/);
  expect((await codeOf()).shared).toBe(false);
  await share(offer);
  expect(posts()).toHaveLength(1);
  await db.query('update one_inbox.site set channel_id = null');
  expect((await share(await codeOf(it.sam, 'BREW15'))).body.error!.message).toMatch(/no Discord channel/);
});
