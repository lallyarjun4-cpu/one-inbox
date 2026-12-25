// The Discord bot. There is no program running all the time: Discord sends what people press to
// POST /api/discord, signed, and we answer within three seconds. The signature is the only thing that
// says a request really came from Discord, so it is checked first and nothing happens without it.

import { createPublicKey, verify } from 'node:crypto';
import type { MessageQuery } from '../types.ts';
import { listAccounts } from './accounts.ts';
import { today as todayWhere } from './clock.ts';
import { db } from './db.ts';
import { discord, DiscordRefusal, site, type Site } from './discord.ts';
import { env } from './env.ts';
import { Problem, siteOrigin } from './http.ts';
import { listMessages } from './messages.ts';
import { listOffers } from './offers.ts';
import { codesMessage, inboxMessage, loginMessage, panelMessage, PER_PAGE, type BotMessage } from './panel.ts';
import { storable } from './text.ts';

// What Discord sends us (only the parts we read).
interface Interaction {
  type: number; // 1 ping, 2 command, 3 button
  data?: { name?: string; custom_id?: string };
  guild_id?: string;
  channel_id?: string;
  member?: { user?: { id?: string } };
  user?: { id?: string };
}

const PONG = reply(1);
const MESSAGE = 4; // a new message
const UPDATE = 7; // change the message the button is on (for Newer/Older)

