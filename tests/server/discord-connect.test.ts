import { afterEach, beforeEach, expect, test } from 'vitest';
import { startWorld, type World } from './world.ts';

// "Connect to Discord" from the setup page: register the /setup command and hand Discord the address it
// should send button presses to. Discord only saves that address once it has pinged it (a good signature
// and a bad one) and seen the right answers, so this exercises the whole handshake.
//
// It lives in its own file on purpose. Discord's real validation ping is a separate request to the live
// site; the stand-in has to make it in-process, which re-enters our handler while the PATCH is still
// waiting. That reentrancy only trips over the single-threaded test database when another test in the
// same file has already warmed the module caches, so running it cold here keeps it honest and steady.

let world: World;

beforeEach(async () => {
  world = await startWorld();
});
afterEach(async () => {
  await world.close();
});

test('connecting registers the command and the address with Discord', async () => {
  const response = await world.browser().send('POST', '/api/discord/connect', { headers: { origin: 'http://localhost:3000' }, body: '{}' });
  expect(response.status).toBe(200);
  expect(world.discord.commands.map((command) => command.name)).toContain('setup');
  expect(world.discord.endpoint).toMatch(/\/api\/discord$/);
});
