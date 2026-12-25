// Calls to Outlook (Microsoft Graph) for one mailbox: the right token, the pace Microsoft asks for, and a
// plain sentence when something goes wrong. Never logs a token or anything from an email.

import { setTimeout as pause } from 'node:timers/promises';
import type { ErrorCode } from '../types.ts';
import { env } from './env.ts';
import { Problem } from './http.ts';
import { paceOf, takeTurn } from './pace.ts';
import { accessToken } from './tokens.ts';

/** Without this an email gets a new id whenever it moves. It has to be sent with every single request. */
const SAME_IDS = 'IdType="ImmutableId"';
const LONGEST_ANSWER = 20_000;
const LONGEST_FILE = 5 * 60_000;
const READ_AHEAD = 8 * 1024 * 1024;

/** Outlook said no, or nothing at all. */
export class OutlookProblem extends Problem {
  readonly status: number; // 0: no answer
  readonly reasons: string[]; // Microsoft's own names for it, such as 'ErrorItemNotFound'
  readonly wait: number | null; // milliseconds Microsoft asked us to wait
  readonly what: string; // what happened, without the advice

  constructor(status: number, reasons: string[] = [], wait: number | null = null) {
    const [code, what, advice] = explain(status, reasons);
    super(code, advice ? `${what} ${advice}` : what);
    this.status = status;
    this.reasons = reasons;
    this.wait = wait;
    this.what = what;
  }
}

function explain(status: number, reasons: string[]): [ErrorCode, string, string?] {
  const again = 'Try again in a minute.';
  if ((status === 403 || status === 404) && reasons.some((reason) => reason.startsWith('Mailbox'))) {
    return ['microsoft', 'Outlook says this mailbox is not open to apps like this one.'];
  }
  if (reasons.includes('ErrorQuotaExceeded') || status === 507) {
    return ['microsoft', 'This mailbox is full.', 'Make some room in Outlook, then try again.'];
  }
  if (status === 401) return ['reconnect', 'Microsoft wants you to sign in to this mailbox again.'];
  if (status === 403) return ['microsoft', 'Outlook did not allow that.'];
  if (status === 404) return ['not-found', 'This email is no longer in Outlook.'];
  if (status === 429 || status === 503) return ['busy', 'Outlook asked us to slow down.', again];
  if (status === 0) return ['microsoft', 'Outlook could not be reached.', again];
  return ['microsoft', 'Outlook is not answering properly right now.', again];
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  prefer?: string;
  /** Give up at this moment (Date.now() time), waiting included. */
  until?: number;
  /** For what must not happen twice: only sent again after a clear "too many", which means nothing was done. */
  once?: boolean;
}

export interface BatchRequest {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  body?: unknown;
  prefer?: string;
}

export interface BatchAnswer {
  value: any;
  problem: OutlookProblem | null;
}

export type Outlook = ReturnType<typeof graph>;

/** Paths start with a slash. A whole address is a link Outlook gave us earlier. */
export function graph(accountId: string) {
  return {
    async call<T = any>(path: string, options: Options = {}): Promise<T> {
      return (await ask(accountId, path, options)).value as T;
    },
    /** At most 20 requests in one go. The answers come in the same order. */
    batch: (requests: BatchRequest[], until?: number) => batch(accountId, requests, until),
    /** A file, passed on while it is still coming in. */
    async file(path: string): Promise<Response> {
      return (await ask(accountId, path, {}, true)).value as Response;
    },
  };
}

/** The way Microsoft writes ids in addresses: only what would break the address is replaced. */
export function idInPath(id: string): string {
  return encodeURIComponent(id).replaceAll('%3D', '=');
}

interface Answer {
  status: number;
  value?: unknown;
  reasons: string[];
  wait: number | null;
}

async function ask(
  accountId: string,
  path: string,
  options: Options,
  asFile = false,
  refused?: string, // a token Outlook has just turned down
): Promise<{ value: unknown; token: string }> {
  const url = address(path);
  const until = options.until ?? Date.now() + 30_000;
  let mayRefresh = !refused;
  for (let tries = 1; ; tries++) {
    const token = await accessToken(accountId, refused);
    const answer = await attempt(accountId, url, options, asFile, token, until);
    const { status, reasons } = answer;
    if (status >= 200 && status < 300) return { value: answer.value, token };

    if (status === 401 && mayRefresh) {
      mayRefresh = false;
      refused = token;
      continue;
    }
    const asked = status === 429 || status === 503;
    const wait = asked ? (answer.wait ?? 1000 * 2 ** tries) : 1000;
    if (asked) slowDown(accountId, wait);
    const unclear = status === 0 || status >= 500;
    const again = unclear && options.once ? false : asked ? tries < 4 : unclear && tries < 2;
    if (!again || Date.now() + wait > until) throw new OutlookProblem(status, reasons, asked ? wait : null);
    if (!asked) await pause(wait);
  }
}

