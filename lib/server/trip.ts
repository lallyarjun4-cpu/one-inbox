// A trip to Discord's or Microsoft's page and back. What has to be recognised afterwards waits in a sealed
// cookie in the same browser. Every trip has a cookie of its own, so two tabs don't get in each other's way.

import type { SignInProblem } from '../types.ts';
import { cookieNames, readCookie, writeCookie } from './cookies.ts';
import { equal, hash, randomToken, seal, unseal } from './crypto.ts';
import { siteOrigin } from './http.ts';

type Where = 'discord' | 'microsoft';

interface Trip {
  state: string; // comes back in the address
  nonce: string; // comes back inside Microsoft's ID token
  verifier: string; // proves that whoever swaps the code is who asked for it (PKCE)
  person: string | null; // who left, when they were logged in
  member: string | null; // who pressed "Add email" in Discord, when that is where it started
  next: string | null; // where they go on to, when that isn't the front page. Never taken from the address
  until: number;
}

const SECONDS = 10 * 60;
const MOST = 5; // trips at once. Somebody who keeps going back and forth must not run out of room for cookies

/** The trip ends here, and the front page says why. */
export class Stopped extends Error {
  readonly problem: SignInProblem;
  constructor(problem: SignInProblem, why: string) {
    super(why);
    this.problem = problem;
  }
}

/** Runs one leg of a trip: `work` answers with the address to go to next, and adds the cookies to send
 *  along. Whatever goes wrong, the person ends up on the front page and not on an error in code. */
export async function travel(where: Where, work: (cookies: string[]) => Promise<string>): Promise<Response> {
  const cookies: string[] = [];
  let address: string;
  try {
    address = await work(cookies);
  } catch (error) {
    address = `/?problem=${error instanceof Stopped ? error.problem : where}`;
    note(where, error);
  }
  const headers = new Headers({ location: address, 'cache-control': 'private, no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 303, headers });
}

// Our own words only: what Discord or Microsoft said stays out of the log, just as it stays out of the address.
function note(where: Where, error: unknown): void {
  const { name, message, stack } = error instanceof Error ? error : new Error(String(error));
  if (!(error instanceof Stopped)) {
    console.error(`On the way to or from ${where}: ${name}: ${message}\n${stack?.split('\n').slice(1, 6).join('\n') ?? ''}`);
  } else if (['setup', 'discord', 'microsoft'].includes(error.problem)) {
    console.error(`On the way to or from ${where}: ${message}`);
  }
}

/** The exact address to register at Discord and Microsoft. */
export function redirectUri(request: Request, where: Where): string {
  return `${siteOrigin(request)}/api/auth/${where}/callback`;
}

export function startTrip(request: Request, where: Where, cookies: string[], about: Partial<Pick<Trip, 'person' | 'member' | 'next'>> = {}) {
  const trip: Trip = {
    state: randomToken(),
    nonce: randomToken(),
    verifier: randomToken(),
    person: null,
    member: null,
    next: null,
    ...about,
    until: Date.now() + SECONDS * 1000,
  };
  const old = cookieNames(request, start(where)).slice(0, 1 - MOST);
  cookies.push(...old.map((name) => writeCookie(request, name, '', 0)));
  cookies.push(writeCookie(request, cookieName(where, trip.state), seal(JSON.stringify(trip), purpose(where)), SECONDS));
  // `hash` is SHA-256 written the way PKCE wants it, so it is the challenge that goes with the verifier.
  return { state: trip.state, nonce: trip.nonce, challenge: hash(trip.verifier) };
}

/** The trip this browser is coming back from, once. Null when it took too long or started somewhere else. */
export function endTrip(request: Request, where: Where, cookies: string[]): Trip | null {
  const state = new URL(request.url).searchParams.get('state');
  if (!state) return null;
  const name = cookieName(where, state);
  const sealed = readCookie(request, name);
  if (!sealed) return null;
  cookies.push(writeCookie(request, name, '', 0));
  const text = unseal(sealed, purpose(where));
  const trip = text ? (JSON.parse(text) as Trip) : null;
  return trip && equal(trip.state, state) && trip.until > Date.now() ? trip : null;
}

const start = (where: Where) => `one-inbox-${where}-`;
const cookieName = (where: Where, state: string) => start(where) + hash(state).slice(0, 12);
const purpose = (where: Where) => `trip to ${where}`;
