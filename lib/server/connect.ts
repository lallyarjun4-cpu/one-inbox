// Connecting an Outlook mailbox. The only way in is Microsoft's own page, where the owner of the mailbox
// signs in and says yes. On purpose there is no other: nothing here takes a mailbox password, a token from
// somewhere else or a list of accounts.

import { setTimeout as pause } from 'node:timers/promises';
import type { SignInProblem } from '../types.ts';
import { connectMailbox, ownAccount, type Mailbox } from './accounts.ts';
import { env } from './env.ts';
import { Problem } from './http.ts';
import { MicrosoftRefusal, readIdToken, refusal, signInPage, swapCode, type Identity, type Reason } from './microsoft.ts';
import { currentPerson, requirePerson } from './session.ts';
import { settingProblem } from './settings.ts';
import { oneLine } from './text.ts';
import { endTrip, redirectUri, startTrip, Stopped, travel } from './trip.ts';

const PROBLEMS: Record<Reason, SignInProblem> = {
  grant: 'expired',
  person: 'microsoft',
  admin: 'approval',
  secret: 'setup',
  app: 'setup',
  cancelled: 'cancelled',
  busy: 'microsoft',
  other: 'microsoft',
};

export function leaveForMicrosoft(request: Request): Promise<Response> {
  return travel('microsoft', async (cookies) => {
    if (settingProblem('MICROSOFT_CLIENT_ID') || settingProblem('MICROSOFT_CLIENT_SECRET') || settingProblem('APP_SECRET')) {
      throw new Stopped('setup', 'a setting for connecting mailboxes is missing or wrong');
    }
    const person = await requirePerson(request).catch(orElse('signed-out', null));
    if (!person) throw new Stopped('expired', 'nobody is logged in');
    // Signing in again to a mailbox that isn't theirs, or not any more: the front page shows what they have.
    const asked = new URL(request.url).searchParams.get('account');
    const account = asked ? await ownAccount(person, asked).catch(orElse('not-found', null)) : null;
    if (asked && !account) return '/';
    const trip = startTrip(request, 'microsoft', cookies, person);
    return signInPage({ ...trip, redirectUri: redirectUri(request, 'microsoft'), mailbox: account?.email });
  });
}

export function backFromMicrosoft(request: Request): Promise<Response> {
  return travel('microsoft', async (cookies) => {
    const trip = endTrip(request, 'microsoft', cookies);
    const person = await currentPerson(request);
    // Whoever comes back has to be who left, or a mailbox could end up in the wrong person's inbox.
    if (!trip || !person || trip.person !== person) throw new Stopped('expired', 'no such trip for this person');
    const answer = new URL(request.url).searchParams;
    const code = answer.get('code');
    try {
      if (!code || answer.has('error')) throw refusal(answer.get('error'), answer.get('error_description'));
      const tokens = await swapCode(code, trip.verifier, redirectUri(request, 'microsoft'));
      const identity = readIdToken(tokens.idToken, trip.nonce);
      if (!identity) throw new Stopped('microsoft', 'the ID token was not for this site or this trip');
      const mailbox = await lookInside(tokens.access, identity);
      const id = await connectMailbox(person, mailbox, { access: tokens.access, refresh: tokens.refresh, until: tokens.until });
      if (!id) throw new Stopped('taken', 'connected to somebody else');
      return `/?added=${id}`;
    } catch (error) {
      throw error instanceof MicrosoftRefusal ? new Stopped(PROBLEMS[error.reason], error.message) : error;
    }
  });
}

function orElse<T>(code: Problem['code'], value: T) {
  return (error: unknown): T => {
    if (error instanceof Problem && error.code === code) return value;
    throw error;
  };
}

/** Is there really a mailbox behind this Microsoft account, and what is it called? */
async function lookInside(access: string, identity: Identity): Promise<Mailbox> {
  const [profile, inbox] = await Promise.all([
    read(access, '/me?$select=mail,userPrincipalName'),
    read(access, '/me/mailFolders/inbox?$select=id,totalItemCount'),
  ]);
  if (inbox.status !== 200) throw closed(inbox, profile.status === 200, identity.personal);
  // `mail` is the address people know. An account without one is called by the name it signs in with.
  const names = [profile.value?.mail, profile.value?.userPrincipalName, ...identity.emails].map((name) => oneLine(String(name ?? ''), 320));
  const email = names.find((name) => name.includes('@')) ?? names.find(Boolean) ?? 'Outlook';
  const total = inbox.value?.totalItemCount;
  return { key: identity.key, email: email.toLowerCase(), total: Number.isSafeInteger(total) ? total : null };
}

// Microsoft's documents don't list what an account without a mailbox gets. These are the names it is known by.
const NO_MAILBOX = ['MailboxNotEnabledForRESTAPI', 'MailboxNotSupportedForRESTAPI', 'ErrorNonExistentMailbox', 'OrganizationFromTenantGuidNotFound'];

function closed(inbox: GraphAnswer, knowsThem: boolean, personal: boolean): Stopped {
  const why = `the inbox answered ${inbox.status}`;
  if (inbox.status === 404 || inbox.reasons.some((reason) => NO_MAILBOX.includes(reason))) return new Stopped('no-mailbox', why);
  // At work a 403 is the organisation's own rule about apps (or no licence for Outlook): one for the IT admin.
  if (inbox.status === 403) return new Stopped(personal ? 'no-mailbox' : 'approval', why);
  // The same token is good for the profile but not for the mail.
  if (inbox.status === 401 && knowsThem) return new Stopped('no-mailbox', why);
  return new Stopped('microsoft', why);
}

interface GraphAnswer {
  status: number; // 0: no answer
  value: any;
  reasons: string[]; // Microsoft's own names for what is wrong
}

/** Tries once more when Outlook only stumbled, so the person doesn't have to make the whole trip again. */
async function read(access: string, path: string): Promise<GraphAnswer> {
  const answer = await readOnce(access, path);
  if (answer.status !== 0 && answer.status !== 429 && answer.status < 500) return answer;
  await pause(1_000);
  return readOnce(access, path);
}

async function readOnce(access: string, path: string): Promise<GraphAnswer> {
  try {
    const response = await fetch(`${env().graphBase}/v1.0${path}`, {
      headers: { authorization: `Bearer ${access}`, accept: 'application/json' },
      redirect: 'error', // the token goes to Microsoft and nowhere else
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const value = await response.json().catch(() => null);
    const reasons: string[] = [];
    let error = value?.error;
    for (let depth = 0; error && depth < 10; depth++) {
      if (typeof error.code === 'string') reasons.push(error.code);
      error = error.innerError ?? error.innererror;
    }
    return { status: response.status, value, reasons };
  } catch {
    return { status: 0, value: null, reasons: [] };
  }
}