async function attempt(
  accountId: string,
  url: string,
  options: Options,
  asFile: boolean,
  token: string,
  until: number,
): Promise<Answer> {
  const { method = 'GET', body, prefer } = options;
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    prefer: prefer ? `${SAME_IDS}, ${prefer}` : SAME_IDS,
    accept: asFile ? '*/*' : 'application/json',
  };
  if (body !== undefined) headers['content-type'] = 'application/json';
  // Unpacking a file on the way through would make its given length wrong.
  if (asFile) headers['accept-encoding'] = 'identity';

  // Outlook works on four requests of a batch at a time, so a batch fills all the places there are.
  const inside = (body as { requests?: unknown[] } | undefined)?.requests?.length ?? 1;
  const pace = paceOf(accountId);
  const finish = await takeTurn(pace, inside, until);
  if (!finish) return { status: 0, reasons: [], wait: null };
  const quiet = pace.quietUntil - Date.now();
  if (quiet > 0) {
    if (Date.now() + quiet > until) {
      finish();
      return { status: 429, reasons: [], wait: quiet };
    }
    await pause(quiet);
  }
  const stop = new AbortController();
  let timer = setTimeout(() => stop.abort(), Math.max(1, Math.min(LONGEST_ANSWER, until - Date.now())));
  const done = () => {
    clearTimeout(timer);
    finish();
  };
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', // the token goes to Microsoft and nowhere else
      cache: 'no-store',
      signal: stop.signal,
    });
    if (response.ok && asFile) {
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), LONGEST_FILE);
      timer.unref();
      return { status: response.status, value: passOn(response, done), reasons: [], wait: null };
    }
    const text = await response.text();
    done();
    const value = parse(text);
    // Half an answer is no answer.
    if (response.ok && text && value === undefined) return { status: 0, reasons: [], wait: null };
    return { status: response.status, value, reasons: reasonsIn(value), wait: waitIn(response.headers.get('retry-after')) };
  } catch {
    done(); // cut off, or too slow
    return { status: 0, reasons: [], wait: null };
  }
}

// The error of a failed parse quotes a piece of the text, which can be somebody's mail. It goes no further.
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function batch(accountId: string, requests: BatchRequest[], until = Date.now() + 40_000): Promise<BatchAnswer[]> {
  const answers = requests.map((): BatchAnswer => ({ value: undefined, problem: new OutlookProblem(0) }));
  let left = requests.map((_, index) => index);
  let refused: string | undefined;
  for (let tries = 1; left.length && tries <= 3; tries++) {
    const body = {
      requests: left.map((index) => {
        const { method, path, body, prefer } = requests[index]!;
        const headers = {
          Prefer: prefer ? `${SAME_IDS}, ${prefer}` : SAME_IDS,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        };
        return { id: String(index + 1), method, url: path, headers, body };
      }),
    };
    let sent: Awaited<ReturnType<typeof ask>>;
    try {
      sent = await ask(accountId, '/$batch', { method: 'POST', body, until }, false, refused);
    } catch (error) {
      // What went through the first time is done, whatever happens to the rest.
      if (tries > 1 && error instanceof Problem) break;
      throw error;
    }
    const { value, token } = sent;
    const responses = new Map<string, any>();
    for (const one of (value as { responses?: any[] })?.responses ?? []) responses.set(String(one?.id), one);

    let wait = 0;
    const again: number[] = [];
    for (const index of left) {
      const response = responses.get(String(index + 1));
      const status = Number(response?.status ?? 0);
      if (status >= 200 && status < 300) {
        answers[index] = { value: response.body, problem: null };
        continue;
      }
      const asked = status === 429 || status === 503;
      const said = Object.entries(response?.headers ?? {}).find(([name]) => name.toLowerCase() === 'retry-after');
      const hold = asked ? (waitIn(said?.[1]) ?? 1000 * 2 ** tries) : 1000;
      if (asked) slowDown(accountId, hold);
      answers[index] = { value: undefined, problem: new OutlookProblem(status, reasonsIn(response?.body), asked ? hold : null) };
      if (status === 401 ? refused === undefined : asked || status === 0 || status >= 500) {
        again.push(index);
        if (status !== 401) wait = Math.max(wait, hold);
      }
    }
    left = again;
    if (left.some((index) => answers[index]!.problem!.status === 401)) refused = token;
    if (!left.length || Date.now() + wait > until) break;
    if (tries < 3) await pause(wait);
  }
  return answers;
}

function address(path: string): string {
  const { graphBase } = env();
  if (path.startsWith('/')) return `${graphBase}/v1.0${path}`;
  const link = URL.canParse(path) ? new URL(path) : null;
  // Reads like a link Outlook has forgotten: the only thing to do is start again from the top.
  if (link?.origin !== graphBase || !link.pathname.startsWith('/v1.0/')) throw new OutlookProblem(410);
  return path;
}

// "Loop through all the nested error codes that are available and use the most detailed one."
function reasonsIn(body: unknown): string[] {
  const reasons: string[] = [];
  let error = (body as any)?.error;
  for (let depth = 0; error && depth < 10; depth++) {
    if (typeof error.code === 'string' && error.code) reasons.push(error.code);
    error = error.innerError ?? error.innererror;
  }
  return reasons;
}

/** Retry-After in milliseconds. It can be a number of seconds or a time. */
function waitIn(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const seconds = Number(value);
  const milliseconds = Number.isNaN(seconds) ? Date.parse(String(value)) - Date.now() : seconds * 1000;
  return Number.isNaN(milliseconds) ? null : Math.max(250, milliseconds);
}

/** Nothing for this mailbox until then: calling too soon only makes the wait longer. */
function slowDown(accountId: string, wait: number): void {
  const pace = paceOf(accountId);
  pace.quietUntil = Math.max(pace.quietUntil, Date.now() + wait);
}

/** The same answer, but we hear when it has been passed on, or when the person has stopped waiting for it. */
function passOn(response: Response, done: () => void): Response {
  const reader = response.body?.getReader();
  if (!reader) done();
  const body = reader && new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const piece = await reader.read();
          if (!piece.done) return controller.enqueue(piece.value);
          done();
          controller.close();
        } catch (error) {
          done();
          controller.error(error);
        }
      },
      async cancel(reason) {
        done();
        await reader.cancel(reason);
      },
    },
    // Most files fit in here, so Outlook is done with them quickly. Otherwise a few people on slow phones
    // would take up all the places there are.
    new ByteLengthQueuingStrategy({ highWaterMark: READ_AHEAD }),
  );
  return new Response(body ?? null, { status: 200, headers: response.headers });
}
