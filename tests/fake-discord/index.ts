// A pretend Discord for tests: logging in, the bot's calls, and button presses signed the way Discord
// signs them. Written from Discord's own documents and as strict as they are, so that something Discord
// would refuse is refused here too.

import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { checkMessage, type Message } from './message.ts';

export type { Message } from './message.ts';

export interface FakePerson {
  id: string;
  username: string;
  name: string | null; // display name, not everybody has one
  member: boolean; // in the server
}

export interface Interaction {
  headers: Record<string, string>;
  body: string;
}

/** A message on the screen. It changes when the bot changes it. */
export interface Shown {
  id: string;
  message: Message;
  onlyFor: FakePerson | null; // null: everybody in the channel sees it
  thinking: boolean; // "One Inbox is thinking..."
}

export interface FakeDiscord {
  origin: string;
  appId: string;
  botToken: string;
  clientSecret: string;
  publicKey: string;
  owner: FakePerson; // owns the Discord app
  serverId: string;
  serverName: string;
  channelId: string;

  addPerson(person: { username: string; name?: string | null; member?: boolean }): FakePerson;
  /** Joins or leaves the server. */
  setMember(id: string, member: boolean): void;
  /** Presses Authorize as this person. Returns the address the browser is sent back to. */
  approve(authorizeUrl: string, personId: string): Promise<string>;
  cancel(authorizeUrl: string): Promise<string>;

  /** What Discord sends when somebody types a command. Signed. */
  command(person: FakePerson, name: string, where?: Where, options?: { name: string; value: unknown }[]): Interaction;
  /** What the bot has written to people directly. */
  direct: { to: string; content: string }[];
  /** What Discord sends when somebody presses a button, or picks from a list, on a message they can see. */
  press(person: FakePerson, on: Shown, label: string, where?: Where): Interaction;
  /** Shows what the site answered the way Discord would, or throws when Discord would refuse it. */
  show(interaction: Interaction, answer: unknown): Shown;
  /** Signs any payload, or signs it wrongly. */
  signed(payload: unknown, options?: { wrong?: boolean; at?: number }): Interaction;

  channel: Shown[]; // everything there is to see, oldest first
  commands: { name: string; description: string; default_member_permissions?: string | null }[];
  endpoint: string | null; // where button presses are sent
  canPost: boolean; // false: the bot may not write in the channel
  requests: { method: string; path: string; status: number }[];
  /** The next calls fail with this status. */
  fail(options: { times: number; status: number; path?: RegExp }): void;
  close(): Promise<void>;
}

interface Where {
  channelId?: string;
  serverId?: string;
}

const ONLY_FOR_THEM = 64;

interface Options {
  redirectUris?: string[];
  port?: number;
  /** How Discord reaches the site to check its address. Plain fetch when left out. */
  reach?: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<Response>;
}

let counter = 1_290_000_000_000_000_000n;
const snowflake = () => String((counter += 4_194_304_001n));
const random = (bytes = 24) => randomBytes(bytes).toString('base64url');

