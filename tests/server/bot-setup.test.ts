import { afterEach, beforeEach, expect, test } from 'vitest';
import { db } from '../../lib/server/db.ts';
import { buttons, startBotWorld, text, type BotWorld } from './bot-world.ts';
import { SITE } from './world.ts';

let it: BotWorld;
beforeEach(async () => {
  it = await startBotWorld({ APP_URL: SITE });
});
afterEach(() => it.world.close());

test('/setup puts the buttons in the channel, for the owner only', async () => {
  await db.query('update one_inbox.site set server_id = null, server_name = null, channel_id = null');
  const before = it.everybodySees();
  const no = await it.world.ask(it.world.discord.command(it.person, 'setup'));
  expect(no.onlyFor).toBe(it.person);
  expect(text(no)).toMatch(/Only the owner/);
  expect(it.everybodySees()).toBe(before);

  it.world.discord.canPost = false;
  const stuck = await it.world.ask(it.world.discord.command(it.world.discord.owner, 'setup'));
  expect(text(stuck)).toMatch(/not allowed to write/);
  expect((await db.query('select server_id from one_inbox.site'))[0]).toEqual({ server_id: null });

  it.world.discord.canPost = true;
  const done = await it.world.ask(it.world.discord.command(it.world.discord.owner, 'setup'));
  expect(done.onlyFor).toBe(it.world.discord.owner);
  expect(text(done)).toMatch(/^Done/);
  expect(buttons(it.world.discord.channel.at(-2)!)).toEqual(['Grab promo codes', 'Past promos', 'My inbox', 'Add email', 'Website']);
  const { serverId, serverName, channelId } = it.world.discord;
  expect((await db.query('select server_id, server_name, channel_id from one_inbox.site'))[0]).toEqual({ server_id: serverId, server_name: serverName, channel_id: channelId });
});

test('buttons in another server do nothing', async () => {
  const shown = await it.world.ask(it.world.discord.press(it.person, it.panel, 'Grab promo codes', { serverId: '1290000000000000001' }));
  expect(shown.onlyFor).toBe(it.person);
  expect(text(shown)).toMatch(/isn’t set up for this server/);
});

test('only Discord gets an answer', async () => {
  const knock = (interaction: { headers: Record<string, string>; body: string }) =>
    it.world.browser().send('POST', '/api/discord', { headers: { origin: '', ...interaction.headers }, body: interaction.body });
  const { signed } = it.world.discord;
  expect((await knock(signed({ type: 1 }, { wrong: true }))).status).toBe(401);
  expect((await knock({ ...signed({ type: 1 }), headers: {} })).status).toBe(401);
  expect((await knock(signed({ type: 1 }, { at: Date.now() - 10 * 60_000 }))).status).toBe(401); // recorded, and sent again
  expect((await knock({ ...signed({ type: 1 }), body: '{"type":3}' })).status).toBe(401);
  const pong = await knock(signed({ type: 1 }));
  expect([pong.status, await pong.json()]).toEqual([200, { type: 1 }]);
  // Somebody without Discord's signature can't press anything for Sam either.
  const press = it.world.discord.press(it.person, it.panel, 'My inbox');
  expect((await knock({ headers: signed({}).headers, body: press.body })).status).toBe(401);
});

// "Connect to Discord" on the setup page.

const connect = (browser = it.world.browser()) => browser.post<{ error?: { message: string } }>('/api/discord/connect');

test('connecting tells Discord about /setup and where the site is', async () => {
  await db.query('delete from one_inbox.site');
  expect((await connect()).status).toBe(200);
  expect(it.world.discord.commands.map((command) => command.name)).toEqual(['setup', 'email']);
  expect(it.world.discord.endpoint).toBe(`${SITE}/api/discord`); // Discord tried it first
  expect((await db.query('select endpoint from one_inbox.site'))[0]).toEqual({ endpoint: `${SITE}/api/discord` });
});

test('once the site is in use, only the owner can connect it again', async () => {
  expect((await connect()).status).toBe(401);
  expect((await connect(it.sam)).status).toBe(403);
  expect(it.world.discord.endpoint).toBeNull();
  const owner = it.world.browser();
  await owner.logIn(it.world.discord.owner);
  expect((await connect(owner)).status).toBe(200);
});

test('connecting says what is wrong', async () => {
  await db.query('delete from one_inbox.site');
  it.world.discord.fail({ times: 1, status: 401 });
  expect((await connect()).body.error!.message).toMatch(/Reset Token/);
  expect((await connect()).status).toBe(200);
  it.world.discord.fail({ times: 1, status: 400, path: /@me$/ }); // it tried the address, and that didn't work
  expect((await connect()).body.error!.message).toMatch(/could not reach this site/);
  delete process.env.APP_URL;
  // Without a fixed address, the one in the request must not be used: anybody can write anything there.
  const asked = it.world.discord.requests.length;
  expect((await connect()).body.error!.message).toMatch(/APP_URL/);
  expect(it.world.discord.requests).toHaveLength(asked);
});
