// Connecting an Outlook mailbox through Microsoft's own page, with every way it can end.

import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Account, Me } from '../../lib/types.ts';
import { connectMailbox } from '../../lib/server/accounts.ts';
import { db } from '../../lib/server/db.ts';
import type { FakeEmail } from '../fake-microsoft/types.ts';
import { comeBack, intercept, readLog, visit, withSettings } from './auth-helpers.ts';
import { SITE, startWorld, type Browser, type World } from './world.ts';

const LETTER: FakeEmail = { from: { name: 'Jo Fairweather', address: 'jo@fairweather.example' }, subject: 'Hello', text: 'Hello', receivedAt: '2026-11-20T12:00:00Z' };

let world: World;
let count = 0;
beforeAll(async () => {
  world = await startWorld([
    { email: 'sam@northwind.example', name: 'Sam at work', kind: 'work' },
    { email: 'blocked@northwind.example', name: 'Kim at work', kind: 'work', needsApproval: true },
    { email: 'empty@outlook.example', name: 'No Mailbox', hasMailbox: false },
  ]);
}, 60_000);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(() => world.close());

/** A mailbox nobody has connected yet. */
function mailbox(more: { kind?: 'personal' | 'work'; emails?: FakeEmail[] } = {}): string {
  const email = `Box.${++count}@outlook.example`;
  world.microsoft.addMailbox({ email, name: `Box ${count}`, ...more });
  return email;
}
const member = () => world.member(`alex.${++count}`);
const accounts = async (browser: Browser): Promise<Account[]> => (await browser.get<Me>('/api/me')).body.accounts;
const idIn = (end: URL) => /^\?added=([0-9a-f-]{36})$/.exec(end.search)?.[1] ?? `no id in ${end.search}`;
const tokenCalls = () => world.microsoft.requests.filter(({ path }) => path.includes('/token')).length;

/** Everything about a trip up to where Microsoft sends the browser back. */
async function halfway(browser: Browser, email: string) {
  const page = await visit(browser, '/api/auth/microsoft');
  const back = new URL(await world.microsoft.pick(page.href, email));
  return { back: back.pathname + back.search, code: back.searchParams.get('code')!, state: back.searchParams.get('state')! };
}

