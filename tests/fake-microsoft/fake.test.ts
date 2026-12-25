// Checks the pretend Microsoft against Microsoft's documents.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { connect } from 'node:net';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { REDIRECT_URI, startFakeMicrosoft } from './index.ts';
import type { FakeEmail, FakeMicrosoft } from './index.ts';

const ALEX = 'alex@outlook.example';
const PRIYA = 'priya@harbour-cycles.example';
const ALL = 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send';
const NOW = Date.now();
const IMMUTABLE = 'IdType="ImmutableId"';

/** `minutes` ago. The higher the number, the older the email. */
const mail = (subject: string, minutes = 0, more: Partial<FakeEmail> = {}): FakeEmail => ({
  from: { name: 'Northway Outdoor', address: 'news@northway-outdoor.example' },
  subject, receivedAt: new Date(NOW - minutes * 60_000), ...(more.text === undefined ? { html: `<p>${subject}</p>` } : {}), ...more,
});

let ms: FakeMicrosoft;
beforeEach(async () => {
  ms = await startFakeMicrosoft();
  ms.addMailbox({ email: ALEX, name: 'Alex Morgan', emails: Array.from({ length: 12 }, (_, index) => mail(`Mail ${index + 1}`, index + 1)) });
  ms.addMailbox({ email: PRIYA, name: 'Priya Shah', kind: 'work', emails: [mail('Rota')] });
});
afterEach(async () => {
  vi.useRealTimers();
  await ms.close();
});

const VERIFIER = randomBytes(32).toString('base64url');
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

/** null leaves one out. */
function authorizeUrl(changes: Record<string, string | null> = {}, tenant = 'common'): string {
  const params = {
    client_id: ms.clientId, response_type: 'code', redirect_uri: REDIRECT_URI, response_mode: 'query', scope: ALL, state: 'a state/+&=%20',
    nonce: 'a-nonce', prompt: 'select_account', code_challenge: CHALLENGE, code_challenge_method: 'S256', ...changes,
  };
  return `${ms.origin}/${tenant}/oauth2/v2.0/authorize?${new URLSearchParams(Object.entries(params).filter((one): one is [string, string] => one[1] !== null))}`;
}

async function token(params: Record<string, string>, tenant = 'common', headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const response = await fetch(`${ms.origin}/${tenant}/oauth2/v2.0/token`, {
    method: 'POST', headers, body: new URLSearchParams({ client_id: ms.clientId, client_secret: ms.clientSecret, ...params }),
  });
  return { status: response.status, body: await response.json() };
}

const codeOf = async (email: string, changes = {}, tenant = 'common') => new URL(await ms.pick(authorizeUrl(changes, tenant), email)).searchParams.get('code')!;
const redeem = (code: string, changes = {}, tenant = 'common') =>
  token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, code_verifier: VERIFIER, ...changes }, tenant);
const refresh = (refreshToken: string, changes = {}) => token({ grant_type: 'refresh_token', refresh_token: refreshToken, ...changes });
const signIn = async (email = ALEX, scope = ALL) => (await redeem(await codeOf(email, { scope }))).body;
const claims = (idToken: string) => JSON.parse(Buffer.from(idToken.split('.')[1]!, 'base64url').toString());

interface Answer { status: number; body: any; headers: Headers }
type Call = (path: string, init?: { method?: string; json?: unknown; prefer?: string; headers?: Record<string, string>; body?: string }) => Promise<Answer>;

