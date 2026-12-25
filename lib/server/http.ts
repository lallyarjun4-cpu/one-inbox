// What every /api route shares: plain answers, plain errors, and refusing changes sent from other sites.

import type { ApiError, ErrorCode } from '../types.ts';
import { env } from './env.ts';

const STATUS: Record<ErrorCode, number> = {
  'signed-out': 401,
  'bad-request': 400,
  forbidden: 403,
  'not-found': 404,
  reconnect: 409,
  busy: 503,
  microsoft: 502,
  server: 500,
};

/** Something the person should be told. The message is shown to them as it is. */
export class Problem extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export function json(value: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'private, no-store');
  return new Response(JSON.stringify(value), { ...init, headers });
}

/** Wraps a route handler: `export const GET = route(async (request, { id }) => json(...))`. */
export function route<P extends Record<string, string> = Record<string, string>>(
  handler: (request: Request, params: P) => Promise<Response>,
) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') refuseOtherSites(request);
      return await handler(request, await context.params);
    } catch (error) {
      return failure(error);
    }
  };
}

function failure(error: unknown): Response {
  if (error instanceof Problem) {
    const answer: ApiError = { error: { code: error.code, message: error.message } };
    return json(answer, { status: STATUS[error.code] });
  }
  // Only the kind of error and where it happened. Never the values: they can be somebody's mail.
  const { name, message, stack } = error instanceof Error ? error : new Error(String(error));
  console.error(`${name}: ${message}\n${stack?.split('\n').slice(1, 6).join('\n') ?? ''}`);
  const answer: ApiError = { error: { code: 'server', message: 'Something went wrong here. Try again in a minute.' } };
  return json(answer, { status: 500 });
}

/** The address in the browser's address bar. Behind a proxy, request.url can be an inner one. */
export function siteOrigin(request: Request): string {
  const { appUrl } = env();
  if (appUrl) return appUrl;
  const url = new URL(request.url);
  const first = (name: string) => request.headers.get(name)?.split(',')[0]?.trim();
  const host = first('x-forwarded-host') || first('host') || url.host;
  const protocol = first('x-forwarded-proto') || url.protocol.replace(':', '');
  return `${protocol}://${host}`;
}

// Browsers say where a request came from, and other sites can't change that.
function refuseOtherSites(request: Request): void {
  const from = request.headers.get('origin');
  const sameSite = from ? from === siteOrigin(request) : request.headers.get('sec-fetch-site') === 'same-origin';
  if (!sameSite) throw new Problem('forbidden', 'That request came from another website, so it was ignored.');
}

/** The JSON object sent with a request. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 500_000) throw new Problem('bad-request', 'That is too much to send at once.');
  try {
    const value: unknown = text ? JSON.parse(text) : {};
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Falls through to the same answer.
  }
  throw new Problem('bad-request', 'That request could not be read.');
}
