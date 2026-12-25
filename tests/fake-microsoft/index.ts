// A pretend Microsoft for tests: the sign-in service and the Outlook part of Microsoft Graph, written
// from Microsoft's documents. It says no to whatever the real one says no to. Where it cannot do
// something the real one can, it answers 501 and says so, which is never the app's mistake.
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { errorBody, GraphError, notCovered } from './errors.ts';
import { answerGraph, readable } from './graph.ts';
import type { GraphWorld } from './graph.ts';
import { pickerPage, problemPage } from './pages.ts';
import { graphTime } from './shapes.ts';
import { SignIn, SignInError, tokenErrorBody } from './signin.ts';
import { Mailbox } from './store.ts';
import type { Message } from './store.ts';
import { publicKeys } from './tokens.ts';
import type { FakeMicrosoft, SeenRequest, StoredEmail } from './types.ts';

export type * from './types.ts';

export interface FakeMicrosoftOptions {
  port?: number;
  clientId?: string;
  clientSecret?: string;
  /** The redirect addresses registered for the app. Matched exactly, except for the port of localhost and 127.0.0.1. */
  redirectUris?: string[];
  /** Also serve POST /__control, so tests in a browser can use the handle from outside. */
  control?: boolean;
}

export const REDIRECT_URI = 'http://localhost:3000/api/auth/microsoft/callback';
const LARGEST_BODY = 4 * 1024 * 1024;