/** Calls Graph as somebody. Takes whole links as well as paths. */
async function graphFor(email = ALEX, scope = ALL): Promise<Call> {
  const { access_token } = await signIn(email, scope);
  return async (path, { method = 'GET', json, prefer = IMMUTABLE, headers = {}, body } = {}) => {
    const response = await fetch(path.startsWith('http') ? path : `${ms.origin}/v1.0${path}`, {
      method,
      headers: { authorization: `Bearer ${access_token}`, ...(prefer ? { prefer } : {}), ...(json === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: json === undefined ? body : JSON.stringify(json),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: response.headers.get('content-type')?.startsWith('application/json') ? JSON.parse(text) : text };
  };
}

const subjects = (answer: Answer): string[] => answer.body.value.map((one: any) => one.subject);
const code = (answer: Answer): string => `${answer.status} ${answer.body.error?.code}`;

describe('the sign-in page', () => {
  const open = (url: string) => fetch(url, { redirect: 'manual' });

  test.each([
    ['another client', { client_id: '11111111-1111-4111-8111-111111111111' }, 'AADSTS700016'],
    ['no client', { client_id: null }, 'AADSTS900144'],
    ['no redirect address', { redirect_uri: null }, 'AADSTS900971'],
    ['another path', { redirect_uri: 'http://localhost:3000/api/auth' }, 'AADSTS50011'],
    ['a slash too many', { redirect_uri: `${REDIRECT_URI}/` }, 'AADSTS50011'],
    ['other capitals', { redirect_uri: REDIRECT_URI.replace('callback', 'Callback') }, 'AADSTS50011'],
    ['another site', { redirect_uri: 'https://elsewhere.example/api/auth/microsoft/callback' }, 'AADSTS50011'],
    ['https in place of http', { redirect_uri: REDIRECT_URI.replace('http:', 'https:') }, 'AADSTS50011'],
  ])('shows an error page and never goes back to the app: %s', async (_, changes, number) => {
    const response = await open(authorizeUrl(changes));
    expect(response.status).toBe(400);
    expect(response.headers.get('location')).toBeNull();
    expect(await response.text()).toContain(number);
    await expect(ms.pick(authorizeUrl(changes), ALEX)).rejects.toThrow(number);
  });

  test('takes every parameter once', async () => {
    await expect(ms.pick(`${authorizeUrl()}&scope=openid`, ALEX)).rejects.toThrow('AADSTS9000411');
  });

  test('takes any port of this computer', async () => {
    const back = await ms.pick(authorizeUrl({ redirect_uri: REDIRECT_URI.replace('3000', '4123') }), ALEX);
    expect(back).toMatch(/^http:\/\/localhost:4123\/api\/auth\/microsoft\/callback\?code=/);
    // 127.0.0.1 is another address, which has to be registered itself.
    const byNumber = authorizeUrl({ redirect_uri: 'http://127.0.0.1:4123/back' });
    await expect(ms.pick(byNumber, ALEX)).rejects.toThrow('AADSTS50011');
    await ms.close();
    ms = await startFakeMicrosoft({ redirectUris: ['http://127.0.0.1/back'] });
    ms.addMailbox({ email: ALEX, name: 'Alex Morgan' });
    expect(await ms.pick(authorizeUrl({ redirect_uri: 'http://127.0.0.1:4123/back' }), ALEX)).toMatch(/^http:\/\/127\.0\.0\.1:4123\/back\?code=/);
  });

  test.each([
    ['no scope', { scope: null }, 'invalid_request', 'AADSTS900144'],
    ['a scope that does not exist', { scope: 'openid Mail.Reed' }, 'invalid_scope', 'AADSTS70011'],
    ['no response type', { response_type: null }, 'invalid_request', 'AADSTS900144'],
    ['an ID token straight away', { response_type: 'code id_token' }, 'unsupported_response_type', 'AADSTS700054'],
    ['an unknown response mode', { response_mode: 'post' }, 'invalid_request', 'AADSTS70007'],
    ['an unknown challenge method', { code_challenge_method: 'SHA256' }, 'invalid_request', 'AADSTS50149'],
    ['a method without a challenge', { code_challenge: null }, 'invalid_request', 'AADSTS900144'],
    ['a challenge that is too short', { code_challenge: 'short' }, 'invalid_request', 'AADSTS501491'],
    ['nobody signed in and nothing may be shown', { prompt: 'none' }, 'login_required', 'AADSTS50058'],
    ['a hint together with the account picker', { login_hint: ALEX }, 'invalid_request', 'AADSTS90023'],
  ])('goes back to the app with the problem: %s', async (_, changes, error, number) => {
    const response = await open(authorizeUrl(changes));
    expect(response.status).toBe(302);
    const back = new URL(response.headers.get('location')!);
    expect(back.origin + back.pathname).toBe(REDIRECT_URI);
    expect(back.searchParams.get('error')).toBe(error);
    expect(back.searchParams.get('error_description')).toContain(number);
    expect(back.searchParams.get('state')).toBe('a state/+&=%20');
    expect(back.searchParams.has('code')).toBe(false);
  });

  test('works by pressing buttons, like in a browser', async () => {
    const page = await (await open(authorizeUrl())).text();
    expect(page).toContain(`value="${ALEX}"`);
    expect(page).toContain(`value="${PRIYA}"`);
    const visit = /name="visit" value="([^"]+)"/.exec(page)![1]!;
    const press = (values: Record<string, string>) =>
      fetch(`${ms.origin}/common/login`, { method: 'POST', body: new URLSearchParams({ visit, ...values }), redirect: 'manual' });
    const picked = (await press({ account: ALEX })).headers.get('location')!;
    expect(picked).toMatch(/#$/);
    expect(new URL(picked).searchParams.get('state')).toBe('a state/+&=%20');
    expect((await redeem(new URL(picked).searchParams.get('code')!)).status).toBe(200);
    expect(new URL((await press({ cancel: '1' })).headers.get('location')!).searchParams.get('error')).toBe('access_denied');
    expect((await press({ account: 'nobody@outlook.example' })).status).toBe(400);
  });

  test('has different accounts at /consumers and /organizations', async () => {
    const page = async (tenant: string) => (await open(authorizeUrl({}, tenant))).text();
    expect(await page('consumers')).toContain(ALEX);
    expect(await page('consumers')).not.toContain(PRIYA);
    expect(await page('organizations')).toContain(PRIYA);
    expect(await page('organizations')).not.toContain(ALEX);
    await expect(ms.pick(authorizeUrl({}, 'organizations'), ALEX)).rejects.toThrow('AADSTS50020');
  });

  test('Cancel and an admin who has to agree first both come back as access_denied', async () => {
    const cancelled = new URL(await ms.cancel(authorizeUrl())).searchParams;
    expect([cancelled.get('error'), cancelled.get('error_description')]).toEqual(['access_denied', 'the user canceled the authentication']);
    ms.addMailbox({ email: 'jo@big-office.example', name: 'Jo Lind', kind: 'work', needsApproval: true });
    const refused = new URL(await ms.pick(authorizeUrl(), 'jo@big-office.example')).searchParams;
    expect(refused.get('error')).toBe('access_denied');
    expect(refused.get('error_description')).toContain('AADSTS90094');
    expect(refused.get('state')).toBe('a state/+&=%20');
  });

  test('does not register redirect addresses Microsoft does not take', async () => {
    await expect(startFakeMicrosoft({ redirectUris: ['http://one-inbox.example/callback'] })).rejects.toThrow('https');
    await expect(startFakeMicrosoft({ redirectUris: ['https://one-inbox.example/callback?from=microsoft'] })).rejects.toThrow('does not take');
  });
});

describe('the token address', () => {
  test('swaps a code for tokens', async () => {
    const { status, body } = await redeem(await codeOf(ALEX));
    expect(status).toBe(200);
    expect(body).toMatchObject({ token_type: 'Bearer', expires_in: 3599 });
    expect(body.scope.split(' ').sort()).toEqual([
      'email', 'https://graph.microsoft.com/Mail.ReadWrite', 'https://graph.microsoft.com/Mail.Send', 'https://graph.microsoft.com/User.Read', 'openid', 'profile',
    ]);
    const alex = claims(body.id_token);
    expect(alex).toMatchObject({
      aud: ms.clientId, iss: 'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0', tid: '9188040d-6c67-4c5b-b112-36a304b66dad',
      nonce: 'a-nonce', ver: '2.0', name: 'Alex Morgan', preferred_username: ALEX, email: ALEX,
    });
    expect(alex.oid).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(alex.exp - alex.iat).toBe(3600);
    // Microsoft's samples write scopes both ways, so work accounts here get the short one.
    const work = await signIn(PRIYA);
    expect(work.scope.split(' ').sort()).toEqual(['Mail.ReadWrite', 'Mail.Send', 'User.Read', 'email', 'openid', 'profile']);
    const priya = claims(work.id_token);
    expect(priya.tid).not.toBe(alex.tid);
    expect(priya.iss).toBe(`https://login.microsoftonline.com/${priya.tid}/v2.0`);
  });

  test('signs ID tokens with a key it publishes', async () => {
    const { id_token } = await signIn();
    const [header, body, signature] = id_token.split('.');
    const { jwks_uri } = await (await fetch(`${ms.origin}/common/v2.0/.well-known/openid-configuration`)).json() as any;
    const { keys } = await (await fetch(jwks_uri)).json() as any;
    const { kid, alg } = JSON.parse(Buffer.from(header, 'base64url').toString());
    expect(alg).toBe('RS256');
    const key = createPublicKey({ key: keys.find((one: any) => one.kid === kid), format: 'jwk' });
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${body}`), key, Buffer.from(signature, 'base64url'))).toBe(true);
  });

  test('gives only what was asked for', async () => {
    const plain = await signIn(ALEX, 'User.Read');
    expect(plain).not.toHaveProperty('refresh_token');
    expect(plain).not.toHaveProperty('id_token');
    expect(plain.scope).toBe('https://graph.microsoft.com/User.Read');
    const bare = claims((await signIn(ALEX, 'openid User.Read')).id_token);
    for (const claim of ['oid', 'name', 'preferred_username', 'email']) expect(bare).not.toHaveProperty(claim);
  });

  test('has the documented error shape', async () => {
    const { status, body } = await redeem('nonsense');
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: 'invalid_grant', error_codes: [70000], error_uri: 'https://login.microsoftonline.com/error?code=70000' });
    expect(body.error_description).toMatch(/^AADSTS70000: .+\r\nTrace ID: [0-9a-f-]{36}\r\nCorrelation ID: [0-9a-f-]{36}\r\nTimestamp: \d{4}-\d\d-\d\d \d\d:\d\d:\d\dZ$/);
    expect(body.timestamp).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\dZ$/);
    expect(body.trace_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('takes a code once', async () => {
    const once = await codeOf(ALEX);
    expect((await redeem(once)).status).toBe(200);
    expect((await redeem(once)).body).toMatchObject({ error: 'invalid_grant', error_codes: [54005] });
  });

  test('takes a code for about a minute', async () => {
    const [soon, late] = [await codeOf(ALEX), await codeOf(ALEX)];
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 50_000 });
    expect((await redeem(soon)).status).toBe(200);
    vi.setSystemTime(Date.now() + 20_000);
    expect((await redeem(late)).body).toMatchObject({ error: 'invalid_grant', error_codes: [70008] });
  });

  test.each([
    ['another verifier', { code_verifier: 'x'.repeat(43) }, 501481],
    ['no verifier', { code_verifier: '' }, 501481],
    ['another redirect address', { redirect_uri: REDIRECT_URI.replace('3000', '3001') }, 500112],
  ])('checks what came with the code: %s', async (_, changes, number) => {
    expect((await redeem(await codeOf(ALEX), changes)).body).toMatchObject({ error: 'invalid_grant', error_codes: [number] });
  });

  test('takes a code only at the address it came from', async () => {
    expect((await redeem(await codeOf(ALEX, {}, 'consumers'))).body).toMatchObject({ error: 'invalid_grant', error_codes: [700005] });
    expect((await redeem(await codeOf(ALEX, {}, 'consumers'), {}, 'consumers')).status).toBe(200);
  });

  test('checks the client and its secret', async () => {
    expect(await redeem('any', { client_id: 'other' })).toMatchObject({ status: 400, body: { error: 'unauthorized_client', error_codes: [700016] } });
    expect(await redeem('any', { client_secret: '' })).toMatchObject({ status: 401, body: { error: 'invalid_client', error_codes: [7000218] } });
    const old = ms.clientSecret;
    ms.setClientSecret('a new secret');
    expect(await redeem('any', { client_secret: old })).toMatchObject({ status: 401, body: { error: 'invalid_client', error_codes: [7000215] } });
    expect((await redeem(await codeOf(ALEX))).status).toBe(200);
  });

  test('only takes forms that are posted', async () => {
    const address = `${ms.origin}/common/oauth2/v2.0/token`;
    const asJson = await fetch(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ grant_type: 'authorization_code' }) });
    expect(await asJson.json()).toMatchObject({ error: 'invalid_request', error_codes: [900144] });
    expect(await (await fetch(address)).json()).toMatchObject({ error_codes: [900561] });
    expect((await token({ grant_type: 'password' })).body).toMatchObject({ error: 'unsupported_grant_type', error_codes: [70003] });
    expect((await token({ grant_type: 'refresh_token' }, 'common', { origin: 'http://localhost:3000' })).body).toMatchObject({ error: 'invalid_request', error_codes: [9002326] });
  });

  test('refreshes with a new refresh token every time, and the old ones keep working', async () => {
    const first = (await signIn()).refresh_token;
    const second = (await refresh(first)).body.refresh_token;
    const third = (await refresh(second)).body.refresh_token;
    expect(new Set([first, second, third]).size).toBe(3);
    for (const one of [first, second, third]) expect((await refresh(one)).status).toBe(200);
    const call = await graphFor();
    expect((await call('/me')).status).toBe(200);
  });

  test('can refresh with fewer permissions and not with more', async () => {
    const { refresh_token } = await signIn(ALEX, 'openid offline_access User.Read Mail.Read');
    const fewer = (await refresh(refresh_token, { scope: 'https://graph.microsoft.com/User.Read' })).body;
    expect(fewer.scope).toBe('https://graph.microsoft.com/User.Read');
    expect(fewer).toHaveProperty('refresh_token');
    expect((await refresh(refresh_token, { scope: 'Mail.Send' })).body).toMatchObject({ error: 'invalid_grant', error_codes: [65001], suberror: 'consent_required' });
  });

  test.each([[ALEX], [PRIYA]])('revoke() kills the refresh tokens of %s until the next sign-in', async email => {
    const { refresh_token } = await signIn(email);
    ms.revoke(email);
    expect(await refresh(refresh_token)).toMatchObject({ status: 400, body: { error: 'invalid_grant' } });
    const again = await signIn(email);
    expect((await refresh(again.refresh_token)).status).toBe(200);
    expect((await refresh(refresh_token)).body.error).toBe('invalid_grant');
  });
});

describe('who may do what', () => {
  test('401 for a missing, unknown or expired token', async () => {
    const get = async (authorization?: string) => {
      const response = await fetch(`${ms.origin}/v1.0/me`, { headers: authorization ? { authorization } : {} });
      return { status: response.status, error: (await response.json() as any).error };
    };
    const { access_token } = await signIn();
    expect(await get(`Bearer ${access_token}`)).toMatchObject({ status: 200 });
    ms.expireAccessTokens(ALEX);
    for (const authorization of [undefined, 'Bearer nonsense', `Bearer ${access_token}`]) {
      const { status, error } = await get(authorization);
      expect([status, error.code]).toEqual([401, 'InvalidAuthenticationToken']);
      expect(error.innerError).toEqual({ date: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/), 'request-id': expect.any(String), 'client-request-id': expect.any(String) });
    }
    expect(await get(`Bearer ${(await signIn()).access_token}`)).toMatchObject({ status: 200 });
  });

  test('403 without the permission that is needed', async () => {
    const [readsMail, readsPeople] = [await graphFor(ALEX, 'Mail.Read'), await graphFor(ALEX, 'User.Read')];
    const { id } = ms.list(ALEX)[0]!;
    expect(code(await readsMail('/me'))).toBe('403 Authorization_RequestDenied');
    expect(code(await readsPeople(`/me/messages/${id}`))).toBe('403 ErrorAccessDenied');
    expect((await readsMail(`/me/messages/${id}`)).status).toBe(200);
    expect(code(await readsMail(`/me/messages/${id}`, { method: 'PATCH', json: { isRead: true } }))).toBe('403 ErrorAccessDenied');
    expect(code(await readsMail(`/me/messages/${id}/move`, { method: 'POST', json: { destinationId: 'archive' } }))).toBe('403 ErrorAccessDenied');
    expect(code(await readsMail(`/me/messages/${id}/reply`, { method: 'POST', json: { comment: 'Hi' } }))).toBe('403 ErrorAccessDenied');
  });

  test('/me', async () => {
    const { body } = await (await graphFor())('/me');
    expect(Object.keys(body).sort()).toEqual(['@odata.context', 'businessPhones', 'displayName', 'givenName', 'id', 'jobTitle', 'mail', 'mobilePhone', 'officeLocation', 'preferredLanguage', 'surname', 'userPrincipalName']);
    expect(body).toMatchObject({ displayName: 'Alex Morgan', givenName: 'Alex', surname: 'Morgan', mail: ALEX, userPrincipalName: ALEX });
    const priya = await graphFor(PRIYA);
    expect((await priya('/me?$select=mail')).body).toEqual({ '@odata.context': expect.any(String), mail: PRIYA });
    expect((await priya('/me')).body.id).toBe(claims((await signIn(PRIYA)).id_token).oid);
  });

  test('an account without a mailbox has a name and no mail', async () => {
    ms.addMailbox({ email: 'sam@games.example', name: 'Sam Okafor', hasMailbox: false });
    const call = await graphFor('sam@games.example');
    expect((await call('/me')).body).toMatchObject({ mail: null, userPrincipalName: 'sam@games.example' });
    for (const path of ['/me/mailFolders/inbox', '/me/messages', '/me/mailFolders/inbox/messages/delta']) {
      expect(code(await call(path))).toBe('404 MailboxNotEnabledForRESTAPI');
    }
  });
});

describe('reading', () => {
  test('folders, by name and by id', async () => {
    const call = await graphFor();
    const { body } = await call('/me/mailFolders/inbox');
    expect(body).toMatchObject({ displayName: 'Inbox', unreadItemCount: 12, totalItemCount: 12, childFolderCount: 0, isHidden: false });
    expect((await call(`/me/mailFolders/${body.id}`)).body.displayName).toBe('Inbox');
    expect((await call("/me/mailfolders('sentitems')?$select=displayName")).body).toEqual({ '@odata.context': expect.any(String), id: expect.any(String), displayName: 'Sent Items' });
    for (const name of ['archive', 'deleteditems', 'drafts']) expect((await call(`/me/mailFolders/${name}`)).status).toBe(200);
    expect(code(await call('/me/mailFolders/postbox'))).toBe('400 ErrorInvalidIdMalformed');
    expect(code(await call(`/me/mailFolders/${body.id.replace('AAMk', 'AAMx')}`))).toBe('404 ErrorItemNotFound');
  });

  test('lists are newest first, ten at a time, with links to the rest', async () => {
    const call = await graphFor();
    const first = await call('/me/messages?$select=subject');
    expect(subjects(first)).toEqual(Array.from({ length: 10 }, (_, index) => `Mail ${index + 1}`));
    expect(Object.keys(first.body.value[0])).toEqual(['@odata.etag', 'id', 'subject']);
    expect(first.body['@odata.nextLink'].startsWith(`${ms.origin}/v1.0/me/messages?`)).toBe(true);
    const second = await call(first.body['@odata.nextLink']);
    expect(subjects(second)).toEqual(['Mail 11', 'Mail 12']);
    expect(second.body).not.toHaveProperty(['@odata.nextLink']);
    const some = await call('/me/mailFolders/inbox/messages?$top=3&$skip=2&$count=true&$orderby=receivedDateTime asc&$select=subject');
    expect(subjects(some)).toEqual(['Mail 10', 'Mail 9', 'Mail 8']);
    expect(some.body['@odata.count']).toBe(12);
  });

  test('$filter, alone and with $orderby', async () => {
    const call = await graphFor();
    const since = new Date(NOW - 3.5 * 60_000).toISOString();
    expect(subjects(await call(`/me/messages?$filter=receivedDateTime ge ${since}`))).toEqual(['Mail 1', 'Mail 2', 'Mail 3']);
    expect(subjects(await call(`/me/messages?$filter=receivedDateTime lt ${since} and isRead eq false&$top=1&$orderby=receivedDateTime desc`))).toEqual(['Mail 4']);
    expect(subjects(await call("/me/messages?$filter=subject eq 'mail 5'"))).toEqual(['Mail 5']);
    // What is sorted on has to be filtered on too, and first.
    expect(code(await call('/me/messages?$filter=isRead eq false&$orderby=receivedDateTime desc'))).toBe('400 InefficientFilter');
  });

  test.each([
    ['an unknown property', '/me/messages?$select=id,sendr'],
    ['an empty name', '/me/messages?$select=id,,subject'],
    ['an unknown option', '/me/messages?$limit=5'],
    ['an option twice', '/me/messages?$top=5&$top=6'],
    ['a page of nothing', '/me/messages?$top=0'],
    ['a page that is too big', '/me/messages?$top=1001'],
    ['a page of words', '/me/messages?$top=ten'],
    ['a date in quotes', "/me/messages?$filter=receivedDateTime ge '2026-01-01T00:00:00Z'"],
    ['a date without a time zone', '/me/messages?$filter=receivedDateTime ge 2026-01-01T00:00:00'],
    ['a truth in quotes', "/me/messages?$filter=isRead eq 'false'"],
    ['half a filter', '/me/messages?$filter=isRead eq false and '],
    ['a filter on nothing', '/me/messages?$filter=colour eq 1'],
    ['a strange order', '/me/messages?$orderby=receivedDateTime downwards'],
    ['an order in capitals', '/me/messages?$orderby=receivedDateTime DESC'],
    ['a filter in capitals', '/me/messages?$filter=isRead EQ false'],
    ['an unknown place', '/me/inbox'],
    ['an unknown place in an email', '/me/messages/ID/attachment'],
    ['an unknown start', '/mine/messages'],
  ])('400 for %s', async (_, path) => {
    const answer = await (await graphFor())(path.replace('ID', ms.list(ALEX)[0]!.id));
    expect(code(answer)).toBe('400 BadRequest');
  });

  test('says so when only the stand-in cannot do it', async () => {
    const call = await graphFor();
    for (const path of ['/me/messages?$search="hello"', '/me/calendar', "/me/messages?$filter=startswith(subject,'Mail')"]) expect((await call(path)).status).toBe(501);
  });

  test('one email, as HTML and as text', async () => {
    const id = ms.deliver(ALEX, mail('Winter sale', 0, {
      html: `<html><head><title>No</title><style>p{color:red}</style></head><body><h1>Winter   sale</h1><p>Use <b>NORTH20</b> &amp; save 20%<br>Ends <i>Sunday</i>&nbsp;night</p><a href="https://northway-outdoor.example/s?a=1&amp;b=2">Shop now</a><img src="cid:logo" alt="Northway"><p>${'Long words. '.repeat(40)}</p></body></html>`,
    }));
    const call = await graphFor();
    const { body } = await call(`/me/messages/${id}`);
    expect(body.id).toBe(id);
    expect(body.body.contentType).toBe('html');
    expect(body.body.content).toContain('<b>NORTH20</b>');
    expect(body.bodyPreview).toHaveLength(255);
    expect(body.bodyPreview.startsWith('Winter sale\r\n\r\nUse NORTH20 & save 20%\r\nEnds Sunday night\r\n\r\nShop now<https://northway-outdoor.example/s?a=1&b=2>[Northway]')).toBe(true);
    for (const name of ['receivedDateTime', 'sentDateTime', 'createdDateTime', 'lastModifiedDateTime']) expect(body[name]).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(body).toMatchObject({
      isRead: false, isDraft: false, hasAttachments: false, importance: 'normal', flag: { flagStatus: 'notFlagged' }, replyTo: [], ccRecipients: [],
      from: { emailAddress: { name: 'Northway Outdoor', address: 'news@northway-outdoor.example' } }, toRecipients: [{ emailAddress: { name: 'Alex Morgan', address: ALEX } }],
    });
    expect(body).not.toHaveProperty('uniqueBody');
    const text = await call(`/me/messages/${id}?$select=body`, { prefer: 'outlook.body-content-type="text"' });
    expect(text.headers.get('preference-applied')).toBe('outlook.body-content-type="text"');
    expect(text.body.body.contentType).toBe('text');
    expect(text.body.body.content).not.toMatch(/<\w+>|color:red/);
    expect(code(await call('/me/messages/not-an-id'))).toBe('400 ErrorInvalidIdMalformed');
    expect(code(await call(`/me/messages/${id.replace('AAk', 'AAx')}`))).toBe('404 ErrorItemNotFound');
  });

  test('an email without a subject', async () => {
    const id = ms.deliver(ALEX, { from: { name: 'Sam Okafor', address: 'sam@mail.example' }, receivedAt: new Date() });
    const call = await graphFor();
    expect((await call(`/me/messages/${id}?$select=subject,bodyPreview`)).body).toMatchObject({ subject: null, bodyPreview: '' });
    expect((await call(`/me/messages/${id}/createReply`, { method: 'POST' })).body.subject).toBe('RE: ');
  });

  test('a plain text email comes as HTML unless text is asked for', async () => {
    const id = ms.deliver(ALEX, mail('Plain', 0, { text: 'Hi <Alex>\nBye' }));
    const call = await graphFor();
    expect((await call(`/me/messages/${id}`)).body.body).toMatchObject({ contentType: 'html', content: expect.stringContaining('Hi &lt;Alex&gt;<br>') });
    expect((await call(`/me/messages/${id}`, { prefer: `${IMMUTABLE}, outlook.body-content-type="text"` })).body.body).toEqual({ contentType: 'text', content: 'Hi <Alex>\nBye' });
  });

  test('attachments', async () => {
    const picture = new Uint8Array([0, 255, 128, 10, 13]);
    const id = ms.deliver(ALEX, mail('Ticket', 0, {
      attachments: [{ name: 'ticket.pdf', contentType: 'application/pdf', content: 'made up' }, { name: 'logo.png', contentType: 'image/png', content: picture, isInline: true, contentId: 'logo' }],
    }));
    const onlyInline = ms.deliver(ALEX, mail('Logo', 0, { attachments: [{ name: 'logo.png', contentType: 'image/png', content: picture, isInline: true, contentId: 'logo' }] }));
    const call = await graphFor();
    expect((await call(`/me/messages/${id}`)).body.hasAttachments).toBe(true);
    expect((await call(`/me/messages/${onlyInline}`)).body.hasAttachments).toBe(false);

    const list = await call(`/me/messages/${id}/attachments?$select=id,name,contentType,size,isInline,microsoft.graph.fileAttachment/contentId`);
    expect(list.body.value).toHaveLength(2);
    expect(list.body.value[1]).toMatchObject({ '@odata.type': '#microsoft.graph.fileAttachment', name: 'logo.png', contentType: 'image/png', size: 5, isInline: true, contentId: 'logo' });
    expect(list.body.value[1]).not.toHaveProperty('contentBytes');
    // contentId is not something every attachment has, so its full name is needed.
    expect(code(await call(`/me/messages/${id}/attachments?$select=id,contentId`))).toBe('400 BadRequest');

    const one = `/me/messages/${id}/attachments/${encodeURIComponent(list.body.value[1].id)}`;
    expect(Buffer.from((await call(one)).body.contentBytes, 'base64')).toEqual(Buffer.from(picture));
    const { access_token } = await signIn();
    const raw = await fetch(`${ms.origin}/v1.0${one}/$value`, { headers: { authorization: `Bearer ${access_token}` } });
    expect(raw.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await raw.arrayBuffer())).toEqual(picture);
    expect((await call(`/me/messages/${id}?$select=id&$expand=attachments($select=name)`)).body.attachments.map((file: any) => file.name)).toEqual(['ticket.pdf', 'logo.png']);
  });
});

describe('changing', () => {
  test('read and unread', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    const answer = await call(`/me/messages/${id}`, { method: 'PATCH', json: { isRead: true } });
    expect(answer).toMatchObject({ status: 200, body: { id, isRead: true } });
    expect(ms.list(ALEX)[0]!.isRead).toBe(true);
  });

  test('return=minimal leaves out the answer to a change, not to a move', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    const prefer = `${IMMUTABLE}, return=minimal`;
    const changed = await call(`/me/messages/${id}`, { method: 'PATCH', json: { isRead: true }, prefer });
    expect(changed).toMatchObject({ status: 204, body: '' });
    expect(changed.headers.get('preference-applied')).toBe('return=minimal');
    expect(ms.list(ALEX)[0]!.isRead).toBe(true);
    expect(await call(`/me/messages/${id}/move`, { method: 'POST', json: { destinationId: 'archive' }, prefer })).toMatchObject({ status: 201, body: { id } });
  });

  test.each([
    ['a word for a truth', { isRead: 'true' }, 'RequestBodyRead'],
    ['a property that does not exist', { read: true }, 'RequestBodyRead'],
    ['a subject on received mail', { subject: 'Mine now' }, 'ErrorInvalidPropertySet'],
    ['a time', { receivedDateTime: '2026-01-01T00:00:00Z' }, 'ErrorInvalidPropertySet'],
    ['a list', [], 'BadRequest'],
  ])('does not take %s', async (_, json, expected) => {
    const answer = await (await graphFor())(`/me/messages/${ms.list(ALEX)[0]!.id}`, { method: 'PATCH', json });
    expect(code(answer)).toBe(`400 ${expected}`);
  });

  test('wants JSON that says it is JSON', async () => {
    const call = await graphFor();
    const path = `/me/messages/${ms.list(ALEX)[0]!.id}`;
    expect(code(await call(path, { method: 'PATCH', body: '{"isRead":true}' }))).toBe('400 BadRequest');
    expect(code(await call(path, { method: 'PATCH', body: '{isRead:true}', headers: { 'content-type': 'application/json' } }))).toBe('400 BadRequest');
    expect(ms.list(ALEX)[0]!.isRead).toBe(false);
  });

  test('moving gives a new id, unless ids that stay the same are asked for', async () => {
    const call = await graphFor();
    const [one, two] = ms.list(ALEX);
    const kept = await call(`/me/messages/${one!.id}/move`, { method: 'POST', json: { destinationId: 'archive' } });
    expect(kept).toMatchObject({ status: 201, body: { id: one!.id } });

    const ordinary = (await call('/me/messages?$select=id&$filter=subject eq \'Mail 2\'', { prefer: '' })).body.value[0].id;
    expect(ordinary).not.toBe(two!.id);
    const moved = await call(`/me/messages/${ordinary}/move`, { method: 'POST', json: { destinationId: (await call('/me/mailFolders/archive')).body.id }, prefer: '' });
    expect(moved.status).toBe(201);
    expect(moved.body.id).not.toBe(ordinary);
    expect(code(await call(`/me/messages/${ordinary}`))).toBe('404 ErrorItemNotFound');
    expect((await call(`/me/messages/${moved.body.id}`)).body.id).toBe(two!.id);
    expect(ms.list(ALEX, 'archive').map(({ subject }) => subject)).toEqual(['Mail 1', 'Mail 2']);

    expect(code(await call(`/me/messages/${two!.id}/move`, { method: 'POST', json: { destinationId: 'postbox' } }))).toBe('400 ErrorInvalidIdMalformed');
    expect((await call(`/me/messages/${two!.id}/move`, { method: 'POST', json: {} })).status).toBe(400);
    expect((await call(`/me/messages/${two!.id}/move`, { method: 'POST', json: { destination: 'inbox' } })).status).toBe(400);
  });

  test('deleting puts an email in Deleted Items', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    expect(await call(`/me/messages/${id}`, { method: 'DELETE' })).toMatchObject({ status: 204, body: '' });
    expect(ms.list(ALEX, 'deleteditems').map(one => one.id)).toEqual([id]);
    expect((await call(`/me/messages/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect(ms.list(ALEX, 'deleteditems')).toEqual([]);
  });

  test('answering: a draft, its words, and off it goes', async () => {
    const id = ms.deliver(ALEX, mail('Saturday', 0, { from: { name: 'Sam Okafor', address: 'sam@mail.example' }, html: '<p>Still on?</p>' }));
    const call = await graphFor();
    const draft = await call(`/me/messages/${id}/createReply`, { method: 'POST' });
    expect(draft).toMatchObject({ status: 201, body: { isDraft: true, subject: 'RE: Saturday', toRecipients: [{ emailAddress: { address: 'sam@mail.example' } }], ccRecipients: [] } });
    expect(draft.body.body.content).toContain('<p>Still on?</p>');
    expect(ms.list(ALEX, 'drafts')).toHaveLength(1);

    const html = '<html><body><p>Yes!</p></body></html>';
    expect((await call(`/me/messages/${draft.body.id}`, { method: 'PATCH', json: { body: { contentType: 'html', content: html } } })).body.bodyPreview).toBe('Yes!');
    expect(await call(`/me/messages/${draft.body.id}/send`, { method: 'POST' })).toMatchObject({ status: 202, body: '' });
    expect(ms.sent(ALEX)).toEqual([{ from: ALEX, to: ['sam@mail.example'], cc: [], subject: 'RE: Saturday', html, inReplyTo: id }]);
    expect(ms.list(ALEX, 'drafts')).toEqual([]);
    expect(ms.list(ALEX, 'sentitems').map(one => one.id)).toEqual([draft.body.id]);
    expect((await call(`/me/messages/${draft.body.id}/send`, { method: 'POST' })).status).toBe(400);
  });

  test('answering everybody leaves out the person who answers', async () => {
    const [sam, ida] = [{ name: 'Sam Okafor', address: 'sam@mail.example' }, { name: 'Ida Holm', address: 'ida@mail.example' }];
    const id = ms.deliver(ALEX, mail('Lunch', 0, { from: sam, to: [{ name: 'Alex', address: 'Alex@Outlook.example' }, ida], cc: [{ name: 'Lee', address: 'lee@mail.example' }] }));
    const { body } = await (await graphFor())(`/me/messages/${id}/createReplyAll`, { method: 'POST', json: {} });
    expect(body.toRecipients.map((one: any) => one.emailAddress.address)).toEqual(['sam@mail.example', 'ida@mail.example']);
    expect(body.ccRecipients.map((one: any) => one.emailAddress.address)).toEqual(['lee@mail.example']);
  });

  test('answering in one go', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    expect((await call(`/me/messages/${id}/reply`, { method: 'POST', json: { comment: 'Thanks <all>' } })).status).toBe(202);
    expect(ms.sent(ALEX)[0]).toMatchObject({ subject: 'RE: Mail 1', html: expect.stringContaining('Thanks &lt;all&gt;'), inReplyTo: id });
    const both = { comment: 'One', message: { body: { contentType: 'html', content: 'Two' } } };
    for (const action of ['reply', 'createReply']) expect((await call(`/me/messages/${id}/${action}`, { method: 'POST', json: both })).status).toBe(400);
    const nobody = await call(`/me/messages/${id}/createReply`, { method: 'POST', json: { message: { toRecipients: [] } } });
    expect(code(await call(`/me/messages/${nobody.body.id}/send`, { method: 'POST' }))).toBe('400 ErrorInvalidRecipients');
  });

  test('411 without a length, 413 for something too big', async () => {
    const { access_token } = await signIn();
    const { id } = ms.list(ALEX)[0]!;
    const answer = await new Promise<string>((resolve, reject) => {
      const socket = connect(Number(new URL(ms.origin).port), '127.0.0.1', () => {
        socket.write(`POST /v1.0/me/messages/${id}/send HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${access_token}\r\nConnection: close\r\n\r\n`);
      });
      let text = '';
      socket.on('data', piece => { text += String(piece); }).on('end', () => resolve(text)).on('error', reject);
    });
    expect(answer).toMatch(/^HTTP\/1\.1 411 /);
    const big = { body: { contentType: 'html', content: 'x'.repeat(4 * 1024 * 1024) } };
    expect((await (await graphFor())(`/me/messages/${id}`, { method: 'PATCH', json: big })).status).toBe(413);
  });

  test('405 for the wrong method', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    for (const [method, path] of [['PUT', `/me/messages/${id}`], ['GET', `/me/messages/${id}/move`], ['GET', `/me/messages/${id}/send`], ['POST', '/me/mailFolders/inbox/messages/delta'], ['DELETE', '/me']] as const) {
      expect(code(await call(path, { method })), `${method} ${path}`).toBe('405 Request_BadRequest');
    }
  });
});

