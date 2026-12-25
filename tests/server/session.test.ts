// Staying logged in, and logging out.

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { hash } from '../../lib/server/crypto.ts';
import { db } from '../../lib/server/db.ts';
import { leaveForDiscord } from '../../lib/server/login.ts';
import { currentPerson, endSession, requireOwner, startSession } from '../../lib/server/session.ts';
import { visit, withSettings } from './auth-helpers.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
}, 60_000);
afterEach(() => {
  world.discord.fail({ times: 0, status: 500 });
  vi.restoreAllMocks();
});
afterAll(() => world.close());

interface Row {
  user_id: string;
  used_days: number;
  days_left: number;
  seen_days: number;
}

/** What the database knows about this browser's session. */
async function row(browser: Browser): Promise<Row | undefined> {
  const days = (what: string) => `(extract(epoch from ${what}) / 86400)::float8`;
  const [found] = await db.query<Row>(
    `select s.user_id, ${days('now() - s.used_at')} as used_days, ${days('s.expires_at - now()')} as days_left, ${days('now() - u.seen_at')} as seen_days
     from one_inbox.sessions s join one_inbox.users u on u.id = s.user_id where s.token_hash = $1`,
    [hash(browser.cookies.get('one-inbox') ?? '')],
  );
  return found;
}

/** As if they were last here this long ago. */
async function away(browser: Browser, time: string): Promise<void> {
  const { user_id } = (await row(browser))!;
  await db.query('update one_inbox.sessions set used_at = used_at - $2::interval, expires_at = expires_at - $2::interval where user_id = $1', [user_id, time]);
  await db.query('update one_inbox.users set seen_at = seen_at - $2::interval where id = $1', [user_id, time]);
}

const questions = () => world.discord.requests.filter(({ path }) => path.includes('/members/')).length;

test('on https the cookies can only come from this exact address', async () => {
  const { user_id } = (await row(await world.member('alex.https')))!;
  const request = (cookie = '') => new Request('http://10.0.0.7:3000/', { headers: { host: 'inbox.example', 'x-forwarded-proto': 'https', 'x-forwarded-host': 'inbox.example', cookie } });
  const cookie = await startSession(request(), user_id);
  expect(cookie).toMatch(/^__Host-one-inbox=[\w-]{43}; Path=\/; Max-Age=5184000; HttpOnly; SameSite=Lax; Secure$/);
  const [pair] = cookie.split(';') as [string];
  expect(await currentPerson(request(`other=1; ${pair}; more=2`))).toBe(user_id);
  // A page on another address of the same domain can set a cookie, but not one that starts with __Host-.
  expect(await currentPerson(request(pair.replace('__Host-', '')))).toBeNull();

  const trip = (await leaveForDiscord(request())).headers.getSetCookie();
  expect(trip).toEqual([expect.stringMatching(/^__Host-one-inbox-discord-[\w-]{12}=v1\.[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/)]);

  expect(await endSession(request(pair))).toBe('__Host-one-inbox=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure');
  expect(await currentPerson(request(pair))).toBeNull();
});

test('the database does not know the token itself', async () => {
  const alex = await world.member('alex.hashed');
  const everything = JSON.stringify(await db.query('select * from one_inbox.sessions'));
  expect(everything).toContain(hash(alex.cookies.get('one-inbox')!));
  expect(everything).not.toContain(alex.cookies.get('one-inbox'));
});

test('without a good session every door is closed', async () => {
  const id = crypto.randomUUID();
  const doors: [string, string][] = [
    ['GET', '/api/me'],
    ['DELETE', '/api/me'],
    ['PATCH', '/api/settings'],
    ['PATCH', `/api/accounts/${id}`],
    ['DELETE', `/api/accounts/${id}`],
  ];
  for (const cookie of ['', 'one-inbox=', 'one-inbox=nonsense', `one-inbox=${'A'.repeat(43)}`, "one-inbox=' or 1=1 --"]) {
    for (const [method, path] of doors) {
      const response = await world.browser().send(method, path, { headers: { cookie }, body: method === 'GET' ? undefined : '{}' });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'signed-out' } });
    }
  }
});