test('the way to Microsoft', async () => {
  const alex = await member();
  const response = await alex.send('GET', '/api/auth/microsoft');
  expect(response.status).toBe(303);
  expect(response.headers.get('cache-control')).toContain('no-store');
  const page = new URL(response.headers.get('location')!);
  expect(page.origin + page.pathname).toBe(`${world.microsoft.origin}/common/oauth2/v2.0/authorize`);
  expect(Object.fromEntries(page.searchParams)).toEqual({
    client_id: world.microsoft.clientId,
    response_type: 'code',
    response_mode: 'query',
    redirect_uri: `${SITE}/api/auth/microsoft/callback`,
    scope: 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send',
    prompt: 'select_account',
    state: expect.stringMatching(/^[\w-]{43}$/),
    nonce: expect.stringMatching(/^[\w-]{43}$/),
    code_challenge: expect.stringMatching(/^[\w-]{43}$/),
    code_challenge_method: 'S256',
  });
  expect(response.headers.getSetCookie()).toEqual([
    expect.stringMatching(/^one-inbox-microsoft-[\w-]{12}=v1\.[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/),
  ]);
});

test('a new mailbox', async () => {
  const email = mailbox({ emails: [LETTER, { ...LETTER, subject: 'Hello again' }] });
  const alex = await member();
  const end = await alex.addMailbox(email);
  expect(end.pathname).toBe('/');
  expect(await accounts(alex)).toEqual([
    { id: idIn(end), kind: 'outlook', closesAt: null, email: email.toLowerCase(), nickname: null, color: 0, status: 'syncing', problem: null, unread: 0, loaded: 0, total: 2, syncedAt: null },
  ]);
  expect([...alex.cookies.keys()]).toEqual(['one-inbox']);

  const [row] = await db.query<{ ms_key: string; tokens: string }>('select ms_key, tokens from one_inbox.accounts where id = $1', [idIn(end)]);
  expect(row!.ms_key).toMatch(/^9188040d-6c67-4c5b-b112-36a304b66dad\.[0-9a-f-]{36}$/);
  expect(row!.tokens).toMatch(/^v1\.[\w-]+$/);
});

test('a work mailbox', async () => {
  const alex = await member();
  expect(idIn(await alex.addMailbox('sam@northwind.example'))).toMatch(/-/);
  expect(await accounts(alex)).toMatchObject([{ email: 'sam@northwind.example', status: 'syncing' }]);
});

test('nobody is logged in', async () => {
  const response = await world.browser().send('GET', '/api/auth/microsoft');
  expect(response.headers.get('location')).toBe('/?problem=expired');
  expect(response.headers.getSetCookie()).toEqual([]);
});

test('whoever comes back has to be who left', async () => {
  const email = mailbox();
  const browser = await member();
  const { back } = await halfway(browser, email);
  // Somebody else logs in on the same computer meanwhile.
  await browser.logIn(world.discord.addPerson({ username: 'billie.quick' }));
  expect((await visit(browser, back)).search).toBe('?problem=expired');
  expect(await accounts(browser)).toEqual([]);

  // Or nobody is logged in any more.
  const second = await halfway(browser, email);
  await browser.post('/api/auth/signout');
  expect((await visit(browser, second.back)).search).toBe('?problem=expired');
  expect(await db.query('select 1 from one_inbox.accounts where email = $1', [email.toLowerCase()])).toEqual([]);
});

test('a trip only counts in the browser it started in, once, and for ten minutes', async () => {
  const email = mailbox();
  const alex = await member();
  const other = world.browser();
  await other.logIn(alex.person!);
  const expired = '?problem=expired';
  const before = tokenCalls();

  const elsewhere = await halfway(alex, email);
  expect((await visit(other, elsewhere.back)).search).toBe(expired);

  const changed = await halfway(alex, email);
  expect(await comeBack(alex, 'microsoft', { code: changed.code })).toBe(`/${expired}`);
  expect(await comeBack(alex, 'microsoft', { code: changed.code, state: 'made-up' })).toBe(`/${expired}`);

  const tampered = await halfway(alex, email);
  const name = [...alex.cookies.keys()].at(-1)!;
  alex.cookies.set(name, `${alex.cookies.get(name)!.slice(0, 60)}AAAA${alex.cookies.get(name)!.slice(64)}`);
  expect((await visit(alex, tampered.back)).search).toBe(expired);

  // Somebody who takes long to sign in at Microsoft. The code they come back with is a fresh one.
  const page = await visit(alex, '/api/auth/microsoft');
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 601_000 });
  const slow = new URL(await world.microsoft.pick(page.href, email));
  expect((await visit(alex, slow.pathname + slow.search)).search).toBe(expired);
  vi.useRealTimers();
  expect(await accounts(alex)).toEqual([]);
  expect(tokenCalls()).toBe(before);

  const good = await halfway(alex, email);
  expect(idIn(await visit(alex, good.back))).toMatch(/-/);
  expect((await visit(alex, good.back)).search).toBe(expired);
});

test('two tabs at once both work', async () => {
  const [one, two] = [mailbox(), mailbox()];
  const alex = await member();
  const [first, second] = [await halfway(alex, one), await halfway(alex, two)];
  expect((await visit(alex, second.back)).search).toMatch(/^\?added=/);
  expect((await visit(alex, first.back)).search).toMatch(/^\?added=/);
  expect((await accounts(alex)).map(({ email }) => email)).toEqual([two.toLowerCase(), one.toLowerCase()]);
});

test('pressing Cancel, or an IT admin in the way', async () => {
  const alex = await member();
  const page = await visit(alex, '/api/auth/microsoft');
  const back = new URL(await world.microsoft.cancel(page.href));
  expect((await visit(alex, back.pathname + back.search)).search).toBe('?problem=cancelled');
  expect((await alex.addMailbox('blocked@northwind.example')).search).toBe('?problem=approval');
  expect(await accounts(alex)).toEqual([]);
});

