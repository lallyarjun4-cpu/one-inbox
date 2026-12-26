// The setup steps on the front page: what they say, and that they never say too much.

import { createServer, type Socket } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import type { SetupStatus } from '../../lib/types.ts';
import { hash, randomToken } from '../../lib/server/crypto.ts';
import { closeDatabase, db } from '../../lib/server/db.ts';
import { currentUser, setupStatus } from '../../lib/server/pages.ts';
import { intercept, withSettings } from './auth-helpers.ts';
import { startWorld, type World } from './world.ts';

// Stands in for Next, which knows the headers of the page being made.
const asked = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(asked.headers) }));

afterEach(() => {
  asked.headers = { host: 'localhost:3000' };
  vi.restoreAllMocks();
});
asked.headers = { host: 'localhost:3000' };

const problem = (status: SetupStatus, key: string) => status.items.find((item) => item.key === key)!.problem;
const names = ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'DATABASE_URL', 'DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_SECRET', 'APP_SECRET', 'MAIL_DOMAIN', 'MAIL_SECRET'];

describe('with a database', () => {
  let world: World;
  beforeAll(async () => {
    world = await startWorld([], { MAIL_DOMAIN: 'inbox.example', MAIL_SECRET: 'only-for-tests-mail-0123456789-0123456789' });
  }, 60_000);
  afterEach(async () => {
    world.discord.fail({ times: 0, status: 500 });
    await db.query('delete from one_inbox.site');
    await db.query(
      `insert into one_inbox.site (token_hash, app_id, public_key, owner_ids, server_id, server_name, channel_id) values ($1, $2, $3, $4, $5, $6, $7)`,
      [hash(world.discord.botToken), world.discord.appId, world.discord.publicKey, [world.discord.owner.id], world.discord.serverId, world.discord.serverName, world.discord.channelId],
    );
  });
  afterAll(() => world.close());

  const invite = () => `https://discord.com/oauth2/authorize?client_id=${world.discord.appId}&scope=bot+applications.commands&permissions=3072&integration_type=0`;

  test('when all is well it costs one question to the database and none to Discord', async () => {
    const [query, before] = [vi.spyOn(db, 'query'), world.discord.requests.length];
    const status = await setupStatus();
    expect(query).toHaveBeenCalledTimes(1);
    expect(world.discord.requests).toHaveLength(before);
    expect(status).toEqual({
      ready: true,
      items: names.map((key) => ({ key, ok: true, problem: null })),
      microsoftRedirect: 'http://localhost:3000/api/auth/microsoft/callback',
      discordRedirect: 'http://localhost:3000/api/auth/discord/callback',
      inviteUrl: invite(),
      server: 'The Voucher Drawer',
    });
  });

  test('the first time everything is filled in, only the server is missing', async () => {
    await db.query('delete from one_inbox.site');
    const status = await setupStatus();
    expect(status).toMatchObject({ ready: false, inviteUrl: invite(), server: null });
    expect(status.items.every(({ ok }) => ok)).toBe(true);

    // The app's details are only asked for once.
    const before = world.discord.requests.length;
    await setupStatus();
    expect(world.discord.requests.slice(before).map(({ path }) => path)).toEqual(['/api/oauth2/token']);

    await db.query(`update one_inbox.site set server_id = $1`, [world.discord.serverId]);
    expect(await setupStatus()).toMatchObject({ ready: true, server: 'Your server' });
  });

  test('every setting that is missing has a sentence of its own', async () => {
    for (const key of names.filter((name) => name !== 'DATABASE_URL')) {
      await withSettings({ [key]: '' }, async () => {
        const status = await setupStatus();
        expect(status.ready).toBe(/^(MICROSOFT|MAIL)_/.test(key)); // one way to get mail in is enough
        expect(status.items.filter(({ ok }) => !ok)).toEqual([{ key, ok: false, problem: expect.stringMatching(/^[A-Z].{20,220}\.$/) }]);
      });
    }
    await withSettings(Object.fromEntries(names.map((name) => [name, ''])), async () => {
      const status = await withSettings({ NODE_ENV: 'production' }, setupStatus);
      expect(status.items.map(({ key }) => key)).toEqual(names);
      expect(status.items.map(({ ok }) => ok)).toEqual(names.map(() => false));
      expect(new Set(status.items.map(({ problem }) => problem)).size).toBe(names.length);
      expect(status).toMatchObject({ ready: false, inviteUrl: null, server: null });
    });
  });

  test('the wrong thing pasted from Microsoft is recognised', async () => {
    const say = (settings: Record<string, string>) => withSettings(settings, async () => problem(await setupStatus(), Object.keys(settings)[0]!));
    expect(await say({ MICROSOFT_CLIENT_ID: 'One Inbox' })).toContain('Application (client) ID');
    expect(await say({ MICROSOFT_CLIENT_ID: world.microsoft.clientSecret })).toContain('Application (client) ID');
    expect(await say({ MICROSOFT_CLIENT_SECRET: crypto.randomUUID() })).toContain('Secret ID');
    expect(await say({ MICROSOFT_CLIENT_SECRET: 'Pr~******************' })).toContain('only shows the whole Value once');
    expect(await say({ MICROSOFT_CLIENT_ID: ` ${world.microsoft.clientId.toUpperCase()} ` })).toBeNull();
    expect(await say({ APP_SECRET: 'x'.repeat(31) })).toContain('too short');
    expect(await say({ APP_SECRET: 'x'.repeat(32) })).toBeNull();
  });

  test('a bot token Discord refuses', async () => {
    await withSettings({ DISCORD_BOT_TOKEN: 'a-token-discord-refuses' }, async () => {
      const status = await setupStatus();
      expect(problem(status, 'DISCORD_BOT_TOKEN')).toContain('does not accept this token');
      expect(status).toMatchObject({ ready: false, inviteUrl: null, server: null });
      expect(JSON.stringify(status)).not.toContain('a-token-discord-refuses');
    });
    // Nothing was forgotten because of it.
    expect((await setupStatus()).ready).toBe(true);
  });

  test('a new token for the same app changes nothing else', async () => {
    await db.query(`update one_inbox.site set token_hash = 'of-the-old-one'`);
    expect(await setupStatus()).toMatchObject({ ready: true, server: 'The Voucher Drawer' });
  });

  test('Discord not answering is not the same as a wrong token', async () => {
    await db.query('delete from one_inbox.site');
    world.discord.fail({ times: 1, status: 503 });
    expect(problem(await setupStatus(), 'DISCORD_BOT_TOKEN')).toContain('not answering');
    await withSettings({ DISCORD_BASE: 'http://127.0.0.1:1' }, async () => {
      expect(problem(await setupStatus(), 'DISCORD_BOT_TOKEN')).toContain('not answering');
    });
  });

  test('the client secret for Discord is tried out before the site is ready', async () => {
    await db.query('update one_inbox.site set server_id = null');
    await withSettings({ DISCORD_CLIENT_SECRET: 'not-the-right-one' }, async () => {
      const status = await setupStatus();
      expect(problem(status, 'DISCORD_CLIENT_SECRET')).toContain('does not accept this client secret');
      expect(status.inviteUrl).toBeNull();
      expect(JSON.stringify(status)).not.toContain('not-the-right-one');
    });
    // No clear answer is not held against it.
    world.discord.fail({ times: 1, status: 500, path: /token/ });
    expect(problem(await setupStatus(), 'DISCORD_CLIENT_SECRET')).toBeNull();
    world.discord.fail({ times: 1, status: 429, path: /token/ });
    expect(problem(await setupStatus(), 'DISCORD_CLIENT_SECRET')).toBeNull();
  });

  test('whatever Discord answers, no piece of a secret is shown', async () => {
    const secrets = Object.fromEntries(['MICROSOFT_CLIENT_SECRET', 'DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_SECRET', 'APP_SECRET'].map((name) => [name, randomToken()]));
    const all = Object.values(secrets).join(' ');
    const answers: (() => Response | Promise<Response>)[] = [
      () => Response.json({ message: all, code: 0 }, { status: 401 }),
      () => Response.json({ message: all, code: 0, errors: { token: all } }, { status: 400 }),
      () => Response.json({ error: 'invalid_client', error_description: all }, { status: 401 }),
      () => Response.json({ id: all, verify_key: all, owner: { id: all } }),
      () => Response.json({ id: secrets.DISCORD_BOT_TOKEN, verify_key: 'x', owner: null, team: null }),
      () => Response.json(null),
      () => Response.json([all]),
      () => new Response(`<html>${all}</html>`, { status: 502 }),
      () => Promise.reject(new TypeError(`fetch failed: ${all}`)),
    ];
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const answer of answers) {
      await db.query('delete from one_inbox.site');
      const spy = intercept(world.discord.origin, answer);
      const text = await withSettings(secrets, async () => JSON.stringify([await setupStatus(), log.mock.calls]));
      spy.mockRestore();
      for (const secret of Object.values(secrets)) {
        for (let start = 0; start + 5 <= secret.length; start++) expect(text).not.toContain(secret.slice(start, start + 5));
      }
    }
  });

  test('the addresses to register are for the address the visitor is on', async () => {
    asked.headers = { host: '10.0.0.7:3000', 'x-forwarded-host': 'inbox.example', 'x-forwarded-proto': 'https' };
    expect(await setupStatus()).toMatchObject({
      microsoftRedirect: 'https://inbox.example/api/auth/microsoft/callback',
      discordRedirect: 'https://inbox.example/api/auth/discord/callback',
    });
    await withSettings({ APP_URL: 'https://mail.example/' }, async () => {
      expect((await setupStatus()).discordRedirect).toBe('https://mail.example/api/auth/discord/callback');
    });
  });

  test('pages know who is logged in', async () => {
    expect(await currentUser()).toBeNull();
    const alex = await world.member('alex');
    asked.headers = { host: 'localhost:3000', cookie: `one-inbox=${alex.cookies.get('one-inbox')}` };
    expect(await currentUser()).toEqual({ id: (await alex.get('/api/me')).body.user.id });
    await alex.post('/api/auth/signout');
    expect(await currentUser()).toBeNull();
  });
});

