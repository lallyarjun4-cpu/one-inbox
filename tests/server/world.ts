// A little world for server tests: a pretend Discord and Microsoft, an empty database, and browsers with
// cookies. Requests go straight to the route handlers in app/api. Nothing needs starting first.
//
//   const world = await startWorld([{ email: 'alex@outlook.example', name: 'Alex Morgan', emails: [...] }]);
//   const alex = await world.member('alex');              // in the Discord server, and logged in
//   await alex.addMailbox('alex@outlook.example');        // the whole trip to Microsoft
//   await alex.post('/api/sync');
//   const { body } = await alex.get<Page<MessageSummary>>('/api/messages?box=inbox');
//   await world.close();
//
// To run against real Postgres: TEST_DATABASE_URL=postgres://... npx vitest run tests/server --no-file-parallelism

/// <reference types="vite/client" />
import { vi } from 'vitest';
import { startFakeDiscord, type FakeDiscord, type FakePerson, type Interaction, type Shown } from '../fake-discord/index.ts';
import { startFakeMicrosoft } from '../fake-microsoft/index.ts';
import type { FakeMailbox, FakeMicrosoft } from '../fake-microsoft/types.ts';
import { hash } from '../../lib/server/crypto.ts';
import { closeDatabase, db } from '../../lib/server/db.ts';

export const SITE = 'http://localhost:3000';

// Next runs `after` once the answer has gone. Outside Next there is no such moment, so it is kept for `ask`.
const waiting: (() => unknown)[] = [];
let running: Promise<unknown>[] = [];
vi.doMock('next/server', () => ({
  after: (work: unknown) => void waiting.push(typeof work === 'function' ? (work as () => unknown) : () => work),
}));

function startLater(): void {
  for (const work of waiting.splice(0)) running.push(Promise.resolve().then(work));
}

async function settled(): Promise<void> {
  startLater();
  while (running.length) await Promise.all(running.splice(0));
}

export interface World {
  microsoft: FakeMicrosoft;
  discord: FakeDiscord;
  /** A fresh browser with no cookies. */
  browser(): Browser;
  /** The browser of somebody in the Discord server who has just logged in. */
  member(username: string): Promise<Browser>;
  /** Passes on to the site what somebody typed or pressed, and answers with the message they see then:
   *  world.ask(world.discord.press(sam, panel, 'My inbox')). */
  ask(interaction: Interaction): Promise<Shown>;
  /** The message with the buttons, put in the channel by the owner typing /setup. */
  panel(): Promise<Shown>;
  /** Waits for what the site goes on doing after it has answered. */
  settled(): Promise<void>;
  close(): Promise<void>;
}