export async function startFakeMicrosoft(options: FakeMicrosoftOptions = {}): Promise<FakeMicrosoft> {
  const people = new Map<string, Mailbox>();
  const graph: GraphWorld = { origin: '', delay: 0, accessTokens: new Map(), requests: [] };
  const signIn = new SignIn({
    clientId: options.clientId ?? '5b0c1f6e-3d2a-4c8b-9e47-1f2a3b4c5d6e',
    clientSecret: options.clientSecret ?? 'Pr~8Q~only.for-tests_0123456789abcdefghi',
    redirectUris: options.redirectUris ?? [REDIRECT_URI],
    people, accessTokens: graph.accessTokens,
  });

  const server = createServer((request, response) => {
    handle(request, response).catch(error => {
      console.error('The pretend Microsoft tripped over its own feet:', error);
      if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain' });
      response.end(String(error));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', resolve);
  });
  graph.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', graph.origin);
    const body = await readBody(request);
    const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value]));
    const method = request.method ?? 'GET';
    const send = (status: number, extra: Record<string, string>, content: string | Buffer = '') => {
      response.writeHead(status, status === 204 ? extra : { ...extra, 'Content-Length': String(Buffer.byteLength(content)) });
      response.end(method === 'HEAD' ? undefined : content);
    };
    const sendJson = (status: number, value: unknown, extra: Record<string, string> = {}) =>
      send(status, { 'Content-Type': 'application/json; charset=utf-8', ...extra }, JSON.stringify(value));
    const sendPage = (status: number, html: string) => send(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, no-cache' }, html);

    if (url.pathname.startsWith('/v1.0/')) {
      if (body === null) return sendJson(413, errorBody(new GraphError(413, 'RequestEntityTooLarge', 'Request entity too large.')));
      // Sending wants Content-Length: 0 even though there is nothing to send along.
      if (method === 'POST' && !headers['content-length'] && !headers['transfer-encoding']) return sendJson(411, errorBody(new GraphError(411, 'LengthRequired', 'A Content-Length header is required.')));
      const answer = await answerGraph(graph, { method, url, headers, body });
      return send(answer.status, answer.headers ?? {}, answer.json ? JSON.stringify(answer.json) : answer.bytes);
    }
    if (url.pathname.startsWith('/beta/')) return sendJson(501, errorBody(notCovered('the beta version')));
    if (options.control && url.pathname === '/__control') return control(body, sendJson);

    if (url.pathname === '/favicon.ico') return send(204, {});

    // Everything else belongs to the sign-in service.
    const seen: SeenRequest = { method, path: readable(url), mailbox: null, status: 0, prefer: [] };
    graph.requests.push(seen);
    response.once('finish', () => { seen.status = response.statusCode; });
    const [, tenant = '', rest = ''] = /^\/([^/]+)\/(.*)$/.exec(url.pathname) ?? [];
    const isForm = /^application\/x-www-form-urlencoded\s*(;|$)/i.test(headers['content-type'] ?? '');
    const form = isForm && body ? new URLSearchParams(body.toString('utf8')) : null;

    try {
      if (rest === 'oauth2/v2.0/authorize') {
        const step = signIn.authorize(tenant, method === 'POST' && form ? form : url.searchParams);
        return 'back' in step ? send(302, { Location: step.back }) : sendPage(200, pickerPage(tenant, step.visit, step.people));
      }
      if (rest === 'login' && method === 'POST' && form) {
        return send(302, { Location: signIn.choose(form.get('visit') ?? '', form.has('cancel') ? null : form.get('account') ?? '') });
      }
      if (rest === 'discovery/v2.0/keys') return sendJson(200, publicKeys());
      if (rest === 'v2.0/.well-known/openid-configuration') return sendJson(200, openIdConfiguration(tenant));
    } catch (error) {
      if (error instanceof SignInError) return sendPage(400, problemPage(error));
      throw error;
    }
    if (rest === 'oauth2/v2.0/token') {
      const noStore = { 'Cache-Control': 'no-store, no-cache', Pragma: 'no-cache' };
      try {
        if (method !== 'POST') throw new SignInError(900561, 'invalid_request', `The endpoint only accepts POST, OPTIONS requests. Received a ${method} request.`);
        const answer = signIn.token(tenant, form, headers);
        seen.mailbox = graph.accessTokens.get(String(answer.access_token))?.mailbox.email ?? null;
        return sendJson(200, answer, noStore);
      } catch (error) {
        if (error instanceof SignInError) return sendJson(error.status, tokenErrorBody(error), noStore);
        throw error;
      }
    }
    return send(404, { 'Content-Type': 'text/plain' }, 'The pretend Microsoft has nothing at this address.');
  }

  const openIdConfiguration = (tenant: string) => ({
    issuer: `https://login.microsoftonline.com/${['common', 'organizations'].includes(tenant) ? '{tenantid}' : tenant}/v2.0`,
    authorization_endpoint: `${graph.origin}/${tenant}/oauth2/v2.0/authorize`,
    token_endpoint: `${graph.origin}/${tenant}/oauth2/v2.0/token`,
    jwks_uri: `${graph.origin}/${tenant}/discovery/v2.0/keys`,
    response_types_supported: ['code'], response_modes_supported: ['query', 'fragment'],
    subject_types_supported: ['pairwise'], id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
  });

  function person(email: string): Mailbox {
    const found = people.get(email.toLowerCase());
    if (!found) throw new Error(`The pretend Microsoft has no mailbox ${email}.`);
    return found;
  }

  function email(mailbox: string, id: string): Message {
    const found = person(mailbox).find(id);
    if (!found) throw new Error(`${mailbox} has no email with the id ${id}.`);
    return found;
  }

  /** The same steps a browser goes through, without the browser. */
  function press(authorizeUrl: string, choice: string | null): string {
    const url = new URL(authorizeUrl);
    if (url.origin !== graph.origin) throw new Error(`This address does not go to the pretend Microsoft: ${authorizeUrl}`);
    const tenant = /^\/([^/]+)\/oauth2\/v2\.0\/authorize$/.exec(url.pathname)?.[1];
    if (!tenant) throw new Error(`This is not the address of a sign-in page: ${authorizeUrl}`);
    if (choice !== null) person(choice);
    try {
      const step = signIn.authorize(tenant, url.searchParams);
      return 'back' in step ? step.back : signIn.choose(step.visit, choice);
    } catch (error) {
      throw error instanceof SignInError ? new Error(`Microsoft shows an error page and does not go back to the app. ${error.description}`) : error;
    }
  }

  const handleForTests: FakeMicrosoft = {
    origin: graph.origin,
    clientId: signIn.clientId,
    get clientSecret() { return signIn.clientSecret; },

    addMailbox(mailbox) {
      if (people.has(mailbox.email.toLowerCase())) throw new Error(`${mailbox.email} is already there.`);
      people.set(mailbox.email.toLowerCase(), new Mailbox(mailbox));
    },
    pick: async (authorizeUrl, address) => press(authorizeUrl, address),
    cancel: async authorizeUrl => press(authorizeUrl, null),

    deliver: (mailbox, mail) => person(mailbox).deliver(mail).immutableId,
    setRead: (mailbox, id, isRead) => person(mailbox).setRead(email(mailbox, id), isRead),
    move: (mailbox, id, folder) => person(mailbox).move(email(mailbox, id), person(mailbox).folder(folder)),
    erase: (mailbox, id) => person(mailbox).erase(email(mailbox, id)),

    list(mailbox, folder = 'inbox') {
      return person(mailbox).inFolder(person(mailbox).folder(folder))
        .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
        .map(({ immutableId, subject, isRead, receivedAt }): StoredEmail => ({ id: immutableId, subject: subject ?? '', isRead, receivedAt: graphTime(receivedAt), folder }));
    },
    sent: mailbox => [...person(mailbox).sent],

    expireAccessTokens: mailbox => signIn.expireAccessTokens(person(mailbox)),
    revoke: mailbox => signIn.revoke(person(mailbox)),
    forgetDelta(mailbox) {
      for (const point of person(mailbox).syncPoints.values()) point.forgotten = true;
    },
    fail(mailbox, { times, status, retryAfter }) {
      if (times > 0) person(mailbox).failures.push({ times, status, retryAfter });
    },
    setClientSecret(secret) { signIn.clientSecret = secret; },

    requests: graph.requests,
    busiest: mailbox => person(mailbox).busiest,
    setDelay(ms) { graph.delay = ms; },
    async close() {
      server.closeAllConnections();
      await new Promise<void>(resolve => { server.close(() => resolve()); });
    },
  };

  async function control(body: Buffer | null, sendJson: (status: number, value: unknown) => void): Promise<void> {
    try {
      const { do: name, args = [] } = JSON.parse(body?.toString('utf8') ?? '') as { do: string; args?: unknown[] };
      if (!Object.hasOwn(handleForTests, name)) throw new Error(`The handle has no ${name}.`);
      const part = handleForTests[name as keyof FakeMicrosoft] as unknown;
      const result = typeof part === 'function' ? await part.apply(handleForTests, args) : part;
      sendJson(200, { result: result ?? null });
    } catch (error) {
      sendJson(400, { error: error instanceof Error ? error.message : String(error) });
    }
  }

  return handleForTests;
}

/** Null when it is larger than Microsoft takes. */
async function readBody(request: IncomingMessage): Promise<Buffer | null> {
  const pieces: Buffer[] = [];
  let size = 0;
  for await (const piece of request) {
    size += (piece as Buffer).length;
    if (size <= LARGEST_BODY) pieces.push(piece as Buffer);
  }
  return size > LARGEST_BODY ? null : Buffer.concat(pieces);
}