test('a session ends after 60 days, and is cleared away', async () => {
  const alex = await world.member('alex.old');
  await away(alex, '60 days 1 minute');
  expect((await alex.get('/api/me')).status).toBe(401);
  expect(await row(alex)).toBeDefined();
  await world.member('somebody.else');
  expect(await row(alex)).toBeUndefined();
});

test('using it once a day keeps it going, and Discord is asked only then', async () => {
  const alex = await world.member('alex.daily');
  let asked = questions();
  await away(alex, '20 hours');
  await alex.get('/api/me');
  expect(questions()).toBe(asked);
  expect((await row(alex))!.days_left).toBeLessThan(59.5);

  await away(alex, '10 days');
  // Any request will do, not only /api/me.
  expect((await alex.patch('/api/settings', { showPictures: true })).status).toBe(200);
  expect(questions()).toBe(asked + 1);
  const after = (await row(alex))!;
  expect(after.days_left).toBeGreaterThan(59.9);
  expect(after.used_days).toBeLessThan(0.1);
  expect(after.seen_days).toBeLessThan(0.1);

  await alex.get('/api/me');
  expect(questions()).toBe(asked + 1);
});

test('several requests at once ask Discord once', async () => {
  const alex = await world.member('alex.busy');
  await away(alex, '2 days');
  const asked = questions();
  const answers = await Promise.all(Array.from({ length: 6 }, () => alex.get('/api/me')));
  expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 200]);
  expect(questions()).toBe(asked + 1);
});

test('whoever left the server is logged out everywhere, but nothing of theirs is deleted', async () => {
  const laptop = await world.member('alex.left');
  const other = await world.member('billie.stays');
  const { user_id } = (await row(laptop))!;
  await away(laptop, '2 days');
  await away(other, '2 days');
  // Used today, so nobody would ask Discord about this one yet.
  const phone = world.browser();
  await phone.logIn(laptop.person!);
  world.discord.setMember(laptop.person!.id, false);

  const { status, body } = await laptop.get('/api/me');
  expect(status).toBe(401);
  expect(body.error).toEqual({ code: 'signed-out', message: expect.stringContaining('Discord server') });
  expect((await phone.get('/api/me')).status).toBe(401);
  expect((await other.get('/api/me')).status).toBe(200);
  expect(await db.query('select 1 from one_inbox.users where id = $1', [user_id])).toHaveLength(1);

  world.discord.setMember(laptop.person!.id, true);
  await laptop.logIn(laptop.person!);
  expect((await row(laptop))!.user_id).toBe(user_id);
});