test('everything Microsoft can say on the way back', async () => {
  readLog();
  const alex = await member();
  const endings: [string, string, string][] = [
    // From Microsoft's list of numbers. The name of the error alone doesn't say an admin is needed.
    ['access_denied', 'AADSTS65004: User declined to consent to access the app.', 'cancelled'],
    ['access_denied', 'AADSTS90094: Admin consent is required.', 'approval'],
    ['access_denied', 'AADSTS900941: Admin consent is required. App is considered risky.', 'approval'],
    ['access_denied', 'AADSTS90095: Admin consent is required.', 'approval'],
    ['access_denied', 'AADSTS50105: The signed in user is not assigned to a role.', 'approval'],
    ['access_denied', 'AADSTS53003: Access has been blocked by Conditional Access policies.', 'approval'],
    ['interaction_required', 'AADSTS53000: Device is not in required device state.', 'approval'],
    ['invalid_client', 'AADSTS650052: The app needs access to a service that your organization has not subscribed to.', 'approval'],
    ['consent_required', '', 'approval'],
    ['access_denied', '', 'cancelled'],
    ['login_required', 'AADSTS50058: no user is signed in', 'microsoft'],
    ['invalid_request', "AADSTS50011: The redirect URI doesn't match", 'setup'],
    ['unauthorized_client', 'AADSTS700016: Application was not found in the directory', 'setup'],
    ['invalid_scope', 'AADSTS70011: The scope is not valid', 'setup'],
    ['server_error', '', 'microsoft'],
    ['temporarily_unavailable', '', 'microsoft'],
    ['something_new', 'AADSTS99999999: Something new', 'microsoft'],
    ['constructor', '', 'microsoft'],
  ];
  for (const [error, error_description, problem] of endings) {
    const state = (await visit(alex, '/api/auth/microsoft')).searchParams.get('state')!;
    expect(await comeBack(alex, 'microsoft', { error, error_description, state }), `${error} ${error_description}`).toBe(`/?problem=${problem}`);
  }
  // No code and no error at all, and both at once.
  for (const answer of [{}, { code: '' }, { code: 'any', error: 'server_error' }] as Record<string, string>[]) {
    const state = (await visit(alex, '/api/auth/microsoft')).searchParams.get('state')!;
    expect(await comeBack(alex, 'microsoft', { ...answer, state })).toBe('/?problem=microsoft');
  }
  expect(alex.cookies.size).toBe(1);
});

test('everything Microsoft can say when the code is swapped', async () => {
  const log = readLog();
  const alex = await member();
  const email = mailbox();
  const no = (status: number, error: string, number: number) => () =>
    Response.json({ error, error_description: `AADSTS${number}: Words about alex@outlook.example`, error_codes: [number] }, { status });
  const endings: [() => Response | Promise<Response>, string][] = [
    [no(400, 'invalid_grant', 70008), 'expired'],
    [no(400, 'invalid_grant', 54005), 'expired'],
    [no(400, 'invalid_grant', 65001), 'approval'],
    [no(400, 'invalid_grant', 50105), 'approval'],
    [no(400, 'interaction_required', 50076), 'microsoft'],
    [no(401, 'invalid_client', 7000215), 'setup'],
    [no(401, 'invalid_client', 7000222), 'setup'],
    [no(400, 'unauthorized_client', 700016), 'setup'],
    [no(400, 'invalid_request', 9002326), 'setup'],
    [no(429, 'temporarily_unavailable', 90033), 'microsoft'],
    [no(503, 'invalid_client', 7000215), 'microsoft'],
    [no(500, 'invalid_grant', 70000), 'microsoft'],
    [() => new Response('<html>Our services are not available right now</html>', { status: 200 }), 'microsoft'],
    [() => new Response('<html>No</html>', { status: 400 }), 'microsoft'],
    [() => Response.json(null), 'microsoft'],
    [() => Response.json({ access_token: 'only-this', expires_in: 3599 }), 'microsoft'],
    [() => Promise.reject(new TypeError('fetch failed')), 'microsoft'],
  ];
  for (const [answer, problem] of endings) {
    const { back } = await halfway(alex, email);
    const spy = intercept('/oauth2/v2.0/token', answer);
    expect((await visit(alex, back)).search).toBe(`?problem=${problem}`);
    spy.mockRestore();
  }
  expect(await accounts(alex)).toEqual([]);
  expect(log()).toContain('7000215');
  expect(log()).not.toMatch(/Words about|outlook\.example|AADSTS/);
});