describe('delta', () => {
  const DELTA = '/me/mailFolders/inbox/messages/delta';
  const pages = (size: number, prefer = IMMUTABLE) => ({ prefer: `${prefer}, odata.maxpagesize=${size}` });

  /** Follows next links to the end of the round. */
  async function round(call: Call, start: string, options = {}): Promise<{ items: any[]; link: string }> {
    const items: any[] = [];
    let { body } = await call(start, options);
    for (;;) {
      expect('@odata.nextLink' in body).not.toBe('@odata.deltaLink' in body);
      items.push(...body.value);
      if (body['@odata.deltaLink']) return { items, link: body['@odata.deltaLink'] };
      ({ body } = await call(body['@odata.nextLink'], options));
    }
  }
  const bySubject = (subject: string) => ms.list(ALEX).find(one => one.subject === subject)!.id;

  test('first everything, in pages, then only what is new, changed or gone', async () => {
    const call = await graphFor();
    const first = await call(`${DELTA}?$select=subject,isRead&$orderby=receivedDateTime desc`, pages(5));
    expect(first.headers.get('preference-applied')).toBe('odata.maxpagesize=5');
    expect(first.body['@odata.context']).toBe(`${ms.origin}/v1.0/$metadata#Collection(message)`);
    expect(subjects(first)).toEqual(['Mail 1', 'Mail 2', 'Mail 3', 'Mail 4', 'Mail 5']);
    expect(Object.keys(first.body.value[0])).toEqual(['@odata.type', '@odata.etag', 'id', 'subject', 'isRead']);
    expect(first.body['@odata.nextLink']).toMatch(new RegExp(`^${ms.origin}/v1\\.0/me/.+/messages/delta\\?\\$skiptoken=[\\w-]+$`));
    const { items, link } = await round(call, first.body['@odata.nextLink'], pages(5));
    expect(items.map(item => item.subject)).toEqual(['Mail 6', 'Mail 7', 'Mail 8', 'Mail 9', 'Mail 10', 'Mail 11', 'Mail 12']);
    expect(link).toMatch(new RegExp(`^${ms.origin}/v1\\.0/me/.+/messages/delta\\?\\$deltatoken=[\\w-]+$`));
    expect((await round(call, link)).items).toEqual([]);

    const [read, archived, erased] = [bySubject('Mail 2'), bySubject('Mail 3'), bySubject('Mail 4')];
    const fresh = ms.deliver(ALEX, mail('Brand new'));
    ms.setRead(ALEX, read, true);
    ms.move(ALEX, archived, 'archive');
    ms.erase(ALEX, erased);
    const next = await round(call, link);
    const annotations = { '@odata.type': '#microsoft.graph.message', '@odata.etag': expect.any(String) };
    expect(next.items).toEqual([
      { ...annotations, id: fresh, subject: 'Brand new', isRead: false },
      { ...annotations, id: read, isRead: true },
      { '@odata.type': '#microsoft.graph.message', id: archived, '@removed': { reason: 'deleted' } },
      { '@odata.type': '#microsoft.graph.message', id: erased, '@removed': { reason: 'deleted' } },
    ]);
    expect((await round(call, next.link)).items).toEqual([]);
  });

  test('mail that comes, goes or is read while somebody is still paging turns up in the round after', async () => {
    const call = await graphFor();
    const first = await call(`${DELTA}?$select=subject,isRead&$orderby=receivedDateTime desc`, pages(5));
    const [seen, unseen, late] = [bySubject('Mail 1'), bySubject('Mail 7'), bySubject('Mail 8')];
    const fresh = ms.deliver(ALEX, mail('Brand new'));
    ms.setRead(ALEX, seen, true);
    ms.move(ALEX, unseen, 'archive');
    ms.setRead(ALEX, late, true);
    const rest = await round(call, first.body['@odata.nextLink'], pages(5));
    expect(rest.items.map(item => item.subject)).toEqual(['Mail 6', 'Mail 8', 'Mail 9', 'Mail 10', 'Mail 11', 'Mail 12']);
    expect(rest.items.find(item => item.id === late).isRead).toBe(true);
    const next = await round(call, rest.link);
    expect(next.items.map(item => [item.id, item['@removed'] ? 'gone' : item.subject ?? item.isRead])).toEqual([[fresh, 'Brand new'], [seen, true], [unseen, 'gone'], [late, true]]);
  });

  test('an edit brings every chosen property back', async () => {
    const call = await graphFor();
    const { link } = await round(call, `${DELTA}?$select=subject,flag`);
    const id = bySubject('Mail 3');
    await call(`/me/messages/${id}`, { method: 'PATCH', json: { flag: { flagStatus: 'flagged' }, isRead: true } });
    const next = await round(call, link);
    expect(next.items).toEqual([expect.objectContaining({ id, subject: 'Mail 3', flag: { flagStatus: 'flagged' } })]);
    // Read already, so nothing changed and there is nothing to tell.
    await call(`/me/messages/${id}`, { method: 'PATCH', json: { isRead: true } });
    expect((await round(call, next.link)).items).toEqual([]);
  });

  test('a page can be empty and still have a next link', async () => {
    const call = await graphFor();
    const first = await call(`${DELTA}?$select=subject&$orderby=receivedDateTime desc`, pages(5));
    const second = await call(first.body['@odata.nextLink'], pages(5));
    expect(second.body.value).toEqual([]);
    expect(second.body).toHaveProperty(['@odata.nextLink']);
    expect(subjects(await call(second.body['@odata.nextLink'], pages(5)))[0]).toBe('Mail 6');
  });

  test('without $orderby the order is not newest first, and a full last page is followed by an empty one', async () => {
    const call = await graphFor();
    const first = await call(`${DELTA}?$select=subject&$top=12`);
    expect(subjects(first)[0]).toBe('Mail 12');
    const last = await call(first.body['@odata.nextLink']);
    expect(last.body.value).toEqual([]);
    expect(last.body).toHaveProperty(['@odata.deltaLink']);
  });

  test('links can be followed again and give the same', async () => {
    const call = await graphFor();
    const { link } = await round(call, `${DELTA}?$select=subject`);
    const id = ms.deliver(ALEX, mail('Brand new'));
    for (let time = 0; time < 2; time += 1) expect((await round(call, link)).items.map(item => item.id)).toEqual([id]);
  });

  test('one link works with both kinds of id', async () => {
    const call = await graphFor();
    const { link } = await round(call, DELTA, { prefer: '' });
    const id = bySubject('Mail 1');
    const ordinary = (await call("/me/messages?$filter=subject eq 'Mail 1'", { prefer: '' })).body.value[0].id;
    ms.move(ALEX, id, 'archive');
    expect((await round(call, link)).items).toEqual([expect.objectContaining({ id, '@removed': { reason: 'deleted' } })]);
    expect((await round(call, link, { prefer: '' })).items).toEqual([expect.objectContaining({ id: ordinary, '@removed': { reason: 'deleted' } })]);
    // Back in: an ordinary id is gone for good and a new one takes its place, the other kind just stays.
    ms.move(ALEX, id, 'inbox');
    expect((await round(call, link)).items).toEqual([expect.objectContaining({ id, subject: 'Mail 1' })]);
    const [gone, back] = (await round(call, link, { prefer: '' })).items;
    expect(gone).toMatchObject({ id: ordinary, '@removed': { reason: 'deleted' } });
    expect(back.subject).toBe('Mail 1');
    expect(back.id).not.toBe(ordinary);
  });

  test.each([
    ['another filter', '$filter=isRead eq false'],
    ['a filter with an end', '$filter=receivedDateTime le 2026-01-01T00:00:00Z'],
    ['two filters', '$filter=receivedDateTime ge 2026-01-01T00:00:00Z and isRead eq false'],
    ['oldest first', '$orderby=receivedDateTime'],
    ['another order', '$orderby=subject desc'],
    ['two orders', '$orderby=receivedDateTime desc,subject desc'],
    ['a search', '$search="sale"'],
    ['$skip', '$skip=10'],
    ['$count', '$count=true'],
    ['an unknown property', '$select=id,sendr'],
    ['a token nobody gave out', '$deltatoken=latest'],
    ['a next token nobody gave out', '$skiptoken=abc'],
  ])('400 for %s', async (_, query) => {
    expect((await (await graphFor())(`${DELTA}?${query}`)).status).toBe(400);
  });

  test('does not take options next to a token, or a token for something else', async () => {
    const call = await graphFor();
    const { link } = await round(call, `${DELTA}?$select=subject`);
    expect((await call(`${link}&$select=subject`)).status).toBe(400);
    expect((await call(link.replace('$deltatoken', '$skiptoken'))).status).toBe(400);
    const token = link.split('=').at(-1);
    expect((await call(`/me/mailFolders/archive/messages/delta?$deltatoken=${token}`)).status).toBe(400);
    expect((await (await graphFor(PRIYA))(`${DELTA}?$deltatoken=${token}`)).status).toBe(400);
  });

  test('with $filter: new mail has to match, leaving and being read are always told', async () => {
    const call = await graphFor();
    const since = new Date(NOW - 3.5 * 60_000).toISOString();
    const { items, link } = await round(call, `${DELTA}?$select=subject,isRead&$filter=receivedDateTime ge ${since}&$orderby=receivedDateTime desc`);
    expect(items.map(item => item.subject)).toEqual(['Mail 1', 'Mail 2', 'Mail 3']);
    ms.deliver(ALEX, mail('Old post', 60));
    const fresh = ms.deliver(ALEX, mail('Brand new'));
    const [read, gone] = [bySubject('Mail 8'), bySubject('Mail 9')];
    ms.setRead(ALEX, read, true);
    ms.move(ALEX, gone, 'deleteditems');
    expect((await round(call, link)).items.map(item => [item.id, Object.keys(item).at(-1)])).toEqual([[fresh, 'isRead'], [read, 'isRead'], [gone, '@removed']]);
  });

  test('with $filter it stops at 5,000 emails, without one it does not', async () => {
    ms.addMailbox({ email: 'full@outlook.example', name: 'Full House', emails: Array.from({ length: 5003 }, (_, index) => mail(`Mail ${index + 1}`, index)) });
    const call = await graphFor('full@outlook.example');
    const filtered = await round(call, `${DELTA}?$select=subject&$filter=receivedDateTime ge 2000-01-01T00:00:00Z&$orderby=receivedDateTime desc`, pages(1000));
    expect(filtered.items).toHaveLength(5000);
    expect((await round(call, `${DELTA}?$select=subject`, pages(1000))).items).toHaveLength(5003);
  });

  test('forgetDelta(): 410, and the way back to the start', async () => {
    const call = await graphFor();
    const first = await call(`${DELTA}?$select=subject`, pages(5));
    const { link } = await round(call, `${DELTA}?$select=subject`);
    ms.forgetDelta(ALEX);
    for (const old of [link, first.body['@odata.nextLink']]) {
      const answer = await call(old);
      expect(code(answer)).toBe('410 syncStateNotFound');
      expect(answer.headers.get('location')).toMatch(/\/messages\/delta\?\$deltatoken=$/);
      expect((await round(call, answer.headers.get('location')!)).items).toHaveLength(12);
    }
    const again = await round(call, `${DELTA}?$select=subject`);
    expect((await call(again.link)).status).toBe(200);
  });
});

