// The sign-in service: the authorize address, the account picker and the token address.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { notCovered } from './errors.ts';
import type { Mailbox } from './store.ts';
import { accessTokenText, codeText, idToken, refreshTokenText, TOKEN_SECONDS } from './tokens.ts';
import type { AccessToken } from './tokens.ts';

const CODE_SECONDS = 60;
const REFRESH_DAYS = 90;
const GRAPH = 'https://graph.microsoft.com/';
const SIGN_IN_SCOPES = ['openid', 'profile', 'email', 'offline_access'];
/** The permissions of Graph an app like this could ask for. */
const GRAPH_SCOPES = [
  'User.Read', 'User.ReadWrite', 'User.ReadBasic.All', 'Mail.Read', 'Mail.ReadBasic', 'Mail.ReadWrite', 'Mail.Send',
  'Mail.Read.Shared', 'Mail.ReadWrite.Shared', 'Mail.Send.Shared', 'MailboxSettings.Read', 'MailboxSettings.ReadWrite',
  'Calendars.Read', 'Calendars.ReadWrite', 'Contacts.Read', 'Contacts.ReadWrite', 'People.Read', 'Files.Read', 'Files.ReadWrite',
];

/** Everything Microsoft's sign-in refuses comes with a number. */
export class SignInError extends Error {
  readonly number: number;
  readonly error: string;
  readonly status: number;
  readonly extra: Record<string, string>;

  constructor(number: number, error: string, message: string, status = 400, extra: Record<string, string> = {}) {
    super(message);
    this.number = number;
    this.error = error;
    this.status = status;
    this.extra = extra;
  }

  /** The text apps get in error_description. */
  get description(): string {
    return `AADSTS${this.number}: ${this.message}`;
  }
}

function checkOnlyOnce(params: URLSearchParams): void {
  const names = [...params.keys()];
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice) throw new SignInError(9000411, 'invalid_request', `The request is not properly formatted. The parameter '${twice}' is duplicated.`);
}

const missing = (name: string) => new SignInError(900144, 'invalid_request', `The request body must contain the following parameter: '${name}'.`);

export function tokenErrorBody(error: SignInError) {
  const [trace_id, correlation_id] = [randomUUID(), randomUUID()];
  const timestamp = new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, 'Z');
  return {
    error: error.error,
    error_description: `${error.description}\r\nTrace ID: ${trace_id}\r\nCorrelation ID: ${correlation_id}\r\nTimestamp: ${timestamp}`,
    error_codes: [error.number], timestamp, trace_id, correlation_id,
    error_uri: `https://login.microsoftonline.com/error?code=${error.number}`,
    ...error.extra,
  };
}

interface Visit {
  tenant: string; redirectUri: string; responseMode: 'query' | 'fragment'; state: string | null; scopes: string[];
  nonce: string | null; challenge: string | null; challengeMethod: 'S256' | 'plain'; loginHint: string | null;
}
interface Code extends Visit { mailbox: Mailbox; createdAt: number; used: boolean }
interface RefreshToken { mailbox: Mailbox; tenant: string; scopes: string[]; createdAt: number; revoked: boolean }

/** A page to pick an account on, or straight back to the app with a problem. */
export type Step = { back: string } | { visit: string; people: Mailbox[] };

export interface SignInOptions { clientId: string; clientSecret: string; redirectUris: string[]; people: Map<string, Mailbox>; accessTokens: Map<string, AccessToken> }

const isLocal = (url: URL) => url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);