test('an ID token that is not for this site or this trip', async () => {
  readLog();
  const alex = await member();
  const email = mailbox();
  const now = Math.floor(Date.now() / 1000);
  const real = globalThis.fetch;
  const wrong: Record<string, unknown>[] = [
    { aud: crypto.randomUUID() },
    { iss: 'https://login.microsoftonline.com/other/v2.0' },
    { iss: 'https://evil.example/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0' },
    { exp: now - 1 },
    { exp: String(now + 60) },
    { nonce: 'from-another-trip' },
    { nonce: undefined },
    { tid: undefined },
    { tid: 'common', iss: 'https://login.microsoftonline.com/common/v2.0' },
    { oid: undefined },
    { oid: "' or 1=1" },
  ];
  for (const change of [...wrong, {}]) {
    const { back } = await halfway(alex, email);
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const response = await real(input, init);
      if (!String(input).includes('/token')) return response;
      const answer = (await response.json()) as { id_token: string };
      const [head, body, signature] = answer.id_token.split('.') as [string, string, string];
      const claims = { ...JSON.parse(Buffer.from(body, 'base64url').toString()), ...change };
      return Response.json({ ...answer, id_token: [head, Buffer.from(JSON.stringify(claims)).toString('base64url'), signature].join('.') });
    });
    const { search } = await visit(alex, back);
    spy.mockRestore();
    if (Object.keys(change).length) expect(search, JSON.stringify(change)).toBe('?problem=microsoft');
    else expect(search).toMatch(/^\?added=/);
  }
  for (const id_token of ['', 'nonsense', 'a.b.c', `a.${Buffer.from('null').toString('base64url')}.c`]) {
    const { back } = await halfway(alex, email);
    const spy = intercept('/token', () => Response.json({ access_token: 'a', refresh_token: 'b', id_token }));
    expect((await visit(alex, back)).search).toBe('?problem=microsoft');
    spy.mockRestore();
  }
});

test('a Microsoft account without a mailbox', async () => {
  const alex = await member();
  expect((await alex.addMailbox('empty@outlook.example')).search).toBe('?problem=no-mailbox');
  expect(await accounts(alex)).toEqual([]);
});

test('an inbox that stays closed', async () => {
  readLog();
  const alex = await member();
  const [personal, work] = [mailbox(), mailbox({ kind: 'work' })];
  const error = (status: number, code: string, inner?: string) => () =>
    Response.json({ error: { code, message: 'x', innerError: inner ? { code: inner } : {} } }, { status });
  const endings: [string, () => Response, string][] = [
    [personal, error(404, 'ResourceNotFound'), 'no-mailbox'],
    [personal, error(401, 'UnknownError'), 'no-mailbox'],
    [personal, error(403, 'ErrorAccessDenied'), 'no-mailbox'],
    [personal, error(400, 'BadRequest', 'MailboxNotEnabledForRESTAPI'), 'no-mailbox'],
    [work, error(403, 'ErrorAccessDenied'), 'approval'],
    [work, error(403, 'Forbidden', 'MailboxNotEnabledForRESTAPI'), 'no-mailbox'],
    [work, error(404, 'MailboxNotEnabledForRESTAPI'), 'no-mailbox'],
    [work, error(400, 'BadRequest'), 'microsoft'],
  ];
  for (const [email, answer, problem] of endings) {
    const { back } = await halfway(alex, email);
    const spy = intercept('/mailFolders/inbox', answer);
    expect((await visit(alex, back)).search).toBe(`?problem=${problem}`);
    spy.mockRestore();
  }
  // Both closed: the token itself was no good, which says nothing about the mailbox.
  const { back } = await halfway(alex, personal);
  const spy = intercept('/v1.0/me', error(401, 'InvalidAuthenticationToken'));
  expect((await visit(alex, back)).search).toBe('?problem=microsoft');
  spy.mockRestore();
});

