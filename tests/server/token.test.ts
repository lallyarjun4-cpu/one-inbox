// The keys to the mailboxes: used while they last, renewed in time, and what happens when that fails.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Me } from '../../lib/types.ts';
import { db } from '../../lib/server/db.ts';
import { accessToken, sealTokens } from '../../lib/server/tokens.ts';
import { intercept, readLog, withSettings } from './auth-helpers.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let count = 0;
beforeAll(async () => {
  world = await startWorld();
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(() => world.close());

async function connected(): Promise<{ browser: Browser; email: string; id: string }> {
  const email = `box.${++count}@outlook.example`;
  world.microsoft.addMailbox({ email, name: 'Somebody' });
  const browser = await world.member(`person.${count}`);
  return { browser, email, id: (await browser.addMailbox(email)).searchParams.get('added')! };
}

interface Row {
  tokens: string;
  status: string;
  problem: string | null;
}
const row = async (id: string) => (await db.query<Row>('select tokens, status, problem from one_inbox.accounts where id = $1', [id]))[0]!;
const calls = () => world.microsoft.requests.filter(({ path }) => path.includes('/token')).length;

/** Saves tokens as they would be this long before they run out. */
async function save(id: string, tokens: { access?: string; refresh: string; minutes: number }): Promise<void> {
  const { access = 'an-old-one', refresh, minutes } = tokens;
  const sealed = sealTokens(id, { access, refresh, until: Date.now() + minutes * 60_000 });
  await db.query('update one_inbox.accounts set tokens = $2 where id = $1', [id, sealed]);
}

/** Watches what is sent to Microsoft for a new token, and what comes back. */
function watch(): { sent: URLSearchParams; got: Record<string, string> }[] {
  const seen: { sent: URLSearchParams; got: Record<string, string> }[] = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const response = await real(input, init);
    if (String(input).includes('/token')) {
      seen.push({ sent: new URLSearchParams(String(init?.body)), got: (await response.clone().json()) as Record<string, string> });
    }
    return response;
  });
  return seen;
}

const no = (status: number, error: string, number = 70000) => () =>
  Response.json({ error, error_description: `AADSTS${number}: Words about box@outlook.example`, error_codes: [number] }, { status });

test('a token that is still good is simply used', async () => {
  const { id } = await connected();
  const before = calls();
  const token = await accessToken(id);
  expect(token.length).toBeGreaterThan(20);
  expect(await accessToken(id)).toBe(token);
  expect(calls()).toBe(before);
});

test('with less than five minutes left there is a new one, and the newest refresh token is kept', async () => {
  const { id } = await connected();
  const seen = watch();
  const old = await accessToken(id, await accessToken(id));
  const refresh = seen[0]!.got.refresh_token!;

  await save(id, { access: old, refresh, minutes: 6 });
  expect(await accessToken(id)).toBe(old);
  expect(seen).toHaveLength(1);

  await save(id, { access: old, refresh, minutes: 4 });
  const fresh = await accessToken(id);
  expect(fresh).not.toBe(old);
  expect(Object.fromEntries(seen[1]!.sent)).toEqual({
    client_id: world.microsoft.clientId,
    client_secret: world.microsoft.clientSecret,
    scope: 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send',
    grant_type: 'refresh_token',
    refresh_token: refresh,
  });
  expect(fresh).toBe(seen[1]!.got.access_token);

  // The next one is asked for with the refresh token that came along.
  await accessToken(id, fresh);
  expect(seen[2]!.sent.get('refresh_token')).toBe(seen[1]!.got.refresh_token);
  expect(await row(id)).toMatchObject({ status: 'ok', problem: null });
});

test('one that Outlook refused is replaced, unless that already happened', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  const before = calls();
  const fresh = await accessToken(id, refused);
  expect(fresh).not.toBe(refused);
  expect(await accessToken(id, refused)).toBe(fresh);
  expect(await accessToken(id)).toBe(fresh);
  expect(calls()).toBe(before + 1);
});

test('several asking at once share one new token', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  const before = calls();
  const tokens = await Promise.all(Array.from({ length: 8 }, () => accessToken(id, refused)));
  expect(new Set(tokens).size).toBe(1);
  expect(tokens[0]).not.toBe(refused);
  expect(calls()).toBe(before + 1);
});