describe('$batch', () => {
  const batch = (call: Call, requests: unknown[]) => call('/$batch', { method: 'POST', json: { requests } });
  const patch = (id: string, message: string, headers: Record<string, string> = { 'Content-Type': 'application/json' }) =>
    ({ id, method: 'PATCH', url: `/me/messages/${message}`, headers, body: { isRead: true } });

  test('answers every part on its own, in any order', async () => {
    const file = ms.deliver(ALEX, mail('File', 0, { attachments: [{ name: 'a.txt', contentType: 'text/plain', content: 'made up' }] }));
    const call = await graphFor();
    const attachment = (await call(`/me/messages/${file}/attachments`)).body.value[0].id;
    const { id } = ms.list(ALEX)[1]!;
    const { status, body } = await batch(call, [
      { id: '1', method: 'GET', url: '/me?$select=mail' },
      patch('2', id, { 'Content-Type': 'application/json', Prefer: IMMUTABLE }),
      { id: 'three', method: 'GET', url: 'me/messages/nope' },
      { id: '4', method: 'DELETE', url: `/me/messages/${id}` },
      { id: '5', method: 'GET', url: `/me/messages/${file}/attachments/${attachment}/$value` },
    ]);
    expect(status).toBe(200);
    const ids = body.responses.map((one: any) => one.id);
    expect(ids).not.toEqual(['1', '2', 'three', '4', '5']);
    expect([...ids].sort()).toEqual(['1', '2', '4', '5', 'three']);
    const part = (name: string) => body.responses.find((one: any) => one.id === name);
    expect(part('1')).toMatchObject({ status: 200, body: { mail: ALEX }, headers: { 'Content-Type': expect.stringContaining('application/json') } });
    expect(part('2')).toMatchObject({ status: 200, body: { id, isRead: true } });
    expect(part('three')).toMatchObject({ status: 400, body: { error: { code: 'ErrorInvalidIdMalformed' } } });
    expect(part('4').status).toBe(204);
    expect(part('4')).not.toHaveProperty('body');
    expect(Buffer.from(part('5').body, 'base64').toString()).toBe('made up');
  });

  test('Prefer belongs to each part and not to the batch', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    const { body } = await batch(call, [{ id: '1', method: 'GET', url: `/me/messages/${id}?$select=id` }]);
    expect(body.responses[0].body.id).not.toBe(id);
  });

  test.each([
    ['more than 20', Array.from({ length: 21 }, (_, index) => ({ id: String(index), method: 'GET', url: '/me' }))],
    ['the same id twice', [{ id: 'a', method: 'GET', url: '/me' }, { id: 'A', method: 'GET', url: '/me' }]],
    ['no id', [{ method: 'GET', url: '/me' }]],
    ['a number for an id', [{ id: 1, method: 'GET', url: '/me' }]],
    ['a whole address', [{ id: '1', method: 'GET', url: 'https://graph.microsoft.com/v1.0/me' }]],
    ['a body without its type', [{ id: '1', method: 'PATCH', url: '/me/messages/x', body: { isRead: true } }]],
    ['a write without a body', [{ id: '1', method: 'POST', url: '/me/messages/x/send', headers: { 'Content-Type': 'application/json' } }]],
    ['waiting for nobody', [{ id: '1', dependsOn: ['2'], method: 'GET', url: '/me' }]],
    ['waiting for each other', [{ id: '1', dependsOn: ['2'], method: 'GET', url: '/me' }, { id: '2', dependsOn: ['1'], method: 'GET', url: '/me' }]],
  ])('refuses the whole batch: %s', async (_, requests) => {
    expect(code(await batch(await graphFor(), requests))).toMatch(/^400 /);
  });

  test('dependsOn keeps the order, and stops after a failure', async () => {
    const call = await graphFor();
    const { id } = ms.list(ALEX)[0]!;
    const json = { 'Content-Type': 'application/json' };
    const { body } = await batch(call, [
      { id: '1', method: 'POST', url: `/me/messages/${id}/move`, headers: json, body: { destinationId: 'archive' } },
      { id: '2', dependsOn: ['1'], method: 'GET', url: `/me/mailFolders/archive/messages/${id}` },
      { id: '3', dependsOn: ['2'], method: 'GET', url: `/me/mailFolders/inbox/messages/${id}` },
      { id: '4', dependsOn: ['3'], method: 'GET', url: '/me' },
    ]);
    expect(Object.fromEntries(body.responses.map((one: any) => [one.id, one.status]))).toEqual({ 1: 201, 2: 200, 3: 404, 4: 424 });
  });

  test('a full batch keeps to four at a time, and planned failures hit single parts', async () => {
    const call = await graphFor();
    ms.setDelay(20);
    ms.fail(ALEX, { times: 1, status: 429, retryAfter: 7 });
    const { body } = await batch(call, ms.list(ALEX).map(({ id }, index) => patch(String(index), id)));
    const failed = body.responses.filter((one: any) => one.status === 429);
    expect(failed).toHaveLength(1);
    expect(failed[0].headers['Retry-After']).toBe('7');
    expect(ms.busiest(ALEX)).toBe(4);
    expect(ms.list(ALEX).filter(one => one.isRead)).toHaveLength(11);
  });
});