test('Outlook stumbling once is not a reason to start again', async () => {
  readLog();
  const alex = await member();
  const email = mailbox({ emails: [LETTER] });
  world.microsoft.fail(email, { times: 2, status: 503 });
  expect((await alex.addMailbox(email)).search).toMatch(/^\?added=/);
  expect(await accounts(alex)).toMatchObject([{ email: email.toLowerCase(), total: 1 }]);

  const second = mailbox();
  world.microsoft.fail(second, { times: 4, status: 502 });
  expect((await alex.addMailbox(second)).search).toBe('?problem=microsoft');
});

test('without a profile the mailbox goes by the name in the ID token', async () => {
  const alex = await member();
  const email = mailbox();
  const { back } = await halfway(alex, email);
  intercept('/me?$select=mail', () => Response.json({ error: { code: 'x' } }, { status: 400 }));
  expect((await visit(alex, back)).search).toMatch(/^\?added=/);
  vi.restoreAllMocks();
  expect(await accounts(alex)).toMatchObject([{ email: email.toLowerCase() }]);
});

test('a mailbox belongs to one person here', async () => {
  const email = mailbox();
  const [alex, billie] = [await member(), await member()];
  const id = idIn(await alex.addMailbox(email));
  const read = async () => (await db.query<{ tokens: string }>('select tokens from one_inbox.accounts where id = $1', [id]))[0]!.tokens;
  const before = await read();
  expect((await billie.addMailbox(email)).search).toBe('?problem=taken');
  expect(await accounts(billie)).toEqual([]);
  expect(await read()).toBe(before);

  // Once it is disconnected, it is free again.
  await alex.delete(`/api/accounts/${id}`);
  expect((await billie.addMailbox(email)).search).toMatch(/^\?added=/);
});

test('two people connecting the same mailbox at the same moment', async () => {
  const email = mailbox();
  const [alex, billie] = [await member(), await member()];
  const [one, two] = [await halfway(alex, email), await halfway(billie, email)];
  const ends = await Promise.all([visit(alex, one.back), visit(billie, two.back)]);
  expect(ends.map(({ search }) => search.split('=')[0]).sort()).toEqual(['?added', '?problem']);
  expect(ends.map(({ search }) => search)).toContain('?problem=taken');
  expect([...(await accounts(alex)), ...(await accounts(billie))]).toHaveLength(1);
});

test('signing in again keeps the mailbox as it was', async () => {
  const email = mailbox();
  const alex = await member();
  const id = idIn(await alex.addMailbox(email));
  await alex.patch(`/api/accounts/${id}`, { nickname: 'Shopping', color: 7 });
  await db.query(`update one_inbox.accounts set status = 'reconnect', problem = 'Sign in again.' where id = $1`, [id]);
  expect(await accounts(alex)).toMatchObject([{ status: 'reconnect', problem: 'Sign in again.' }]);

  const page = await visit(alex, `/api/auth/microsoft?account=${id}`);
  expect(page.searchParams.get('login_hint')).toBe(email.toLowerCase());
  expect(page.searchParams.has('prompt')).toBe(false); // Microsoft refuses both together

  expect((await alex.addMailbox(email, id)).search).toBe(`?added=${id}`);
  expect(await accounts(alex)).toMatchObject([{ id, email: email.toLowerCase(), nickname: 'Shopping', color: 7, status: 'syncing', problem: null }]);
});