test('two servers renewing at the same moment do no harm', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  // A second copy of the file has a memory of its own, as a second server would. The database is the same one.
  vi.resetModules();
  const second = await import('../../lib/server/tokens.ts');
  expect(second.accessToken).not.toBe(accessToken);
  const [one, two] = await Promise.all([accessToken(id, refused), second.accessToken(id, refused)]);
  expect(one).not.toBe(two);
  // Whichever was saved works, and so does its refresh token.
  const saved = await accessToken(id);
  expect([one, two]).toContain(saved);
  expect(await accessToken(id, saved)).not.toBe(saved);
  expect(await row(id)).toMatchObject({ status: 'ok' });
});

test('when Microsoft wants the person, the mailbox says so and Microsoft is left alone', async () => {
  const { browser, email, id } = await connected();
  const refused = await accessToken(id);
  world.microsoft.revoke(email);
  const sentence = 'Microsoft wants you to sign in to this mailbox again.';
  await expect(accessToken(id, refused)).rejects.toMatchObject({ code: 'reconnect', message: sentence });
  expect(await row(id)).toMatchObject({ status: 'reconnect', problem: sentence });
  expect((await browser.get<Me>('/api/me')).body.accounts).toMatchObject([{ status: 'reconnect', problem: sentence }]);

  const before = calls();
  await expect(accessToken(id)).rejects.toMatchObject({ code: 'reconnect', message: sentence });
  expect(calls()).toBe(before);

  await browser.addMailbox(email, id);
  expect((await accessToken(id)).length).toBeGreaterThan(20);
  expect(await row(id)).toMatchObject({ status: 'ok', problem: null });
});

test('every no that only the person can change', async () => {
  for (const answer of [
    no(400, 'invalid_grant', 700082),
    no(400, 'interaction_required', 50076),
    no(400, 'invalid_grant', 50173),
    no(400, 'invalid_grant', 53003),
    no(400, 'consent_required', 65001),
    no(400, 'invalid_grant', 123456789),
  ]) {
    const { id } = await connected();
    const refused = await accessToken(id);
    const spy = intercept('/token', answer);
    await expect(accessToken(id, refused)).rejects.toMatchObject({ code: 'reconnect' });
    spy.mockRestore();
    expect(await row(id)).toMatchObject({ status: 'reconnect' });
  }
});

test('a client secret that has run out is for whoever runs the site, and heals by itself', async () => {
  const log = readLog();
  const { browser, id } = await connected();
  const refused = await accessToken(id);
  await withSettings({ MICROSOFT_CLIENT_SECRET: 'has~run.out-a.long.time.ago' }, async () => {
    await expect(accessToken(id, refused)).rejects.toMatchObject({ code: 'microsoft', message: expect.stringContaining('client secret') });
    // It isn't held against the mailbox: the next check tries again.
    await expect(accessToken(id, refused)).rejects.toMatchObject({ code: 'microsoft' });
  });
  const { status, problem } = await row(id);
  expect(status).toBe('error');
  expect(problem).toContain('client secret');
  expect((await browser.get<Me>('/api/me')).body.accounts).toMatchObject([{ status: 'error', problem }]);
  expect(log()).toContain('7000215');
  expect(log()).not.toMatch(/has~run|AADSTS|Invalid client secret/);
  expect((await accessToken(id, refused)).length).toBeGreaterThan(20);
});

test('an app that is gone at Microsoft', async () => {
  readLog();
  const { id } = await connected();
  const refused = await accessToken(id);
  intercept('/token', no(400, 'unauthorized_client', 700016));
  await expect(accessToken(id, refused)).rejects.toMatchObject({ code: 'microsoft' });
  expect(await row(id)).toMatchObject({ status: 'error', problem: expect.stringContaining('app at Microsoft') });
});