export async function startFakeDiscord(options: Options = {}): Promise<FakeDiscord> {
  const redirectUris = options.redirectUris ?? ['http://localhost:3000/api/auth/discord/callback'];
  const keys = generateKeyPairSync('ed25519');
  const publicKey = Buffer.from(keys.publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('hex');
  const people = new Map<string, FakePerson>();
  const codes = new Map<string, { personId: string; challenge: string | null; redirectUri: string; until: number }>();
  const tokens = new Map<string, string>(); // access token to person
  const asked = new Map<string, { person: FakePerson; on: Shown | null; shown: Shown | null; at: number }>(); // by interaction token
  let failures: { times: number; status: number; path?: RegExp } | null = null;

  const addPerson: FakeDiscord['addPerson'] = ({ username, name = null, member = true }) => {
    const person = { id: snowflake(), username, name, member };
    people.set(person.id, person);
    return person;
  };

  const appId = snowflake();
  const fake: FakeDiscord = {
    origin: '', appId, publicKey,
    botToken: `${Buffer.from(appId).toString('base64url')}.${random(5)}.${random(28)}`,
    clientSecret: random(),
    owner: addPerson({ username: 'robin_owner', name: 'Robin' }),
    serverId: snowflake(), serverName: 'The Voucher Drawer', channelId: snowflake(),
    addPerson,
    setMember: (id, member) => void (people.get(id)!.member = member),
    approve: (url, personId) => follow(url, personId),
    cancel: (url) => follow(url, 'cancel'),
    direct: [],
    command: (person, name, where = {}, options) =>
      fake.signed({ ...common(person, null, where), type: 2, data: { id: snowflake(), name, type: 1, guild_id: where.serverId ?? fake.serverId, ...(options ? { options } : {}) } }),
    press(person, on, label, where = {}) {
      if (on.onlyFor && on.onlyFor !== person) throw new Error(`${person.username} can't see that message`);
      const parts = (on.message.components ?? []).flatMap((row) => row.components);
      const list = parts.find((part) => part.options?.some((option) => option.label === label));
      const button = parts.find((part) => part.type === 2 && part.label === label);
      if (button?.url) throw new Error(`${label} is a link to ${button.url}`);
      if (button?.disabled || !(button ?? list)) throw new Error(`There is no ${label} to press`);
      const values = list?.options!.filter((option) => option.label === label).map((option) => option.value);
      return fake.signed({
        ...common(person, on, where), type: 3,
        data: button ? { custom_id: button.custom_id, component_type: 2 } : { custom_id: list!.custom_id, component_type: 3, values },
        message: { id: on.id, channel_id: fake.channelId, ...on.message, flags: on.onlyFor ? ONLY_FOR_THEM : 0 },
      });
    },
    show(interaction, answer) {
      const { token } = JSON.parse(interaction.body) as { token: string };
      const { type, data = {} } = answer as { type: number; data?: Message };
      const one = asked.get(token);
      const refuse = (why: string): never => {
        throw new Error(`Discord would refuse this answer: ${why}`);
      };
      if (!one || one.shown) return refuse('nothing was asked, or it was answered already');
      const onlyFor = (data.flags ?? 0) & ONLY_FOR_THEM ? one.person : null;
      if (type === 4 || type === 7) {
        const problem = checkMessage(data, 4 | ONLY_FOR_THEM);
        if (problem) refuse(problem);
      }
      if (type === 4) one.shown = add(data, onlyFor);
      else if (type === 5) {
        if ((data.flags ?? 0) & ~ONLY_FOR_THEM) refuse('only EPHEMERAL can be set while thinking');
        one.shown = { ...add({}, onlyFor), thinking: true };
        fake.channel[fake.channel.length - 1] = one.shown;
      } else if (type === 6 || type === 7) {
        // This changes the message the button is on, for everybody who can see it.
        if (!one.on) return refuse('there is no message to change');
        one.shown = one.on;
        if (type === 7) one.on.message = { ...one.on.message, ...data };
      } else refuse(`unknown type ${type}`);
      return one.shown!;
    },
    signed(payload, { wrong = false, at = Date.now() } = {}) {
      const body = JSON.stringify(payload);
      const timestamp = String(Math.floor(at / 1000));
      const signature = sign(null, Buffer.from(timestamp + body + (wrong ? '!' : '')), keys.privateKey).toString('hex');
      return { body, headers: { 'content-type': 'application/json', 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp } };
    },
    channel: [], commands: [], endpoint: null, canPost: true, requests: [],
    fail: (next) => void (failures = { ...next }),
    close: () => new Promise((resolve) => (server.close(() => resolve()), server.closeAllConnections())),
  };

  function add(message: Message, onlyFor: FakePerson | null): Shown {
    const shown = { id: snowflake(), message, onlyFor, thinking: false };
    fake.channel.push(shown);
    return shown;
  }

  function common(person: FakePerson, on: Shown | null, where: Where) {
    const permissions = fake.canPost ? (1n << 10n) | (1n << 11n) : 0n;
    const token = random(60);
    asked.set(token, { person, on, shown: null, at: Date.now() });
    return {
      id: snowflake(), application_id: appId, version: 1, token, locale: 'en-GB', context: 0,
      guild_id: where.serverId ?? fake.serverId, channel_id: where.channelId ?? fake.channelId,
      app_permissions: String(permissions),
      member: { user: userOf(person), permissions: person === fake.owner ? '32' : '0' },
    };
  }

  function userOf(person: FakePerson) {
    return { id: person.id, username: person.username, global_name: person.name, discriminator: '0', avatar: null, public_flags: 0 };
  }

  /** The authorize page, as a browser would use it: a wrong request shows an error and goes nowhere. */
  function authorize(url: URL): { problem: string } | { back: (choice: string) => string } {
    const q = url.searchParams;
    if (q.get('client_id') !== appId) return { problem: 'Unknown application' };
    if (!redirectUris.includes(q.get('redirect_uri') ?? '')) return { problem: 'Invalid OAuth2 redirect_uri' };
    if (q.get('response_type') !== 'code') return { problem: 'Unsupported response type' };
    if (q.get('scope') !== 'identify') return { problem: 'Invalid scope for this test: only identify is needed' };
    if (q.get('code_challenge') && !['S256', null].includes(q.get('code_challenge_method'))) return { problem: 'Invalid code challenge method' };
    return {
      back(choice) {
        const back = new URL(q.get('redirect_uri')!);
        if (choice === 'cancel') {
          back.searchParams.set('error', 'access_denied');
          back.searchParams.set('error_description', 'The resource owner or authorization server denied the request');
        } else {
          const code = random(18);
          codes.set(code, { personId: choice, challenge: q.get('code_challenge'), redirectUri: q.get('redirect_uri')!, until: Date.now() + 60_000 });
          back.searchParams.set('code', code);
        }
        if (q.get('state')) back.searchParams.set('state', q.get('state')!);
        back.searchParams.set('iss', 'https://discord.com');
        return back.href;
      },
    };
  }

  async function follow(address: string, choice: string): Promise<string> {
    const url = new URL(address);
    if (url.origin !== fake.origin || url.pathname !== '/oauth2/authorize') throw new Error(`Not Discord's login page: ${address}`);
    const page = authorize(url);
    if ('problem' in page) throw new Error(`Discord would refuse this: ${page.problem}`);
    return page.back(choice);
  }

  function exchange(request: IncomingMessage, body: string): [number, unknown] {
    if (!request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return [400, { message: 'Invalid content type', code: 0 }];
    const form = new URLSearchParams(body);
    const basic = Buffer.from(request.headers.authorization?.replace(/^Basic /, '') ?? '', 'base64').toString().split(':');
    const id = form.get('client_id') ?? basic[0];
    const secret = form.get('client_secret') ?? basic[1];
    if (id !== appId || secret !== fake.clientSecret) return [401, { error: 'invalid_client' }];
    if (form.get('grant_type') !== 'authorization_code') return [400, { error: 'unsupported_grant_type' }];
    const code = codes.get(form.get('code') ?? '');
    codes.delete(form.get('code') ?? '');
    const verifier = form.get('code_verifier') ?? '';
    const proved = !code?.challenge || createHash('sha256').update(verifier).digest('base64url') === code.challenge;
    if (!code || code.until < Date.now() || code.redirectUri !== form.get('redirect_uri') || !proved) {
      return [400, { error: 'invalid_grant', error_description: 'Invalid "code" in request.' }];
    }
    const token = random(22);
    tokens.set(token, code.personId);
    return [200, { access_token: token, token_type: 'Bearer', expires_in: 604_800, refresh_token: random(22), scope: 'identify' }];
  }

  /** Discord tries the address before saving it: one real ping, and one with a wrong signature. */
  async function answersPings(url: string): Promise<boolean> {
    const reach = options.reach ?? ((to, init) => fetch(to, init));
    const send = (wrong: boolean) => {
      const { headers, body } = fake.signed({ type: 1, id: snowflake(), application_id: appId, version: 1, token: random() }, { wrong });
      return reach(url, { method: 'POST', headers, body });
    };
    try {
      const refused = await send(true);
      const pong = await send(false);
      const json = pong.headers.get('content-type')?.includes('application/json');
      return refused.status === 401 && pong.status === 200 && json === true && ((await pong.json()) as { type?: number }).type === 1;
    } catch {
      return false;
    }
  }

  const refusal = (status: number, code: number, message: string): [number, unknown] => [status, { message, code }];

  async function bot(method: string, path: string, body: any): Promise<[number, unknown]> {
    const parts = path.split('/').slice(1);
    const app = {
      id: appId, name: 'One Inbox', verify_key: publicKey, owner: userOf(fake.owner), team: null, bot_public: true,
      interactions_endpoint_url: fake.endpoint, redirect_uris: redirectUris, bot: { id: appId, username: 'One Inbox', bot: true },
    };
    if (path === '/applications/@me' && method === 'GET') return [200, app];
    if (path === '/applications/@me' && method === 'PATCH') {
      const url = body?.interactions_endpoint_url;
      if (url !== undefined) {
        if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(url) || !(await answersPings(url))) {
          return refusal(400, 50035, 'Invalid Form Body');
        }
        fake.endpoint = url;
      }
      return [200, { ...app, interactions_endpoint_url: fake.endpoint }];
    }
    if (method === 'PUT' && path === `/applications/${appId}/commands`) {
      const fine = Array.isArray(body) && body.every((c) => /^[-_\p{Ll}\p{N}]{1,32}$/u.test(c.name) && c.description?.length >= 1 && c.description.length <= 100);
      if (!fine) return refusal(400, 50035, 'Invalid Form Body');
      fake.commands = body;
      return [200, body.map((command: object) => ({ id: snowflake(), application_id: appId, ...command }))];
    }
    if (path === '/users/@me') return [200, { id: appId, username: 'One Inbox', bot: true, global_name: null, discriminator: '0001', avatar: null }];
    if (path === '/users/@me/guilds') return [200, [{ id: fake.serverId, name: fake.serverName, icon: null, owner: false }]];
    if (parts[0] === 'guilds' && method === 'GET') {
      if (parts[1] !== fake.serverId) return refusal(404, 10004, 'Unknown Guild');
      if (parts.length === 2) return [200, { id: fake.serverId, name: fake.serverName, icon: null, owner_id: fake.owner.id }];
      if (parts[2] === 'members' && parts.length === 4) {
        const person = people.get(parts[3]!);
        return person?.member ? [200, { user: userOf(person), nick: null, roles: [], joined_at: '2026-01-01T00:00:00+00:00' }] : refusal(404, 10007, 'Unknown Member');
      }
    }
    if (path === '/users/@me/channels' && method === 'POST') return [200, { id: `dm${body.recipient_id}`, type: 1 }];
    if (parts[0] === 'channels' && parts[1]?.startsWith('dm') && parts[2] === 'messages' && method === 'POST') {
      fake.direct.push({ to: parts[1].slice(2), content: body.content });
      return [200, { id: snowflake() }];
    }
    if (parts[0] === 'channels' && parts[2] === 'messages' && method === 'POST') {
      if (parts[1] !== fake.channelId) return refusal(404, 10003, 'Unknown Channel');
      if (!fake.canPost) return refusal(403, 50001, 'Missing Access');
      const problem = checkMessage(body);
      if (problem) return refusal(400, 50035, `Invalid Form Body: ${problem}`);
      const { id } = add(body, null);
      return [200, { id, channel_id: parts[1], content: body.content ?? '' }];
    }
    if (parts[0] === 'webhooks' && parts[1] === appId && parts[3] === 'messages' && parts[4] === '@original' && method === 'PATCH') {
      const one = asked.get(parts[2]!);
      if (!one || one.at < Date.now() - 15 * 60_000) return refusal(401, 50027, 'Invalid Webhook Token');
      if (!one.shown) return refusal(404, 10015, 'Unknown Webhook');
      const problem = checkMessage({ ...one.shown.message, ...body, flags: body.flags });
      if (problem) return refusal(400, 50035, `Invalid Form Body: ${problem}`);
      Object.assign(one.shown, { message: { ...one.shown.message, ...body }, thinking: false });
      return [200, { id: one.shown.id, content: one.shown.message.content ?? '' }];
    }
    return refusal(404, 0, '404: Not Found');
  }

  async function answer(request: IncomingMessage, body: string): Promise<[number, unknown]> {
    const url = new URL(request.url!, fake.origin);
    const path = url.pathname.replace(/^\/api(\/v10)?/, '');
    if (failures && failures.times > 0 && (failures.path?.test(path) ?? true)) {
      failures.times--;
      return [failures.status, failures.status === 429 ? { message: 'You are being rate limited.', retry_after: 1.5, global: false } : { message: 'Failed on purpose', code: 0 }];
    }
    if (path === '/oauth2/token' && request.method === 'POST') return exchange(request, body);

    const auth = request.headers.authorization ?? '';
    if (auth.startsWith('Bearer ')) {
      const person = people.get(tokens.get(auth.slice(7)) ?? '');
      if (!person) return refusal(401, 0, '401: Unauthorized');
      return path === '/users/@me' ? [200, userOf(person)] : refusal(403, 50001, 'Missing Access');
    }
    if (auth !== `Bot ${fake.botToken}`) return refusal(401, 0, '401: Unauthorized');
    if (!/^DiscordBot \(\S+, \S+\)/.test(request.headers['user-agent'] ?? '')) return [403, 'error code: 1010'];
    if (body && !request.headers['content-type']?.startsWith('application/json')) return refusal(400, 50035, 'Invalid form body');
    return bot(request.method!, path, body ? JSON.parse(body) : undefined);
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url!, fake.origin);
    if (url.pathname === '/oauth2/authorize') {
      const page = authorize(url);
      if ('problem' in page) return void response.writeHead(400, { 'content-type': 'text/plain' }).end(page.problem);
      const choice = url.searchParams.get('choice');
      if (choice) return void response.writeHead(302, { location: page.back(choice) }).end();
      return void response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(loginPage(url, [...people.values()]));
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const [status, value] = await answer(request, Buffer.concat(chunks).toString());
    fake.requests.push({ method: request.method!, path: url.pathname, status });
    const retry = status === 429 ? { 'retry-after': '2' } : {};
    response.writeHead(status, { 'content-type': 'application/json', ...retry }).end(JSON.stringify(value));
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => response.writeHead(500).end(String(error)));
  });
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, '127.0.0.1', resolve));
  fake.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

function loginPage(url: URL, people: FakePerson[]): string {
  const link = (choice: string, label: string) => {
    const to = new URL(url);
    to.searchParams.set('choice', choice);
    return `<a href="${to.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">${label}</a>`;
  };
  return `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Pretend Discord</title>
<style>body{font:18px system-ui;margin:24px;max-width:420px}a{display:block;padding:16px;margin:0 0 10px;border:1px solid #bbb;border-radius:8px;color:#111;text-decoration:none}</style>
<h1>Pretend Discord</h1><p>Log in to One Inbox as</p>
${people.map((person) => link(person.id, `${person.name ?? person.username}${person.member ? '' : ' (not in the server)'}`)).join('\n')}
${link('cancel', 'Cancel')}</html>`;
}