test('when Discord does not say, everybody stays, and it is asked again a little later', async () => {
  const alex = await world.member('alex.patient');
  for (const status of [500, 429, 401]) {
    await away(alex, '2 days');
    const before = (await row(alex))!;
    world.discord.fail({ times: 1, status, path: /\/members\// });
    const asked = questions();
    expect((await alex.get('/api/me')).status).toBe(200);
    expect(questions()).toBe(asked + 1);
    expect((await row(alex))!.days_left).toBeCloseTo(before.days_left, 2);
    // Not at every click.
    expect((await alex.get('/api/me')).status).toBe(200);
    expect(questions()).toBe(asked + 1);
    await away(alex, '11 minutes');
    expect((await alex.get('/api/me')).status).toBe(200);
    expect(questions()).toBe(asked + 2);
    expect((await row(alex))!.days_left).toBeGreaterThan(59.9);
  }
});

test('a Discord that never answers costs three seconds and not more', async () => {
  const alex = await world.member('alex.waiting');
  await away(alex, '2 days');
  const silent = createServer(() => undefined);
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
  try {
    const start = Date.now();
    const { status } = await withSettings({ DISCORD_BASE: `http://127.0.0.1:${(silent.address() as AddressInfo).port}` }, () => alex.get('/api/me'));
    expect(status).toBe(200);
    expect(Date.now() - start).toBeGreaterThan(2_900);
    expect(Date.now() - start).toBeLessThan(7_000);
  } finally {
    silent.closeAllConnections();
    silent.close();
  }
});

test('the screen opening keeps the cookie fresh', async () => {
  const alex = await world.member('alex.fresh');
  const token = alex.cookies.get('one-inbox');
  const { headers } = await alex.get('/api/me');
  expect(headers.getSetCookie()).toEqual([`one-inbox=${token}; Path=/; Max-Age=5184000; HttpOnly; SameSite=Lax`]);
  expect(headers.get('cache-control')).toContain('no-store');
});

test('logging out, here or everywhere', async () => {
  const laptop = await world.member('alex.leaving');
  const [phone, tablet] = [world.browser(), world.browser()];
  await phone.logIn(laptop.person!);
  await tablet.logIn(laptop.person!);
  const kept = laptop.cookies.get('one-inbox')!;

  const { status, body, headers } = await laptop.post('/api/auth/signout');
  expect([status, body]).toEqual([200, { ok: true }]);
  expect(headers.getSetCookie()).toEqual(['one-inbox=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax']);
  // The token itself is dead too, not only gone from this browser.
  laptop.cookies.set('one-inbox', kept);
  expect((await laptop.get('/api/me')).status).toBe(401);
  expect((await phone.get('/api/me')).status).toBe(200);

  // Only a clear yes means everywhere.
  const again = world.browser();
  await again.logIn(laptop.person!);
  await again.post('/api/auth/signout', { everywhere: 'false' });
  expect((await phone.get('/api/me')).status).toBe(200);

  expect((await phone.post('/api/auth/signout', { everywhere: true })).status).toBe(200);
  expect((await tablet.get('/api/me')).status).toBe(401);
  // Twice does no harm.
  expect((await phone.post('/api/auth/signout')).body).toEqual({ ok: true });
});

test('another website cannot log anybody out', async () => {
  const alex = await world.member('alex.tricked');
  for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: '', 'sec-fetch-site': 'cross-site' }] as Record<string, string>[]) {
    const response = await alex.send('POST', '/api/auth/signout', { headers, body: '{"everywhere":true}' });
    expect(response.status).toBe(403);
  }
  expect((await alex.get('/api/me')).status).toBe(200);
});

test('leaving for Discord while logged in changes nothing yet', async () => {
  const alex = await world.member('alex.curious');
  await visit(alex, '/api/auth/discord');
  expect((await alex.get('/api/me')).status).toBe(200);
});

test('some things are only for the owner of the Discord app', async () => {
  const from = (browser: Browser) => new Request('http://localhost:3000/', { headers: { host: 'localhost:3000', cookie: `one-inbox=${browser.cookies.get('one-inbox') ?? ''}` } });
  const robin = world.browser();
  await robin.logIn(world.discord.owner);
  await expect(requireOwner(from(robin))).resolves.toBeUndefined();
  await expect(requireOwner(from(await world.member('alex.not.owner')))).rejects.toMatchObject({ code: 'forbidden' });
  await expect(requireOwner(from(world.browser()))).rejects.toMatchObject({ code: 'signed-out' });

  // A team can own an app too. Then all of its members do.
  const billie = await world.member('billie.in.the.team');
  await db.query('update one_inbox.site set owner_ids = $1', [['1234567890', billie.person!.id]]);
  await expect(requireOwner(from(billie))).resolves.toBeUndefined();
  await expect(requireOwner(from(robin))).rejects.toMatchObject({ code: 'forbidden' });
  await db.query('update one_inbox.site set owner_ids = $1', [[world.discord.owner.id]]);
});
