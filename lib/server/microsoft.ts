// Microsoft's sign-in service: the address of its page, swapping codes and refresh tokens, and reading who
// came back. Written from its documents "OAuth 2.0 authorization code flow", "ID token claims reference"
// and "Authentication and authorization error codes".

import { equal } from './crypto.ts';
import { env } from './env.ts';
import { isUuid } from './text.ts';

const SCOPES = 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send';
const ISSUER = 'https://login.microsoftonline.com'; // how Microsoft signs its ID tokens

export interface Tokens {
  access: string;
  refresh: string;
  until: number; // when the access token stops working (Date.now() time)
}

/** Why Microsoft said no, as far as it makes a difference here. */
export type Reason =
  | 'grant' // the code or the refresh token is no good, or no longer
  | 'person' // it wants the person there, for example for a text message code
  | 'admin' // an IT admin has to do something first
  | 'secret' // the site's client secret is wrong or has run out
  | 'app' // something else about the site's own app at Microsoft is wrong
  | 'cancelled'
  | 'busy'
  | 'other';

/** Carries Microsoft's error numbers and nothing else: its sentences can have names and addresses in them. */
export class MicrosoftRefusal extends Error {
  readonly reason: Reason;
  constructor(reason: Reason, numbers: number[] = []) {
    super(`Microsoft said no: ${reason}${numbers.length ? ` (${numbers.join(', ')})` : ''}`);
    this.reason = reason;
  }
}

/** The page where the owner of a mailbox signs in and says yes. */
export function signInPage(trip: { state: string; nonce: string; challenge: string; redirectUri: string; mailbox?: string }): string {
  const { loginBase, clientId } = env();
  const page = new URL(`${loginBase}/common/oauth2/v2.0/authorize`);
  page.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    response_mode: 'query',
    redirect_uri: trip.redirectUri,
    scope: SCOPES,
    state: trip.state,
    nonce: trip.nonce,
    code_challenge: trip.challenge,
    code_challenge_method: 'S256',
    // One or the other. Microsoft's own library warns that it refuses the list of accounts together with
    // the name of one ("AAD will throw if prompt=select_account is passed with an account hint").
    ...(trip.mailbox ? { login_hint: trip.mailbox } : { prompt: 'select_account' }),
  }).toString();
  return page.href;
}

export async function swapCode(code: string, verifier: string, redirectUri: string): Promise<Tokens & { idToken: string }> {
  const answer = await askForTokens({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri });
  if (!answer.refresh_token || !answer.id_token) throw new MicrosoftRefusal('other');
  return { ...readTokens(answer, answer.refresh_token), idToken: answer.id_token };
}

/** The old refresh token stays good, but a new one lives longer: always keep the newest. */
export async function refreshTokens(refresh: string): Promise<Tokens> {
  return readTokens(await askForTokens({ grant_type: 'refresh_token', refresh_token: refresh }), refresh);
}

interface TokenAnswer {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number | string;
}

function readTokens(answer: TokenAnswer, refresh: string): Tokens {
  const seconds = Number(answer.expires_in) || 3600;
  return { access: answer.access_token, refresh: answer.refresh_token || refresh, until: Date.now() + seconds * 1000 };
}

async function askForTokens(form: Record<string, string>): Promise<TokenAnswer> {
  const { loginBase, clientId, clientSecret } = env();
  let status = 0;
  let answer: Record<string, unknown> | null = null;
  try {
    const response = await fetch(`${loginBase}/common/oauth2/v2.0/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, scope: SCOPES, ...form }),
      redirect: 'error', // the secret goes to Microsoft and nowhere else
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    answer = (await response.json()) as Record<string, unknown> | null;
  } catch {
    // No answer, too slow, or a page instead of an answer. The error itself could quote what was sent.
  }
  if (status === 200 && typeof answer?.access_token === 'string' && answer.access_token) return answer as unknown as TokenAnswer;
  if (status === 429 || status === 503) throw new MicrosoftRefusal('busy');
  // Only a clear no counts as one. When Microsoft itself is in trouble, whatever it says is not about us.
  if (status < 400 || status >= 500) throw new MicrosoftRefusal('other');
  throw refusal(answer?.error, answer?.error_description, answer?.error_codes);
}

// Numbers for "an IT admin is in the way". Microsoft says numbers can change over time, so they only make
// the message more exact: without them it falls back on the name of the error.
const ADMIN = new Set([
  65001, 90093, 90094, 90095, 900941, 900981, // an admin has to agree to this site
  50105, 1000031, 650052, // the organisation has not given this person the app, or the service
  53000, 53001, 53002, 53003, 530032, // the organisation's rules about devices, places and apps
  50002, 500021, 500022, 500212, // the organisation only lets its people into certain places
]);

const NAMES: Record<string, Reason> = {
  invalid_grant: 'grant',
  interaction_required: 'person',
  login_required: 'person',
  consent_required: 'admin', // the person was just asked, so it wasn't theirs to give
  access_denied: 'cancelled',
  invalid_client: 'secret',
  unauthorized_client: 'app',
  invalid_request: 'app',
  invalid_scope: 'app',
  invalid_resource: 'app',
  unsupported_response_type: 'app',
  unsupported_grant_type: 'app',
  temporarily_unavailable: 'busy',
};

/** Reads an error from the token address, or from the address the person came back to. */
export function refusal(error: unknown, description: unknown, codes?: unknown): MicrosoftRefusal {
  const given = Array.isArray(codes) ? codes.map(Number) : [];
  const written = [...String(description ?? '').matchAll(/AADSTS(\d{4,8})\b/g)].map((match) => Number(match[1]));
  const numbers = [...new Set([...given, ...written])].filter(Number.isSafeInteger).slice(0, 5);
  if (numbers.some((number) => ADMIN.has(number))) return new MicrosoftRefusal('admin', numbers);
  const name = String(error ?? '');
  return new MicrosoftRefusal(Object.hasOwn(NAMES, name) ? NAMES[name]! : 'other', numbers);
}

export interface Identity {
  key: string; // the same for the same mailbox, always. An email address isn't: another organisation can fake one
  personal: boolean; // Outlook.com, Hotmail or Live, not work or school
  emails: string[]; // what the token says, only good for showing
}

const PERSONAL = '9188040d-6c67-4c5b-b112-36a304b66dad'; // the "organisation" of all personal accounts

/** Who signed in, or null when this token is not for us, not for this trip, or too old. It came straight
 *  from Microsoft over a checked connection, so its signature has nothing to add. */
export function readIdToken(token: string, nonce: string): Identity | null {
  const claims = decode(token);
  if (!claims) return null;
  const { clientId } = env();
  const { tid, oid } = claims;
  if (!isUuid(tid) || !isUuid(oid)) return null;
  if (String(claims.aud).toLowerCase() !== clientId.toLowerCase()) return null;
  if (claims.iss !== `${ISSUER}/${tid}/v2.0`) return null;
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now()) return null;
  if (typeof claims.nonce !== 'string' || !equal(claims.nonce, nonce)) return null;
  return {
    key: `${tid}.${oid}`.toLowerCase(),
    personal: tid.toLowerCase() === PERSONAL,
    emails: [claims.email, claims.preferred_username].filter((email) => typeof email === 'string'),
  };
}

function decode(token: string): Record<string, unknown> | null {
  try {
    const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