/** Answers one thing Discord sent. Always 200 for anything Discord will send; 401 for a bad signature. */
export async function handleInteraction(request: Request): Promise<Response> {
  const body = await request.text();
  const ok = await wellSigned(request, body);
  if (!ok) return new Response('bad signature', { status: 401 });

  let event: Interaction;
  try {
    event = JSON.parse(body) as Interaction;
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (event.type === 1) return PONG;

  const url = env().liveUrl ?? siteOrigin(request);
  try {
    if (event.type === 2) return answer(await onCommand(event, url));
    if (event.type === 3) return answer(await onButton(event, url), event.data?.custom_id?.startsWith('codes:') || event.data?.custom_id?.startsWith('inbox:') ? UPDATE : MESSAGE);
  } catch (error) {
    report(error);
    return answer(justText('Something went wrong. Try again in a moment.'));
  }
  return PONG;
}

/** Checks Discord's signature over timestamp + body with the app's public key. */
async function wellSigned(request: Request, body: string): Promise<boolean> {
  const signature = request.headers.get('x-signature-ed25519');
  const timestamp = request.headers.get('x-signature-timestamp');
  if (!signature || !timestamp || !/^[0-9a-f]+$/i.test(signature)) return false;
  let key: string;
  try {
    key = (await site()).publicKey;
  } catch {
    return false; // no token set yet, or Discord unreachable: treat as unsigned
  }
  if (!/^[0-9a-f]{64}$/i.test(key)) return false;
  try {
    const publicKey = createPublicKey({
      key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(key, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, Buffer.from(timestamp + body), publicKey, Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

/** /setup, run in the channel where people should log in. Only an owner of the Discord app may. */
async function onCommand(event: Interaction, url: string): Promise<BotMessage> {
  if (event.data?.name !== 'setup') return justText('That command isn’t used any more.');
  const who = invoker(event);
  const current = await site();
  if (!who || !current.ownerIds.includes(who)) {
    return justText('Only the person who set up this Discord app can run this.');
  }
  if (!event.guild_id || !event.channel_id) {
    return justText('Run /setup in the channel where you want people to log in.');
  }
  // Post the panel first: if the bot can't write here, nothing is saved and we say so.
  try {
    await discord('POST', `/channels/${event.channel_id}/messages`, { body: panelMessage(url) });
  } catch (error) {
    if (error instanceof DiscordRefusal && (error.status === 403 || error.code === 50001 || error.code === 50013)) {
      return justText('I can’t post in this channel. Give me permission to see it and send messages, then run /setup again.');
    }
    throw error;
  }
  const name = await serverName(current, event.guild_id);
  await db.query(
    'update one_inbox.site set server_id = $1, server_name = $2, channel_id = $3, updated_at = now() where only_one',
    [event.guild_id, name, event.channel_id],
  );
  return justText('All set. The buttons are posted below, and anybody in this server can now log in.');
}

/** My codes / My inbox, and their Newer/Older buttons. Everything here is private to the presser. */
async function onButton(event: Interaction, url: string): Promise<BotMessage> {
  const [kind, where = '0'] = (event.data?.custom_id ?? '').split(':');
  const page = Math.max(0, Math.min(1000, Number(where) || 0));
  const userId = await userOf(invoker(event));
  if (!userId) return loginMessage(url);

  if (kind === 'codes') {
    const offers = await listOffers(userId, { today: todayWhere(), show: 'active' });
    return codesMessage(offers, page, todayWhere(), url);
  }
  if (kind === 'inbox') {
    const query: MessageQuery = { box: 'inbox', limit: PER_PAGE * 8 };
    const [{ items }, accounts] = await Promise.all([listMessages(userId, query), listAccounts(userId)]);
    return inboxMessage(items, accounts, page, url);
  }
  return justText('That button isn’t used any more.');
}

/** Tells Discord where to send button presses, and registers /setup. Called from the setup page. */
export async function connectDiscord(request: Request): Promise<void> {
  const { appId } = await asSetup(site());
  const endpoint = `${env().liveUrl ?? siteOrigin(request)}/api/discord`;
  await asSetup(
    discord('PUT', `/applications/${appId}/commands`, {
      body: [
        {
          name: 'setup',
          description: 'Set up One Inbox in this channel',
          type: 1,
          contexts: [0], // servers only
          default_member_permissions: String(1 << 5), // only people who can manage the server see it
        },
      ],
    }),
  );
  // Discord checks the address answers correctly before it saves it, so this must run on the live site.
  await asSetup(discord('PATCH', '/applications/@me', { body: { interactions_endpoint_url: endpoint } }));
}

function asSetup<T>(work: Promise<T>): Promise<T> {
  return work.catch((error) => {
    if (error instanceof DiscordRefusal && error.status === 401) {
      throw new Problem('bad-request', 'Discord no longer accepts this bot’s token. Reset it on the Bot page of your app and put the new one in the settings.');
    }
    if (error instanceof DiscordRefusal && error.status === 400) {
      throw new Problem('bad-request', 'Discord wouldn’t accept the address of this site. It has to be the live https address, reachable from the internet.');
    }
    throw error;
  });
}

function invoker(event: Interaction): string | null {
  const id = event.member?.user?.id ?? event.user?.id;
  return typeof id === 'string' && /^\d{5,25}$/.test(id) ? id : null;
}

async function userOf(discordId: string | null): Promise<string | null> {
  if (!discordId) return null;
  const [row] = await db.query<{ id: string }>('select id from one_inbox.users where discord_id = $1', [discordId]);
  return row?.id ?? null;
}

async function serverName(current: Site, guildId: string): Promise<string> {
  if (current.serverId === guildId && current.serverName) return current.serverName;
  try {
    const guild = await discord<{ name?: unknown }>('GET', `/guilds/${guildId}`);
    return storable(typeof guild.name === 'string' ? guild.name : '').trim().slice(0, 100) || 'your server';
  } catch {
    return 'your server';
  }
}

function justText(content: string): BotMessage {
  return { content, flags: 1 << 6, allowed_mentions: { parse: [] } };
}

function answer(message: BotMessage, type: number = MESSAGE): Response {
  return reply(type, message);
}

function reply(type: number, data?: BotMessage): Response {
  return new Response(JSON.stringify(data ? { type, data } : { type }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function report(error: unknown): void {
  const { name, code } = (error ?? {}) as { name?: string; code?: unknown };
  console.error(`Discord interaction failed: ${name ?? 'unknown'} ${String(code ?? '')}`);
}