test('picking another mailbox while signing in again adds that one, and the old one keeps asking', async () => {
  const [old, other] = [mailbox(), mailbox()];
  const alex = await member();
  const id = idIn(await alex.addMailbox(old));
  await db.query(`update one_inbox.accounts set status = 'reconnect', problem = 'Sign in again.' where id = $1`, [id]);
  const row = () => db.query('select ms_key, email, tokens, status, problem, color from one_inbox.accounts where id = $1', [id]);
  const before = await row();
  const added = idIn(await alex.addMailbox(other, id));
  expect(added).not.toBe(id);
  expect(await row()).toEqual(before);
  expect(await accounts(alex)).toMatchObject([
    { id, status: 'reconnect' },
    { id: added, status: 'syncing' },
  ]);
});

test('nobody learns the address of a mailbox that is not theirs', async () => {
  const [alex, billie] = [await member(), await member()];
  const id = idIn(await alex.addMailbox(mailbox()));
  for (const account of [id, crypto.randomUUID(), 'nonsense', "' or 1=1"]) {
    const response = await billie.send('GET', `/api/auth/microsoft?account=${encodeURIComponent(account)}`);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.getSetCookie()).toEqual([]);
  }
});

test('a setting that is missing or wrong is not the fault of whoever connects', async () => {
  const log = readLog();
  const alex = await member();
  const wrong: Record<string, string>[] = [
    { MICROSOFT_CLIENT_ID: '' },
    { MICROSOFT_CLIENT_ID: 'One Inbox' },
    { MICROSOFT_CLIENT_SECRET: '' },
    { MICROSOFT_CLIENT_SECRET: crypto.randomUUID() },
    { APP_SECRET: 'short' },
  ];
  for (const settings of wrong) {
    await withSettings(settings, async () => expect((await visit(alex, '/api/auth/microsoft')).search).toBe('?problem=setup'));
  }
  const email = mailbox();
  await withSettings({ MICROSOFT_CLIENT_SECRET: 'has~run.out-a.long.time.ago' }, async () => {
    expect((await alex.addMailbox(email)).search).toBe('?problem=setup');
  });
  expect(log()).toContain('secret (7000215)');
  expect(log()).not.toContain('has~run');
});

test('every mailbox gets a colour of its own, as long as there are any left', async () => {
  const alex = await member();
  const userId = (await alex.get<Me>('/api/me')).body.user.id;
  const add = async (key: string) => (await connectMailbox(userId, { key, email: `${key}@outlook.example`, total: null }, { access: 'a', refresh: 'b', until: 0 }))!;
  const ids: string[] = [];
  for (let index = 0; index < 12; index++) ids.push(await add(`colour-${index}`));
  const colors = async () => (await accounts(alex)).map(({ color }) => color);
  expect(await colors()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

  await alex.delete(`/api/accounts/${ids[4]}`);
  await add('colour-new');
  expect((await colors()).at(-1)).toBe(4);
  await add('colour-13');
  expect((await colors()).at(-1)).toBe(0);
  await add('colour-14');
  expect((await colors()).at(-1)).toBe(1);
});

test('no code, token or word of Microsoft ends up in the address, the log or the database', async () => {
  const log = readLog();
  const alex = await member();
  const email = mailbox();
  const seen: string[] = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const response = await real(input, init);
    if (String(input).includes('/token')) {
      const { access_token, refresh_token, id_token } = (await response.clone().json()) as Record<string, string>;
      seen.push(access_token!, refresh_token!, id_token!, new URLSearchParams(String(init?.body)).get('code')!);
    }
    return response;
  });
  const before = tokenCalls();
  const worked = await alex.addMailbox(email);
  world.microsoft.fail(email, { times: 4, status: 500 });
  const failed = await alex.addMailbox(email);
  expect(failed.search).toBe('?problem=microsoft');
  expect(tokenCalls()).toBe(before + 2);
  expect(seen).toHaveLength(8);
  const rows = JSON.stringify(await db.query('select * from one_inbox.accounts'));
  for (const secret of seen) expect(log() + worked.href + failed.href + rows).not.toContain(secret);
  expect(log()).not.toContain('@');
});

test('a person has to come from here to change something, but may be sent here by a link', async () => {
  const alex = await member();
  const response = await alex.send('GET', '/api/auth/microsoft', { headers: { 'sec-fetch-site': 'cross-site' } });
  expect(response.status).toBe(303);
});
