// The front door of Graph: who is calling, how many at once, planned failures, and batches.
import { randomUUID } from 'node:crypto';
import { badRequest, errorBody, GraphError } from './errors.ts';
import { answerMe } from './mail.ts';
import type { GraphAnswer, GraphCall } from './mail.ts';
import { readPrefer } from './odata.ts';
import type { Json } from './shapes.ts';
import type { AccessToken } from './tokens.ts';
import type { SeenRequest } from './types.ts';

const AT_ONCE = 4;
const BATCH_LIMIT = 20;
const JSON_TYPE = 'application/json;odata.metadata=minimal;odata.streaming=true;IEEE754Compatible=false;charset=utf-8';

export interface GraphWorld {
  origin: string;
  delay: number;
  accessTokens: Map<string, AccessToken>;
  requests: SeenRequest[];
}

/** `/v1.0/me/mailfolders('AAMk...')/messages/delta` in pieces. Names in any case, ids as they are. */
function pathPieces(pathname: string): string[] {
  try {
    return pathname.split('/').slice(2).filter(Boolean).flatMap(piece => {
      const [, name, key] = /^([^(]+)\('(.*)'\)$/.exec(decodeURIComponent(piece)) ?? [];
      return name === undefined ? [decodeURIComponent(piece).replace(/\(\)$/, '').replace(/^microsoft\.graph\./i, '')] : [name, key!];
    }).map((piece, index) => (index === 0 || index === 1 || /^(messages|delta|attachments|childfolders)$/i.test(piece) ? piece.toLowerCase() : piece));
  } catch {
    throw badRequest('The request URI is not valid.');
  }
}

function whoIsCalling(world: GraphWorld, authorization: string | undefined): AccessToken {
  const refuse = (message: string) => new GraphError(401, 'InvalidAuthenticationToken', message, {
    'WWW-Authenticate': 'Bearer realm="", authorization_uri="https://login.microsoftonline.com/common/oauth2/authorize", client_id="00000003-0000-0000-c000-000000000000"',
  });
  const given = /^Bearer +(\S+)$/i.exec(authorization ?? '')?.[1];
  if (!given) throw refuse('Access token is empty.');
  const token = world.accessTokens.get(given);
  if (!token) throw refuse('IDX14100: JWT is not well formed, there are no dots (.).');
  if (token.expiresAt <= Date.now()) throw refuse('Lifetime validation failed, the token is expired.');
  return token;
}

/** The address as it was meant: /v1.0/me/messages?$select=id,subject and not %24select=id%2Csubject. */
export function readable({ pathname, search }: URL): string {
  try {
    return decodeURIComponent(pathname) + decodeURIComponent(search.replace(/\+/g, ' '));
  } catch {
    return pathname + search;
  }
}

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** One call, on its own or as part of a batch. */
async function answerOne(world: GraphWorld, call: GraphCall): Promise<GraphAnswer> {
  const seen: SeenRequest = {
    method: call.method, path: readable(call.url), mailbox: null, status: 0,
    prefer: (call.headers.prefer ?? '').split(',').map(one => one.trim()).filter(Boolean),
  };
  world.requests.push(seen);
  let answer: GraphAnswer;
  try {
    const { mailbox, scopes } = whoIsCalling(world, call.headers.authorization);
    seen.mailbox = mailbox.email;
    mailbox.calls += 1;
    mailbox.busiest = Math.max(mailbox.busiest, mailbox.calls);
    try {
      if (mailbox.calls > AT_ONCE) {
        throw new GraphError(429, 'ApplicationThrottled', 'Application is over its MailboxConcurrency limit.', { 'Retry-After': '1' });
      }
      try {
        // The work is done first and the waiting after, so an answer can be out of date when it arrives.
        const failure = mailbox.failures[0];
        if (failure) {
          failure.times -= 1;
          if (failure.times < 1) mailbox.failures.shift();
          throw plannedFailure(failure.status, failure.retryAfter);
        }
        answer = answerMe({ mailbox, scopes, call, prefer: readPrefer(call.headers.prefer), origin: world.origin }, pathPieces(call.url.pathname));
      } finally {
        if (world.delay > 0) await pause(world.delay);
      }
    } finally {
      mailbox.calls -= 1;
    }
  } catch (error) {
    answer = refusal(error, call);
  }
  seen.status = answer.status;
  return finish(answer);
}

/** Without retryAfter there is no Retry-After header, which happens for real too. */
function plannedFailure(status: number, retryAfter: number | undefined): GraphError {
  const [code, message] = {
    429: ['TooManyRequests', 'Please retry again later.'],
    500: ['InternalServerError', 'An internal server error occurred. The operation failed.'],
    502: ['BadGateway', 'The server returned an invalid response.'],
    503: ['ServiceUnavailable', 'The service is temporarily unavailable. Please try again later.'],
    504: ['GatewayTimeout', 'The server did not answer in time.'],
  }[status] ?? ['UnknownError', ''];
  return new GraphError(status, code!, message!, retryAfter === undefined ? {} : { 'Retry-After': String(retryAfter) });
}

function refusal(error: unknown, call: GraphCall): GraphAnswer {
  if (!(error instanceof GraphError)) {
    console.error('The pretend Microsoft tripped over its own feet:', error);
    return { status: 500, json: errorBody(new GraphError(500, 'PretendMicrosoftIsBroken', String(error))) };
  }
  return { status: error.status, headers: { 'Content-Type': 'application/json', ...error.headers }, json: errorBody(error, call.headers['client-request-id']) };
}

function finish(answer: GraphAnswer): GraphAnswer {
  const headers: Record<string, string> = { 'Cache-Control': 'private', ...answer.headers };
  if (answer.json) {
    headers['Content-Type'] ??= JSON_TYPE;
    headers['OData-Version'] = '4.0';
  }
  return { ...answer, headers };
}

export async function answerGraph(world: GraphWorld, call: GraphCall): Promise<GraphAnswer> {
  const requestId = randomUUID();
  const isBatch = /^\/v1\.0\/(\$|%24)batch$/i.test(call.url.pathname);
  const answer = isBatch ? await answerBatch(world, call) : await answerOne(world, call);
  return { ...answer, headers: { ...answer.headers, 'request-id': requestId, 'client-request-id': call.headers['client-request-id'] ?? requestId } };
}

interface Part { id: string; method: string; url: string; headers: Record<string, string>; body?: unknown; dependsOn: string[] }

function readParts({ headers, body }: GraphCall): Part[] {
  let json: unknown;
  if (/^application\/json\s*(;|$)/i.test(headers['content-type'] ?? '')) {
    try { json = JSON.parse(body.toString('utf8')); } catch { /* told below */ }
  }
  const requests = (json as Json | undefined)?.requests;
  if (!Array.isArray(requests)) throw badRequest('Invalid batch payload format.');
  if (requests.length > BATCH_LIMIT) throw badRequest(`Number of batched request steps exceeds the maximum value of ${BATCH_LIMIT}.`, 'MaximumValueExceeded');
  const ids = new Set<string>();
  const parts = requests.map((part: Partial<Record<keyof Part, unknown>> | null): Part => {
    const { id, method, url, headers: own, body: inside, dependsOn } = part ?? {};
    if (typeof id !== 'string' || !id || typeof method !== 'string' || typeof url !== 'string' || !url) {
      throw badRequest('Invalid batch payload format. Every request needs an id, a method and a url.');
    }
    if (ids.has(id.toLowerCase())) throw badRequest(`Request Id ${id} has already been used. Ids must be unique within a batch.`);
    ids.add(id.toLowerCase());
    if (/^[a-z]+:|^\/\//i.test(url)) throw badRequest('The url of a request in a batch must be relative.');
    const ownHeaders = Object.fromEntries(Object.entries((own ?? {}) as Record<string, unknown>).map(([name, value]) => [name.toLowerCase(), String(value)]));
    if (/^(post|patch|put)$/i.test(method) && !ownHeaders['content-type']) {
      throw badRequest('Write requests (excluding DELETE) must contain the Content-Type header declaration.');
    }
    if (inside !== undefined && !ownHeaders['content-type']) throw badRequest('A request with a body must contain the Content-Type header declaration.');
    if (/^(post|patch|put)$/i.test(method) && inside === undefined) throw badRequest('Write requests (excluding DELETE) must contain a body. It can be an empty object.');
    if (dependsOn != null && !Array.isArray(dependsOn)) throw badRequest('Invalid batch payload format. dependsOn must be a list of ids.');
    return { id, method: method.toUpperCase(), url, headers: ownHeaders, body: inside, dependsOn: ((dependsOn ?? []) as string[]).map(one => String(one).toLowerCase()) };
  });
  if (parts.some(part => part.dependsOn.some(id => !ids.has(id)))) throw badRequest('Invalid batch payload format. dependsOn names a request that is not there.');
  const free = new Set<string>();
  for (let left = parts; left.length;) {
    const next = left.filter(part => part.dependsOn.some(id => !free.has(id)));
    if (next.length === left.length) throw badRequest('Invalid batch payload format. dependsOn goes round in circles.');
    for (const part of left) if (!next.includes(part)) free.add(part.id.toLowerCase());
    left = next;
  }
  return parts;
}

async function answerBatch(world: GraphWorld, call: GraphCall): Promise<GraphAnswer> {
  const seen: SeenRequest = { method: call.method, path: call.url.pathname, mailbox: null, status: 200, prefer: [] };
  world.requests.push(seen);
  try {
    seen.mailbox = whoIsCalling(world, call.headers.authorization).mailbox.email;
    if (call.method !== 'POST') throw new GraphError(405, 'Request_BadRequest', 'Specified HTTP method is not allowed for the request target.');
    const waiting = readParts(call);
    const done = new Map<string, { id: string } & GraphAnswer>();

    // Four at a time. A part waits for the ones it depends on, and is not tried when one of them failed.
    const work = async () => {
      for (;;) {
        const index = waiting.findIndex(part => part.dependsOn.every(id => done.has(id)));
        if (index < 0) {
          if (!waiting.length) return;
          await pause(1);
          continue;
        }
        const [part] = waiting.splice(index, 1) as [Part];
        const failed = part.dependsOn.some(id => done.get(id)!.status >= 400);
        const answer = failed
          ? finish(refusal(new GraphError(424, 'FailedDependency', 'A request this one depends on failed.'), call))
          : await answerOne(world, partCall(world, call, part));
        done.set(part.id.toLowerCase(), { ...answer, id: part.id });
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));

    // No order is promised, so the last one asked comes first.
    const responses = [...done.values()].reverse().map(({ id, status, headers, json, bytes }) => ({
      id, status, headers, ...(json ? { body: json } : bytes ? { body: bytes.toString('base64') } : {}),
    }));
    return finish({ status: 200, json: { responses } });
  } catch (error) {
    const answer = finish(refusal(error, call));
    seen.status = answer.status;
    return answer;
  }
}

/** Only the sign-in is shared by the whole batch. Prefer and the rest belong to each part. */
function partCall(world: GraphWorld, call: GraphCall, part: Part): GraphCall {
  const isJson = /^application\/json/i.test(part.headers['content-type'] ?? '');
  const body = part.body === undefined ? Buffer.alloc(0)
    : isJson ? Buffer.from(JSON.stringify(part.body))
      : Buffer.from(String(part.body), 'base64');
  return {
    method: part.method,
    url: new URL(`${world.origin}/v1.0/${part.url.replace(/^\//, '')}`),
    headers: { ...part.headers, authorization: call.headers.authorization },
    body,
  };
}