/** What the app registration page itself refuses to save. */
function checkRegistration(address: string): void {
  const url = new URL(address);
  if (url.protocol !== 'https:' && !isLocal(url)) throw new Error(`Microsoft only takes https addresses, or http://localhost: ${address}`);
  if (address.length > 256 || /[?#!$'(),;*]/.test(address)) throw new Error(`Microsoft does not take this redirect address: ${address}`);
}

const equal = (a: string, b: string) => {
  const [one, two] = [a, b].map(text => createHash('sha256').update(text).digest()) as [Buffer, Buffer];
  return timingSafeEqual(one, two);
};

export class SignIn {
  readonly clientId: string;
  clientSecret: string;
  readonly #redirectUris: string[];
  readonly #people: Map<string, Mailbox>;
  readonly #accessTokens: Map<string, AccessToken>;
  readonly #visits = new Map<string, Visit>();
  readonly #codes = new Map<string, Code>();
  readonly #refreshTokens = new Map<string, RefreshToken>();

  constructor(options: SignInOptions) {
    options.redirectUris.forEach(checkRegistration);
    this.clientId = options.clientId;
    this.clientSecret = options.clientSecret;
    this.#redirectUris = options.redirectUris;
    this.#people = options.people;
    this.#accessTokens = options.accessTokens;
  }

  /** Throws a SignInError when there is nowhere safe to send the browser: that is shown as a page. */
  authorize(tenant: string, params: URLSearchParams): Step {
    this.#checkTenant(tenant);
    checkOnlyOnce(params);
    this.#checkClient(params.get('client_id'));
    const redirectUri = params.get('redirect_uri');
    if (!redirectUri) throw new SignInError(900971, 'invalid_request', 'No reply address provided.');
    if (!this.#isRegistered(redirectUri)) {
      throw new SignInError(50011, 'invalid_request', `The redirect URI '${redirectUri}' specified in the request does not match the redirect URIs configured for the application '${this.clientId}'. Make sure the redirect URI sent in the request matches one added to your application in the Azure portal.`);
    }
    const mode = params.get('response_mode') ?? 'query';
    const back = { redirectUri, responseMode: mode === 'fragment' ? 'fragment' as const : 'query' as const, state: params.get('state') };
    try {
      const visit: Visit = { tenant, ...back, ...this.#readRequest(params, mode) };
      const id = randomBytes(60).toString('base64url');
      this.#visits.set(id, visit);
      const hint = visit.loginHint?.toLowerCase();
      const people = this.#allowedAt(tenant).sort((a, b) => Number(b.email.toLowerCase() === hint) - Number(a.email.toLowerCase() === hint));
      return { visit: id, people };
    } catch (error) {
      if (!(error instanceof SignInError)) throw error;
      return { back: this.#address(back, { error: error.error, error_description: tokenErrorBody(error).error_description }) };
    }
  }

  #readRequest(params: URLSearchParams, mode: string): Omit<Visit, 'tenant' | 'redirectUri' | 'responseMode' | 'state'> {
    const refuse = (number: number, message: string, error = 'invalid_request') => new SignInError(number, error, message);
    const responseType = params.get('response_type');
    if (!responseType) throw missing('response_type');
    const types = responseType.split(' ').filter(Boolean);
    if (types.some(type => !['code', 'id_token', 'token'].includes(type))) throw refuse(70005, `The response type '${responseType}' is not supported.`, 'unsupported_response_type');
    if (types.includes('id_token')) throw refuse(700054, "response_type 'id_token' is not enabled for the application.", 'unsupported_response_type');
    if (types.includes('token')) throw refuse(700051, "response_type 'token' is not enabled for the application.", 'unsupported_response_type');
    if (!['query', 'fragment', 'form_post'].includes(mode)) throw refuse(70007, `'${mode}' is not a supported value of 'response_mode' when requesting a code.`);
    if (mode === 'form_post') throw notCovered('response_mode=form_post');

    const scopes = this.#readScopes(params.get('scope') ?? '');
    const prompt = params.get('prompt');
    if (prompt !== null && !['login', 'none', 'consent', 'select_account'].includes(prompt)) throw refuse(90023, `Unsupported 'prompt' value '${prompt}'.`);
    if (prompt === 'none') throw refuse(50058, 'A silent sign-in request was sent but no user is signed in.', 'login_required');
    const loginHint = params.get('login_hint');
    if (prompt === 'select_account' && loginHint) throw refuse(90023, "The parameters 'login_hint' and 'prompt=select_account' can't be used together.");

    const challenge = params.get('code_challenge');
    const method = params.get('code_challenge_method');
    if (method !== null && method !== 'S256' && method !== 'plain') throw refuse(50149, `Invalid Code_Challenge_method parameter '${method}'.`);
    if (method !== null && !challenge) throw missing('code_challenge');
    if (challenge !== null && !/^[A-Za-z0-9._~-]{43,128}$/.test(challenge)) throw refuse(501491, 'Invalid size of Code_Challenge parameter.');
    return { scopes, nonce: params.get('nonce'), challenge, challengeMethod: method ?? 'plain', loginHint };
  }

  /** Spelled the way Microsoft spells them, whatever case they came in. */
  #readScopes(value: string): string[] {
    const names = value.split(' ').filter(Boolean);
    if (!names.length) throw missing('scope');
    return [...new Set(names.map(name => {
      const signIn = SIGN_IN_SCOPES.find(scope => scope === name.toLowerCase());
      if (signIn) return signIn;
      const short = name.toLowerCase().startsWith(GRAPH) ? name.slice(GRAPH.length) : name;
      if (short === '.default') throw notCovered('the .default scope');
      const graph = GRAPH_SCOPES.find(scope => scope.toLowerCase() === short.toLowerCase());
      if (!graph) throw new SignInError(70011, 'invalid_scope', `The provided request must include a 'scope' input parameter. The provided value for the input parameter 'scope' is not valid. The scope ${name} is not valid.`);
      return graph;
    }))];
  }

  /** Somebody presses an account, or Cancel (null). Answers with where the browser goes next. */
  choose(visitId: string, email: string | null): string {
    const visit = this.#visits.get(visitId);
    if (!visit) throw new SignInError(165000, 'invalid_request', 'Invalid Request: the sign-in page is too old. Go back to the app and start again.');
    if (email === null) return this.#address(visit, { error: 'access_denied', error_description: 'the user canceled the authentication' });
    const mailbox = this.#people.get(email.toLowerCase());
    if (!mailbox || !this.#allowedAt(visit.tenant).includes(mailbox)) {
      throw new SignInError(50020, 'interaction_required', `User account '${email}' does not exist in tenant '${visit.tenant}' and cannot access the application '${this.clientId}' in that tenant.`);
    }
    if (mailbox.needsApproval) {
      const refused = new SignInError(90094, 'access_denied', 'The app needs permission to access resources in your organization that only an admin can grant. Ask an admin to grant permission to this app before you can use it.');
      return this.#address(visit, { error: refused.error, error_description: tokenErrorBody(refused).error_description });
    }
    const code = codeText(mailbox);
    this.#codes.set(code, { ...visit, mailbox, createdAt: Date.now(), used: false });
    return this.#address(visit, { code });
  }

  /** Microsoft ends the address with a bare #, so a fragment of the page before is not carried along. */
  #address({ redirectUri, responseMode, state }: Pick<Visit, 'redirectUri' | 'responseMode' | 'state'>, values: Record<string, string>): string {
    const answer = new URLSearchParams({ ...values, ...(state === null ? {} : { state }) });
    const url = new URL(redirectUri).href;
    return responseMode === 'fragment' ? `${url}#${answer}` : `${url}?${answer}#`;
  }

  #checkTenant(tenant: string): void {
    if (['common', 'organizations', 'consumers'].includes(tenant)) return;
    if ([...this.#people.values()].some(person => person.tenantId === tenant)) return;
    throw new SignInError(90002, 'invalid_request', `Tenant '${tenant}' not found. Check to make sure you have the correct tenant ID and are signing into the correct cloud.`);
  }

  #checkClient(clientId: string | null): void {
    if (!clientId) throw missing('client_id');
    if (clientId !== this.clientId) {
      throw new SignInError(700016, 'unauthorized_client', `Application with identifier '${clientId}' was not found in the directory. This can happen if the application has not been installed by the administrator of the tenant or consented to by any user in the tenant.`);
    }
  }

  /** Exactly the same, letter for letter. Only the port of this computer's own address may differ. */
  #isRegistered(address: string): boolean {
    if (this.#redirectUris.includes(address)) return true;
    if (!URL.canParse(address) || !isLocal(new URL(address))) return false;
    const withoutPort = (text: string) => text.replace(/^(http:\/\/(?:localhost|127\.0\.0\.1)):\d+/, '$1');
    return this.#redirectUris.some(registered => withoutPort(registered) === withoutPort(address));
  }

  #allowedAt(tenant: string): Mailbox[] {
    return [...this.#people.values()].filter(({ kind, tenantId }) =>
      tenant === 'common' || (tenant === 'consumers' ? kind === 'personal' : tenant === 'organizations' ? kind === 'work' : tenantId === tenant));
  }

  /** The token address. `form` is null when the body was not form-encoded. */
  token(tenant: string, form: URLSearchParams | null, headers: { authorization?: string; origin?: string }) {
    this.#checkTenant(tenant);
    const params = form ?? new URLSearchParams();
    checkOnlyOnce(params);
    const grant = params.get('grant_type');
    if (!grant) throw missing('grant_type');
    const basic = /^Basic +(\S+)$/i.exec(headers.authorization ?? '')?.[1];
    const [basicId, basicSecret] = basic ? Buffer.from(basic, 'base64').toString('utf8').split(':').map(decodeURIComponent) : [];
    this.#checkClient(params.get('client_id') ?? basicId ?? null);
    if (headers.origin) throw new SignInError(9002326, 'invalid_request', "Cross-origin token redemption is permitted only for the 'Single-Page Application' client-type.");
    if (grant !== 'authorization_code' && grant !== 'refresh_token') throw new SignInError(70003, 'unsupported_grant_type', `The app requested an unsupported grant type '${grant}'.`);
    const secret = params.get('client_secret') ?? basicSecret;
    if (!secret) throw new SignInError(7000218, 'invalid_client', "The request body must contain the following parameter: 'client_assertion' or 'client_secret'.", 401);
    if (!equal(secret, this.clientSecret)) throw new SignInError(7000215, 'invalid_client', `Invalid client secret provided. Ensure the secret being sent in the request is the client secret value, not the client secret ID, for a secret added to app '${this.clientId}'.`, 401);

    const { mailbox, scopes, nonce } = grant === 'authorization_code' ? this.#redeem(tenant, params) : this.#refresh(tenant, params);
    const asked = params.get('scope') ? this.#readScopes(params.get('scope')!) : scopes;
    if (asked.some(scope => !scopes.includes(scope))) {
      throw new SignInError(65001, 'invalid_grant', `The user or administrator has not consented to use the application with ID '${this.clientId}'. Send an interactive authorization request for this user and resource.`, 400, { suberror: 'consent_required' });
    }
    return this.#grant(tenant, mailbox, asked, scopes, nonce);
  }

  #redeem(tenant: string, params: URLSearchParams): { mailbox: Mailbox; scopes: string[]; nonce: string | null } {
    const [given, redirectUri] = [params.get('code'), params.get('redirect_uri')];
    if (!given) throw missing('code');
    if (!redirectUri) throw missing('redirect_uri');
    const invalid = (number: number, message: string) => new SignInError(number, 'invalid_grant', message);
    const code = this.#codes.get(given);
    if (!code) throw invalid(70000, "The provided value for the 'code' parameter is not valid.");
    if (code.tenant !== tenant) throw invalid(700005, 'Provided Authorization Code is intended to use against other tenant, thus rejected. OAuth2 Authorization Code must be redeemed against same tenant it was acquired for (/common or /{tenant-ID} as appropriate).');
    if (code.used) throw invalid(54005, 'OAuth2 Authorization code was already redeemed, please retry with a new valid code or use an existing refresh token.');
    if (Date.now() - code.createdAt > CODE_SECONDS * 1000) throw invalid(70008, 'The provided authorization code or refresh token has expired due to inactivity. Send a new interactive authorization request for this user and resource.');
    if (code.redirectUri !== redirectUri) throw invalid(500112, `The reply address '${redirectUri}' does not match the reply address '${code.redirectUri}' provided when requesting Authorization code.`);
    if (code.challenge !== null) {
      const verifier = params.get('code_verifier') ?? '';
      const made = code.challengeMethod === 'S256' ? createHash('sha256').update(verifier).digest('base64url') : verifier;
      if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || made !== code.challenge) {
        throw invalid(501481, 'The Code_Verifier does not match the code_challenge supplied in the authorization request.');
      }
    }
    code.used = true;
    return code;
  }

  #refresh(tenant: string, params: URLSearchParams): { mailbox: Mailbox; scopes: string[]; nonce: null } {
    const given = params.get('refresh_token');
    if (!given) throw missing('refresh_token');
    const invalid = (number: number, message: string) => new SignInError(number, 'invalid_grant', message);
    const token = this.#refreshTokens.get(given);
    if (!token || !this.#allowedAt(tenant).includes(token.mailbox)) throw invalid(70000, "The provided value for the input parameter 'refresh_token' is not valid.");
    if (token.revoked) {
      throw token.mailbox.kind === 'personal'
        ? invalid(70000, 'The user could not be authenticated as the grant is expired. The user must sign in again.')
        : invalid(50173, 'The provided grant has expired due to it being revoked, a fresh auth token is needed. The user might have changed or reset their password.');
    }
    if (Date.now() - token.createdAt > REFRESH_DAYS * 86_400_000) throw invalid(700082, 'The refresh token has expired due to inactivity.');
    return { mailbox: token.mailbox, scopes: token.scopes, nonce: null };
  }

  #grant(tenant: string, mailbox: Mailbox, asked: string[], all: string[], nonce: string | null) {
    const graph = asked.filter(scope => !SIGN_IN_SCOPES.includes(scope));
    const access = accessTokenText(mailbox, this.clientId, graph);
    this.#accessTokens.set(access, { mailbox, scopes: new Set(graph.map(scope => scope.toLowerCase())), expiresAt: Date.now() + TOKEN_SECONDS * 1000 });
    const answer: Record<string, string | number> = {
      token_type: 'Bearer',
      // Microsoft's own samples show both spellings, so an app has to understand both.
      scope: [...asked.filter(scope => SIGN_IN_SCOPES.includes(scope) && scope !== 'offline_access'), ...graph.map(scope => (mailbox.kind === 'personal' ? `${GRAPH}${scope}` : scope))].join(' '),
      expires_in: TOKEN_SECONDS, ext_expires_in: TOKEN_SECONDS, access_token: access,
    };
    if (all.includes('offline_access')) {
      const refresh = refreshTokenText(mailbox);
      this.#refreshTokens.set(refresh, { mailbox, tenant, scopes: all, createdAt: Date.now(), revoked: false });
      answer.refresh_token = refresh;
    }
    if (asked.includes('openid')) answer.id_token = idToken(mailbox, this.clientId, asked, nonce);
    return answer;
  }

  expireAccessTokens(mailbox: Mailbox): void {
    for (const token of this.#accessTokens.values()) if (token.mailbox === mailbox) token.expiresAt = 0;
  }

  revoke(mailbox: Mailbox): void {
    for (const token of this.#refreshTokens.values()) if (token.mailbox === mailbox) token.revoked = true;
  }
}