test('trouble that passes leaves no mark', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  const before = await row(id);
  const troubles: [string, () => Response | Promise<Response>][] = [
    ['busy', no(429, 'temporarily_unavailable')],
    ['busy', no(503, 'invalid_grant')],
    ['microsoft', no(500, 'invalid_grant')],
    ['microsoft', no(504, 'invalid_client')],
    ['microsoft', no(400, 'something_new')],
    ['microsoft', () => new Response('<html>Bad gateway</html>', { status: 502 })],
    ['microsoft', () => new Response('<html>Log in to the wifi first</html>', { status: 200 })],
    ['microsoft', () => new Response('', { status: 400 })],
    ['microsoft', () => Response.json({ token_type: 'Bearer' })],
    ['microsoft', () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))],
  ];
  for (const [code, answer] of troubles) {
    const spy = intercept('/token', answer);
    await expect(accessToken(id, refused)).rejects.toMatchObject({ code });
    spy.mockRestore();
    expect(await row(id)).toEqual(before);
  }
  expect(await accessToken(id, refused)).not.toBe(refused);
});

test('nobody waits for Microsoft for ever, and the secret is not sent on to another address', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  const real = globalThis.fetch;
  const inits: RequestInit[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    inits.push(init!);
    return real(input, init);
  });
  await accessToken(id, refused);
  expect(inits).toHaveLength(1);
  expect(inits[0]).toMatchObject({ signal: expect.any(AbortSignal), redirect: 'error' });
});

test('without a new refresh token the old one is kept', async () => {
  const { id } = await connected();
  await save(id, { refresh: 'the-one-we-have', minutes: 0 });
  const sent: (string | null)[] = [];
  intercept('/token', (body) => {
    sent.push(body.get('refresh_token'));
    return Response.json({ access_token: `new-${sent.length}`, expires_in: '3599' });
  });
  expect(await accessToken(id)).toBe('new-1');
  expect(await accessToken(id)).toBe('new-1');
  expect(await accessToken(id, 'new-1')).toBe('new-2');
  expect(sent).toEqual(['the-one-we-have', 'the-one-we-have']);
});

test('signing in again while the old tokens are being turned down wins', async () => {
  const { id } = await connected();
  const refused = await accessToken(id);
  intercept('/token', async () => {
    await save(id, { access: 'from-signing-in-again', refresh: 'new', minutes: 60 });
    return no(400, 'invalid_grant')();
  });
  expect(await accessToken(id, refused)).toBe('from-signing-in-again');
  expect(await row(id)).toMatchObject({ status: 'ok', problem: null });

  // The same when renewing works: what signing in brought is newer.
  vi.restoreAllMocks();
  await save(id, { refresh: 'old', minutes: 0 });
  intercept('/token', async () => {
    await save(id, { access: 'from-signing-in-again', refresh: 'new', minutes: 60 });
    return Response.json({ access_token: 'renewed', refresh_token: 'renewed', expires_in: 3599 });
  });
  expect(await accessToken(id)).toBe('renewed');
  expect(await accessToken(id)).toBe('from-signing-in-again');
});

test('tokens that cannot be opened mean signing in again', async () => {
  const { id } = await connected();
  await withSettings({ APP_SECRET: 'another-secret-0123456789-0123456789' }, async () => {
    await expect(accessToken(id)).rejects.toMatchObject({ code: 'reconnect' });
  });
  expect(await row(id)).toMatchObject({ status: 'reconnect' });

  // The keys to one mailbox do not open another, even for somebody who can write in the database.
  const [one, two] = [await connected(), await connected()];
  await db.query('update one_inbox.accounts set tokens = $2 where id = $1', [one.id, (await row(two.id)).tokens]);
  await expect(accessToken(one.id)).rejects.toMatchObject({ code: 'reconnect' });
});

test('without APP_SECRET nothing is marked: the tokens are still fine', async () => {
  const { id } = await connected();
  const before = await row(id);
  await withSettings({ APP_SECRET: '' }, async () => {
    await expect(accessToken(id)).rejects.toMatchObject({ code: 'server' });
  });
  expect(await row(id)).toEqual(before);
});

test('a mailbox that is not there', async () => {
  for (const id of [crypto.randomUUID(), 'nonsense', '']) {
    await expect(accessToken(id)).rejects.toMatchObject({ code: 'not-found' });
  }
});
