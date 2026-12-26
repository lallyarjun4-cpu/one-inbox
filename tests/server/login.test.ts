// Logging in with Discord, with every way it can end.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { comeBack, intercept, readLog, visit, withSettings } from './auth-helpers.ts';
import { SITE, startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
}, 60_000);
afterEach(() => {
  world.discord.fail({ times: 0, status: 500 });
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(() => world.close());

/** How often a code was handed in at Discord. A trip that isn't good must not get that far. */
const swaps = () => world.discord.requests.filter(({ path }) => path.endsWith('/oauth2/token')).length;
const people = async () => (await db.query<{ count: number }>('select count(*)::int as count from one_inbox.users'))[0]!.count;

test('the way to Discord', async () => {
  const response = await world.browser().send('GET', '/api/auth/discord');
  expect(response.status).toBe(303);
  expect(response.headers.get('cache-control')).toContain('no-store');
  const page = new URL(response.headers.get('location')!);
  expect(page.origin + page.pathname).toBe(`${world.discord.origin}/oauth2/authorize`);
  expect(Object.fromEntries(page.searchParams)).toEqual({
    client_id: world.discord.appId,
    response_type: 'code',
    redirect_uri: `${SITE}/api/auth/discord/callback`,
    scope: 'identify',
    prompt: 'none',
    state: expect.stringMatching(/^[\w-]{43}$/),
    code_challenge: expect.stringMatching(/^[\w-]{43}$/),
    code_challenge_method: 'S256',
  });
  const [cookie, ...others] = response.headers.getSetCookie();
  expect(others).toEqual([]);
  expect(cookie).toMatch(/^one-inbox-discord-[\w-]{12}=v1\.[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/);
  expect(cookie).not.toContain(page.searchParams.get('state'));
});

test('the first time makes an empty inbox, and every time brings the name up to date', async () => {
  const browser = world.browser();
  const alex = world.discord.addPerson({ username: 'alex.first', name: 'Alex Morgan' });
  const page = await visit(browser, '/api/auth/discord');
  const back = new URL(await world.discord.approve(page.href, alex.id));
  const response = await browser.send('GET', back.pathname + back.search);
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe('/');
  const [gone, session, ...others] = response.headers.getSetCookie();
  expect(others).toEqual([]);
  expect(gone).toMatch(/^one-inbox-discord-[\w-]{12}=; Path=\/; Max-Age=0; HttpOnly; SameSite=Lax$/);
  expect(session).toMatch(/^one-inbox=[\w-]{43}; Path=\/; Max-Age=5184000; HttpOnly; SameSite=Lax$/);

  const { status, body: me } = await browser.get<Me>('/api/me');
  expect(status).toBe(200);
  expect(me).toEqual({
    user: { id: expect.any(String), name: 'Alex Morgan' },
    canAdd: { outlook: true, own: false },
    accounts: [],
    settings: { showPictures: false },
    counts: { inboxUnread: 0, promosUnread: 0, codes: 0 },
    sharing: true,
  });

  alex.name = null;
  const again = world.browser();
  expect((await again.logIn(alex)).href).toBe(`${SITE}/`);
  expect((await again.get<Me>('/api/me')).body.user).toEqual({ id: me.user.id, name: 'alex.first' });
});

test('names with odd characters are kept as far as the database can', async () => {
  const browser = world.browser();
  await browser.logIn(world.discord.addPerson({ username: 'odd', name: 'A\u0000lex \uD83C' }));
  expect((await browser.get<Me>('/api/me')).body.user.name).toMatch(/^Alex/);
});

test('pressing Cancel', async () => {
  const browser = world.browser();
  const page = await visit(browser, '/api/auth/discord');
  const back = new URL(await world.discord.cancel(page.href));
  const end = await visit(browser, back.pathname + back.search);
  expect(end.search).toBe('?problem=cancelled');
  expect(browser.cookies.size).toBe(0);
});

test('only members of the server get in, and nothing is kept about the others', async () => {
  const before = await people();
  const browser = world.browser();
  const stranger = world.discord.addPerson({ username: 'stranger', member: false });
  expect((await browser.logIn(stranger)).search).toBe('?problem=not-member');
  expect(browser.cookies.size).toBe(0);
  expect(await people()).toBe(before);

  world.discord.setMember(stranger.id, true);
  expect((await browser.logIn(stranger)).search).toBe('');
});

test('before a server is chosen only the owner of the Discord app gets in', async () => {
  await db.query('update one_inbox.site set server_id = null');
  try {
    const member = world.discord.addPerson({ username: 'early' });
    expect((await world.browser().logIn(member)).search).toBe('?problem=not-member');
    expect((await world.browser().logIn(world.discord.owner)).search).toBe('');
  } finally {
    await db.query('update one_inbox.site set server_id = $1', [world.discord.serverId]);
  }
});

test('a trip only counts in the browser it started in, once, and for ten minutes', async () => {
  const alex = world.discord.addPerson({ username: 'alex.trips' });
  const start = async () => {
    const browser = world.browser();
    const back = new URL(await world.discord.approve((await visit(browser, '/api/auth/discord')).href, alex.id));
    return { browser, back: back.pathname + back.search, state: back.searchParams.get('state')!, code: back.searchParams.get('code')! };
  };
  const expired = '?problem=expired';
  const before = swaps();

  const elsewhere = await start();
  expect((await visit(world.browser(), elsewhere.back)).search).toBe(expired);

  const withoutState = await start();
  expect(await comeBack(withoutState.browser, 'discord', { code: withoutState.code })).toBe(`/${expired}`);
  const otherState = await start();
  expect(await comeBack(otherState.browser, 'discord', { code: otherState.code, state: `${otherState.state}x` })).toBe(`/${expired}`);

  const tampered = await start();
  const [name, value] = [...tampered.browser.cookies][0]!;
  tampered.browser.cookies.set(name, value.slice(0, -2) + (value.endsWith('AA') ? 'BB' : 'AA'));
  expect((await visit(tampered.browser, tampered.back)).search).toBe(expired);
  expect(tampered.browser.cookies.size).toBe(0);

  // The cookie of one trip under the name of another.
  const [mine, theirs] = [await start(), await start()];
  mine.browser.cookies.set([...mine.browser.cookies.keys()][0]!, [...theirs.browser.cookies.values()][0]!);
  expect((await visit(mine.browser, mine.back)).search).toBe(expired);

  // Somebody who takes long to log in at Discord. The code they come back with is a fresh one.
  for (const [seconds, end] of [[599, ''], [601, expired]] as const) {
    const browser = world.browser();
    const page = await visit(browser, '/api/auth/discord');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + seconds * 1000 });
    const back = new URL(await world.discord.approve(page.href, alex.id));
    expect((await visit(browser, back.pathname + back.search)).search).toBe(end);
    vi.useRealTimers();
  }
  expect(swaps()).toBe(before + 1);

  const twice = await start();
  expect((await visit(twice.browser, twice.back)).search).toBe('');
  expect((await visit(twice.browser, twice.back)).search).toBe(expired);
  expect(swaps()).toBe(before + 2);
});

test('a trip to Microsoft does not count as one to Discord', async () => {
  const browser = await world.member('alex.mixed');
  const page = await visit(browser, '/api/auth/microsoft');
  const state = page.searchParams.get('state')!;
  const [name, value] = [...browser.cookies].find(([name]) => name.includes('microsoft'))!;
  browser.cookies.set(name.replace('microsoft', 'discord'), value);
  const before = swaps();
  expect(await comeBack(browser, 'discord', { code: 'any', state })).toBe('/?problem=expired');
  expect(swaps()).toBe(before);
});

test('two tabs at once both work, and forgotten trips are tidied up', async () => {
  const alex = world.discord.addPerson({ username: 'alex.tabs' });
  const browser = world.browser();
  const backs: string[] = [];
  for (let tab = 0; tab < 2; tab++) backs.push(await world.discord.approve((await visit(browser, '/api/auth/discord')).href, alex.id));
  for (const back of backs.reverse()) {
    const { pathname, search } = new URL(back);
    expect((await visit(browser, pathname + search)).search).toBe('');
  }
  expect([...browser.cookies.keys()]).toEqual(['one-inbox']);

  const pages: URL[] = [];
  for (let tries = 0; tries < 8; tries++) pages.push(await visit(browser, '/api/auth/discord'));
  expect([...browser.cookies.keys()].filter((name) => name.startsWith('one-inbox-'))).toHaveLength(5);
  // The oldest ones went.
  const finish = async (page: URL) => {
    const { pathname, search } = new URL(await world.discord.approve(page.href, alex.id));
    return (await visit(browser, pathname + search)).search;
  };
  expect(await finish(pages[0]!)).toBe('?problem=expired');
  expect(await finish(pages[3]!)).toBe('');
  expect(await finish(pages[7]!)).toBe('');
});

test('a code that was used, or never existed, means starting again', async () => {
  const browser = world.browser();
  const state = (await visit(browser, '/api/auth/discord')).searchParams.get('state')!;
  expect(await comeBack(browser, 'discord', { code: 'never-existed', state })).toBe('/?problem=expired');
});

test('Discord in trouble, at every step', async () => {
  const log = readLog();
  const alex = world.discord.addPerson({ username: 'alex.trouble' });
  for (const path of [/^\/oauth2\/token$/, /^\/users\/@me$/, /^\/guilds\/\d+\/members\//]) {
    for (const status of [500, 429, 403]) {
      world.discord.fail({ times: 1, status, path });
      expect((await world.browser().logIn(alex)).search).toBe('?problem=discord');
    }
  }
  // Nothing listens on port 1.
  const browser = world.browser();
  const state = (await visit(browser, '/api/auth/discord')).searchParams.get('state')!;
  await withSettings({ DISCORD_BASE: 'http://127.0.0.1:1' }, async () => {
    expect(await comeBack(browser, 'discord', { code: 'any', state })).toBe('/?problem=discord');
  });
  expect(log()).toContain('discord');
});

test('answers that make no sense', async () => {
  readLog();
  const alex = world.discord.addPerson({ username: 'alex.nonsense' });
  const start = async () => {
    const browser = world.browser();
    const back = new URL(await world.discord.approve((await visit(browser, '/api/auth/discord')).href, alex.id));
    return { browser, answer: Object.fromEntries(back.searchParams) };
  };
  for (const change of [{ iss: 'https://evil.example' }, { error: 'server_error' }, { code: '' }] as Record<string, string>[]) {
    const { browser, answer } = await start();
    expect(await comeBack(browser, 'discord', { ...answer, ...change })).toBe('/?problem=discord');
  }
  // It is allowed to be missing.
  const { browser, answer } = await start();
  delete answer.iss;
  expect(await comeBack(browser, 'discord', answer)).toBe('/');

  for (const token of [{}, { access_token: 5 }, null]) {
    intercept('/oauth2/token', () => Response.json(token));
    expect((await world.browser().logIn(alex)).search).toBe('?problem=discord');
    vi.restoreAllMocks();
    readLog();
  }
  for (const user of [{}, { id: 5 }, { id: "1' or 1=1" }, null]) {
    intercept('/users/@me', () => Response.json(user));
    expect((await world.browser().logIn(alex)).search).toBe('?problem=discord');
    vi.restoreAllMocks();
    readLog();
  }
});

test('a setting that is missing or wrong is not the fault of whoever logs in', async () => {
  const log = readLog();
  const alex = world.discord.addPerson({ username: 'alex.settings' });
  for (const name of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_SECRET', 'APP_SECRET']) {
    await withSettings({ [name]: '' }, async () => {
      const response = await world.browser().send('GET', '/api/auth/discord');
      expect(response.headers.get('location')).toBe('/?problem=setup');
      expect(response.headers.getSetCookie()).toEqual([]);
    });
  }
  await withSettings({ DISCORD_CLIENT_SECRET: 'not-the-right-one' }, async () => {
    expect((await world.browser().logIn(alex)).search).toBe('?problem=setup');
  });
  expect(log()).toContain('DISCORD_CLIENT_SECRET');
  expect(log()).not.toContain('not-the-right-one');

  await withSettings({ DISCORD_BOT_TOKEN: 'a-token-discord-refuses' }, async () => {
    expect((await visit(world.browser(), '/api/auth/discord')).search).toBe('?problem=setup');
  });
  expect(log()).toContain('DISCORD_BOT_TOKEN');
  expect(log()).not.toContain('a-token-discord-refuses');
});

test('somebody else logging in on the same computer takes over', async () => {
  const browser = await world.member('alex.shared');
  const before = browser.cookies.get('one-inbox')!;
  await browser.logIn(world.discord.addPerson({ username: 'billie.shared' }));
  expect((await browser.get<Me>('/api/me')).body.user.name).toBe('billie.shared');
  const old = world.browser();
  old.cookies.set('one-inbox', before);
  expect((await old.get('/api/me')).status).toBe(401);
});

test('no code, token or word of Discord ends up in the address, the log or the database', async () => {
  const log = readLog();
  const seen: string[] = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const response = await real(input, init);
    if (String(input).includes('/oauth2/token')) {
      const { access_token, refresh_token } = (await response.clone().json()) as Record<string, string>;
      seen.push(access_token!, refresh_token!, new URLSearchParams(String(init?.body)).get('code')!);
    }
    return response;
  });
  const alex = world.discord.addPerson({ username: 'alex.private' });
  world.discord.fail({ times: 1, status: 500, path: /^\/users\/@me$/ });
  const failed = await world.browser().logIn(alex);
  const worked = await world.browser().logIn(alex);
  expect(seen).toHaveLength(6);
  const database = JSON.stringify([await db.query('select * from one_inbox.users'), await db.query('select * from one_inbox.sessions')]);
  for (const secret of seen) expect(log() + failed.href + worked.href + database).not.toContain(secret);
  expect(log()).not.toContain('Failed on purpose');
});
