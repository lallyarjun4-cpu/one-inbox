// A little world for server tests: a pretend Microsoft, an empty database, and browsers with cookies.
// Requests go straight to the route handlers in app/api. Nothing needs starting first.
//
//   const world = await startWorld([{ email: 'alex@outlook.example', name: 'Alex Morgan', emails: [...] }]);
//   const alex = world.browser();
//   await alex.signIn('alex@outlook.example');
//   await alex.post('/api/sync');
//   const { body } = await alex.get<Page<MessageSummary>>('/api/messages?box=inbox');
//   await world.close();
//
// To run against real Postgres: TEST_DATABASE_URL=postgres://... npx vitest run tests/server --no-file-parallelism

/// <reference types="vite/client" />
import { startFakeMicrosoft } from '../fake-microsoft/index.ts';
import type { FakeMailbox, FakeMicrosoft } from '../fake-microsoft/types.ts';
import { closeDatabase, db } from '../../lib/server/db.ts';

export const SITE = 'http://localhost:3000';

export interface World {
  microsoft: FakeMicrosoft;
  /** A fresh browser with no cookies. */
  browser(): Browser;
  close(): Promise<void>;
}

export async function startWorld(mailboxes: FakeMailbox[] = [], settings: Record<string, string> = {}): Promise<World> {
  const microsoft = await startFakeMicrosoft({ redirectUris: [`${SITE}/api/auth/callback`] });
  for (const mailbox of mailboxes) microsoft.addMailbox(mailbox);

  const before = { ...process.env };
  Object.assign(process.env, {
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'pglite:memory',
    APP_SECRET: 'only-for-tests-0123456789-0123456789',
    MICROSOFT_CLIENT_ID: microsoft.clientId,
    MICROSOFT_CLIENT_SECRET: microsoft.clientSecret,
    MICROSOFT_LOGIN_BASE: microsoft.origin,
    MICROSOFT_GRAPH_BASE: microsoft.origin,
    ...settings,
  });
  await closeDatabase();
  if (process.env.TEST_DATABASE_URL) {
    await db.query('drop schema if exists one_inbox cascade');
    await closeDatabase();
  }

  return {
    microsoft,
    browser: () => new Browser(microsoft),
    async close() {
      await closeDatabase();
      await microsoft.close();
      for (const name of Object.keys(process.env)) if (!(name in before)) delete process.env[name];
      Object.assign(process.env, before);
    },
  };
}

export interface Answer<T> {
  status: number;
  body: T;
  headers: Headers;
}

export class Browser {
  readonly cookies = new Map<string, string>();
  readonly #microsoft: FakeMicrosoft;

  constructor(microsoft: FakeMicrosoft) {
    this.#microsoft = microsoft;
  }

  get = <T = any>(path: string) => this.#call<T>('GET', path);
  post = <T = any>(path: string, body: unknown = {}) => this.#call<T>('POST', path, body);
  patch = <T = any>(path: string, body: unknown) => this.#call<T>('PATCH', path, body);
  delete = <T = any>(path: string) => this.#call<T>('DELETE', path);

  /** The whole trip to Microsoft and back. Answers with where the browser ends up: /?added=... or /?problem=... */
  async signIn(email: string, intent: 'signin' | 'add' | 'reconnect' = 'signin', accountId?: string): Promise<URL> {
    const account = accountId ? `&account=${accountId}` : '';
    const start = await this.send('GET', `/api/auth/start?intent=${intent}${account}`);
    const back = new URL(await this.#microsoft.pick(start.headers.get('location') ?? '', email));
    const end = await this.send('GET', back.pathname + back.search);
    return new URL(end.headers.get('location') ?? '', SITE);
  }

  /** One request, exactly as given. Headers here win over the ones a browser would send. */
  async send(method: string, path: string, options: { body?: BodyInit; headers?: Record<string, string> } = {}): Promise<Response> {
    const url = new URL(path, SITE);
    const headers = new Headers({ host: url.host, ...(method === 'GET' ? {} : { origin: SITE }), ...options.headers });
    if (this.cookies.size && !headers.has('cookie')) {
      headers.set('cookie', [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '));
    }
    const route = findRoute(url.pathname);
    if (!route) return new Response(null, { status: 404 });
    const handler = (await route.load())[method];
    if (!handler) return new Response(null, { status: 405 });
    const request = new Request(url, { method, headers, body: options.body });
    const response = await handler(request, { params: Promise.resolve(route.params) });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (!name) continue;
      if (!value || /max-age=0/i.test(line)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  async #call<T>(method: string, path: string, body?: unknown): Promise<Answer<T>> {
    const response = await this.send(method, path, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T, headers: response.headers };
  }
}

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

const files = import.meta.glob<Record<string, Handler>>('../../app/api/**/route.ts');

function findRoute(path: string) {
  const asked = path.split('/').slice(2); // without '' and 'api'
  const found = Object.entries(files)
    .map(([file, load]) => {
      const parts = file.split('/').slice(4, -1); // without '../../app/api' and 'route.ts'
      const params: Record<string, string> = {};
      const fits =
        parts.length === asked.length &&
        parts.every((part, index) => {
          const name = /^\[(.+)\]$/.exec(part)?.[1];
          if (!name) return part === asked[index];
          params[name] = decodeURIComponent(asked[index]!);
          return true;
        });
      return { fits, params, load };
    })
    .filter((route) => route.fits);
  // A fixed name wins over a [name], as in Next.
  return found.sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length)[0];
}