describe('trouble on purpose', () => {
  test('a fifth call at the same moment gets 429', async () => {
    const [alex, priya] = [await graphFor(), await graphFor(PRIYA)];
    ms.setDelay(500);
    const answers = await Promise.all([...Array.from({ length: 6 }, () => alex('/me/mailFolders/inbox')), priya('/me/mailFolders/inbox')]);
    expect(answers.slice(0, 6).map(one => one.status).sort()).toEqual([200, 200, 200, 200, 429, 429]);
    expect(answers.find(one => one.status === 429)!.headers.get('retry-after')).toBe('1');
    expect(answers[6]!.status).toBe(200);
    // More than 4 means the app went over the limit.
    expect(ms.busiest(ALEX)).toBe(5);
    expect(ms.busiest(PRIYA)).toBe(1);
    ms.setDelay(0);
    expect((await alex('/me')).status).toBe(200);
  });

  test('fail() fails the next few calls of one mailbox', async () => {
    const [alex, priya] = [await graphFor(), await graphFor(PRIYA)];
    ms.fail(ALEX, { times: 2, status: 503, retryAfter: 3 });
    ms.fail(ALEX, { times: 1, status: 500 });
    expect((await priya('/me')).status).toBe(200);
    const answers = [await alex('/me'), await alex('/me'), await alex('/me'), await alex('/me')];
    expect(answers.map(one => [one.status, one.headers.get('retry-after')])).toEqual([[503, '3'], [503, '3'], [500, null], [200, null]]);
    expect(answers[0]!.body.error.code).toBe('ServiceUnavailable');
  });

  test('an answer can be out of date by the time it arrives', async () => {
    const call = await graphFor();
    ms.setDelay(60);
    const slow = call('/me/mailFolders/inbox');
    await vi.waitFor(() => expect(ms.requests.at(-1)?.path).toBe('/v1.0/me/mailFolders/inbox'));
    ms.deliver(ALEX, mail('Too late'));
    expect((await slow).body.totalItemCount).toBe(12);
  });

  test('writes down every request, parts of a batch too', async () => {
    const call = await graphFor();
    ms.requests.length = 0;
    await call('/me/messages?$select=id,subject&$top=2');
    await call('/$batch', { method: 'POST', json: { requests: [{ id: '1', method: 'GET', url: '/me/messages/nope' }] } });
    expect(ms.requests).toEqual([
      { method: 'GET', path: '/v1.0/me/messages?$select=id,subject&$top=2', mailbox: ALEX, status: 200, prefer: [IMMUTABLE] },
      { method: 'POST', path: '/v1.0/$batch', mailbox: ALEX, status: 200, prefer: [] },
      { method: 'GET', path: '/v1.0/me/messages/nope', mailbox: ALEX, status: 400, prefer: [] },
    ]);
  });

  test('the control address is only there when asked for', async () => {
    const press = async (one: FakeMicrosoft, body: unknown) => {
      const response = await fetch(`${one.origin}/__control`, { method: 'POST', body: JSON.stringify(body) });
      return { status: response.status, body: response.status === 404 ? null : await response.json() as any };
    };
    expect((await press(ms, { do: 'list', args: [ALEX] })).status).toBe(404);
    const open = await startFakeMicrosoft({ control: true });
    try {
      expect(await press(open, { do: 'addMailbox', args: [{ email: ALEX, name: 'Alex Morgan' }] })).toEqual({ status: 200, body: { result: null } });
      const { body } = await press(open, { do: 'deliver', args: [ALEX, mail('From outside')] });
      expect((await press(open, { do: 'list', args: [ALEX] })).body.result).toEqual([{ id: body.result, subject: 'From outside', isRead: false, receivedAt: expect.any(String), folder: 'inbox' }]);
      expect((await press(open, { do: 'requests' })).body.result).toEqual([]);
      expect(await press(open, { do: 'deliver', args: ['nobody@outlook.example', mail('Lost')] })).toMatchObject({ status: 400, body: { error: expect.stringContaining('no mailbox') } });
      expect((await press(open, { do: 'constructor' })).status).toBe(400);
    } finally {
      await open.close();
    }
  });
});