describe('the database', () => {
  const PASSWORD = 'hush-Hush7';
  // Everything else is missing here, so nothing goes to Discord.
  const say = async (DATABASE_URL: string) =>
    withSettings({ DATABASE_URL, NODE_ENV: 'production', ...Object.fromEntries(names.filter((name) => name !== 'DATABASE_URL').map((name) => [name, ''])) }, async () => {
      const status = await setupStatus();
      expect(status.ready).toBe(false);
      const text = JSON.stringify(status);
      for (const part of [PASSWORD, 'some-user', 'some-host', '127.0.0.1', 'some-name']) expect(text).not.toContain(part);
      return problem(status, 'DATABASE_URL');
    });
  afterEach(() => closeDatabase());

  test('addresses that cannot be right', async () => {
    expect(await say('')).toContain('postgresql://');
    expect(await say('https://some-host.example')).toContain('starts with postgresql://');
    expect(await say(PASSWORD)).toContain('starts with postgresql://');
    expect(await say('postgresql://some-user:[YOUR-PASSWORD]@some-host.example:6543/postgres')).toContain('[YOUR-PASSWORD]');
    expect(await say('postgresql://some-user:[YOUR-DATABASE-PASSWORD]@some-host.example:6543/postgres')).toContain('[YOUR-PASSWORD]');
    for (const symbol of ['#', '/', '?', '%2']) {
      const answer = await say(`postgresql://some-user:${PASSWORD}${symbol}x@127.0.0.1:1/postgres`);
      if (symbol === '%2') expect(answer).toMatch(/cannot be read|not answering/);
      else expect(answer).toContain('Symbols in the password');
    }
    // Here the part before the # looks like a port.
    expect(await say('postgresql://some-user:12#3@some-host.example:6543/postgres')).toContain('Symbols in the password');
  });

  test('nothing there, or nobody answering', async () => {
    expect(await say(`postgresql://some-user:${PASSWORD}@127.0.0.1:1/some-name`)).toContain('not answering');
    expect(await say(`postgresql://some-user:${PASSWORD}@some-host.invalid:5432/some-name`)).toMatch(/no database at this address|not answering/);
  });

  /** A Postgres that only ever says one thing. */
  async function answering(fields: Record<string, string> | null): Promise<{ url: string; stop: () => void }> {
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      sockets.push(socket);
      socket.on('error', () => undefined);
      socket.once('data', () => {
        if (!fields) return; // never says anything
        const body = Buffer.concat([...Object.entries(fields).map(([type, value]) => Buffer.from(`${type}${value}\0`)), Buffer.from('\0')]);
        const length = Buffer.alloc(4);
        length.writeInt32BE(body.length + 4);
        socket.end(Buffer.concat([Buffer.from('E'), length, body]));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    return {
      url: `postgresql://some-user:${PASSWORD}@127.0.0.1:${port}/some-name`,
      stop() {
        server.close();
        for (const socket of sockets) socket.destroy();
      },
    };
  }

  test('what the database itself says, in plain words', async () => {
    const answers: [string, string, RegExp][] = [
      ['28P01', 'password authentication failed for user "some-user"', /does not accept this password/],
      ['28000', 'role "some-user" does not exist', /does not accept this user name/],
      ['3D000', 'database "some-name" does not exist', /nothing under the name/],
      ['XX000', 'Tenant or user not found', /does not know this project/],
      ['53300', 'sorry, too many clients already', /too many visitors/],
      ['57P03', 'the database system is starting up', /Something is wrong with the database \(its own code for it is 57P03\)/],
      ["some-user's", 'who knows, some-name', /^Something is wrong with the database\.$/],
      ['HUSH7', `postgresql://some-user:${PASSWORD}@127.0.0.1/some-name is no good`, /^Something is wrong with the database\.$/],
    ];
    for (const [C, M, words] of answers) {
      const { url, stop } = await answering({ S: 'FATAL', C, M });
      expect(await say(url)).toMatch(words);
      stop();
    }
  });

  test('silence is not waited for longer than five seconds', async () => {
    const { url, stop } = await answering(null);
    const start = Date.now();
    expect(await say(url)).toContain('not answering');
    expect(Date.now() - start).toBeLessThan(9_000);
    stop();
  });
});