export async function startWorld(mailboxes: FakeMailbox[] = [], settings: Record<string, string> = {}): Promise<World> {
  const microsoft = await startFakeMicrosoft({ redirectUris: [`${SITE}/api/auth/microsoft/callback`] });
  const discord = await startFakeDiscord({
    redirectUris: [`${SITE}/api/auth/discord/callback`],
    reach: (url, init) => new Browser(microsoft, discord).send(init.method, new URL(url).pathname, { headers: { origin: '', ...init.headers }, body: init.body }),
  });
  for (const mailbox of mailboxes) microsoft.addMailbox(mailbox);

  const before = { ...process.env };
  Object.assign(process.env, {
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'pglite:memory',
    APP_SECRET: 'only-for-tests-0123456789-0123456789',
    MICROSOFT_CLIENT_ID: microsoft.clientId,
    MICROSOFT_CLIENT_SECRET: microsoft.clientSecret,
    MICROSOFT_LOGIN_BASE: microsoft.origin,
    MICROSOFT_GRAPH_BASE: microsoft.origin,
    DISCORD_BOT_TOKEN: discord.botToken,
    DISCORD_CLIENT_SECRET: discord.clientSecret,
    DISCORD_BASE: discord.origin,
    ...settings,
  });
  await closeDatabase();
  if (process.env.TEST_DATABASE_URL) {
    await db.query('drop schema if exists one_inbox cascade');
    await closeDatabase();
  }
  // As if /setup had been typed in the server. Tests of the setup itself empty this table first.
  await db.query(
    `insert into one_inbox.site (token_hash, app_id, public_key, owner_ids, server_id, server_name, channel_id)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [hash(discord.botToken), discord.appId, discord.publicKey, [discord.owner.id], discord.serverId, discord.serverName, discord.channelId],
  );

  async function ask(interaction: Interaction): Promise<Shown> {
    const start = performance.now();
    const response = await new Browser(microsoft, discord).send('POST', '/api/discord', { headers: { origin: '', ...interaction.headers }, body: interaction.body });
    if (performance.now() - start > 3_000) throw new Error('Discord gave up: the answer took more than three seconds');
    if (response.status !== 200) throw new Error(`Discord got a ${response.status}: ${await response.text()}`);
    const shown = discord.show(interaction, await response.json());
    startLater(); // only now: what comes after an answer comes after Discord has it
    return shown;
  }

  return {
    microsoft,
    discord,
    browser: () => new Browser(microsoft, discord),
    async member(username) {
      const browser = new Browser(microsoft, discord);
      const end = await browser.logIn(discord.addPerson({ username }));
      if (end.search) throw new Error(`Logging in ended at ${end}`);
      return browser;
    },
    ask,
    async panel() {
      await ask(discord.command(discord.owner, 'setup'));
      return discord.channel.findLast((shown) => !shown.onlyFor)!;
    },
    settled,
    async close() {
      await settled();
      await closeDatabase();
      await microsoft.close();
      await discord.close();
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
  /** Who logged in here. */
  person: FakePerson | null = null;
  readonly #microsoft: FakeMicrosoft;
  readonly #discord: FakeDiscord;

  constructor(microsoft: FakeMicrosoft, discord: FakeDiscord) {
    this.#microsoft = microsoft;
    this.#discord = discord;
  }

  get = <T = any>(path: string) => this.#call<T>('GET', path);
  post = <T = any>(path: string, body: unknown = {}) => this.#call<T>('POST', path, body);
  patch = <T = any>(path: string, body: unknown) => this.#call<T>('PATCH', path, body);
  delete = <T = any>(path: string) => this.#call<T>('DELETE', path);

  /** The whole trip to Discord and back. Answers with where the browser ends up: / or /?problem=... */
  async logIn(person: FakePerson): Promise<URL> {
    const start = await this.send('GET', '/api/auth/discord');
    const end = await this.#follow(await this.#discord.approve(start.headers.get('location') ?? '', person.id));
    this.person = person;
    return end;
  }

  /** The whole trip to Microsoft and back: /?added=... or /?problem=... */
  async addMailbox(email: string, accountId?: string): Promise<URL> {
    const start = await this.send('GET', `/api/auth/microsoft${accountId ? `?account=${accountId}` : ''}`);
    return this.#follow(await this.#microsoft.pick(start.headers.get('location') ?? '', email));
  }

  /** Opens a link the way a browser does: on and on, until it is on a page. That is one of this site, or
   *  one at Discord or Microsoft. */
  async open(address: string): Promise<URL> {
    let at = new URL(address, SITE);
    for (let steps = 0; at.origin === SITE && at.pathname.startsWith('/api/'); steps++) {
      if (steps > 10) throw new Error(`Going round in circles at ${at}`);
      const { headers } = await this.send('GET', at.pathname + at.search);
      at = new URL(headers.get('location') ?? 'nowhere:', SITE);
    }
    return at;
  }

  async #follow(address: string): Promise<URL> {
    const back = new URL(address);
    const end = await this.send('GET', back.pathname + back.search);
    return new URL(end.headers.get('location') ?? '', SITE);
  }

  /** One request, exactly as given. Headers here win over the ones a browser would send. */
  async send(method: string, path: string, options: { body?: BodyInit; headers?: Record<string, string> } = {}): Promise<Response> {
    const url = new URL(path, SITE);
    const headers = new Headers({ host: url.host, ...(method === 'GET' ? {} : { origin: SITE }), ...options.headers });
    if (!headers.get('origin')) headers.delete('origin'); // '' stands for a request that isn't from a browser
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
