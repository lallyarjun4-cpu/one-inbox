// The Discord bot. No program runs all the time: Discord sends what people press or type to
// POST /api/discord, and shows them what comes back. See "The Discord bot" in docs/ARCHITECTURE.md.
//
// The panel is in a channel everybody can read. What belongs to one person only ever goes into a message
// that is theirs alone: see `reply`.

import { createPublicKey, verify } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { after } from 'next/server';
import { listAccounts } from './accounts.ts';
import { seal, unseal } from './crypto.ts';
import { db } from './db.ts';
import { discord, DiscordRefusal, site } from './discord.ts';
import { env } from './env.ts';
import { moveToPast, sortCodes } from './grab.ts';
import { Problem, siteOrigin } from './http.ts';
import { listMessages } from './messages.ts';
import { allowAddress, giveAddress, makesAddresses } from './own.ts';
import { addEmail, CODES, connected, EMAILS, getEmail, inbox, newCodes, ownAddress, panel, part, pastCodes, say, type BotMessage, type Reader } from './panel.ts';
import { requireOwner, wakeMailboxes } from './session.ts';
import { connectsOutlook } from './settings.ts';
import { syncPerson } from './sync.ts';
import { isUuid, oneLine } from './text.ts';

// What comes in. Picking from a list counts as a button.
const [PING, COMMAND, BUTTON] = [1, 2, 3];
// What goes out: a new message, "thinking" with the message following later, or a change of the message
// the button is on, later or now.
const [PONG, SAY, THINK, CHANGE_LATER, CHANGE] = [1, 4, 5, 6, 7];
const PRIVATE = 1 << 6; // only the person who pressed sees the message

const IN_TIME = 1_500; // Discord gives up after three seconds, and the answer has to travel too
const TOO_OLD = 5 * 60; // seconds

/** The parts of what Discord sends that matter here. */
interface Interaction {
  type: number;
  token: string; // for filling in an answer later
  guild_id?: string;
  channel_id?: string;
  member?: { user?: { id?: string; username?: string; global_name?: string | null } };
  data?: { name?: string; custom_id?: string; values?: string[]; options?: { name: string; value: unknown }[] };
  message?: { flags?: number }; // the one the button is on
}

interface Answer {
  message: BotMessage;
  delivered?: () => Promise<void>; // once they have it
}

export async function answerDiscord(request: Request): Promise<Response> {
  try {
    const event = await fromDiscord(request);
    if (!event) return new Response('Not signed by Discord.', { status: 401 });
    const address = env().liveUrl ?? siteOrigin(request);
    if (event.type === PING) return send({ type: PONG });
    if (event.type === COMMAND) return await reply(event, event.data?.name === 'email' ? allow(event) : setUp(event, address));
    if (event.type === BUTTON) return await reply(event, pressed(event, address));
    return new Response('Nothing this bot knows.', { status: 400 });
  } catch (error) {
    report(error);
    return new Response('Something went wrong here.', { status: 500 });
  }
}

/** What Discord sent, or null when it didn't come from Discord. Discord tries a wrong signature now and
 *  then, and stops using an address that lets one through. */
async function fromDiscord(request: Request): Promise<Interaction | null> {
  const signature = request.headers.get('x-signature-ed25519') ?? '';
  const time = request.headers.get('x-signature-timestamp') ?? '';
  if (!/^[0-9a-f]{128}$/i.test(signature) || !/^\d{1,12}$/.test(time)) return null;
  if (Math.abs(Date.now() / 1000 - Number(time)) > TOO_OLD) return null; // a real one, sent again by somebody else
  if (Number(request.headers.get('content-length')) > 1_000_000) return null;
  const body = Buffer.from(await request.arrayBuffer());
  const x = Buffer.from((await site()).publicKey, 'hex').toString('base64url');
  const key = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x } });
  const real = verify(null, Buffer.concat([Buffer.from(time), body]), key, Buffer.from(signature, 'hex'));
  return real ? (JSON.parse(body.toString()) as Interaction) : null;
}

/** Always private. A button on the panel gets a new message only they can see. The panel itself, which
 *  everybody can see, never changes: only a message that is theirs already does. */
async function reply(event: Interaction, work: Promise<Answer>): Promise<Response> {
  const answer = work.catch((error): Answer => {
    report(error);
    return { message: say('That didn’t work. Try again in a minute.') };
  });
  const theirs = isTheirs(event);
  const ready = await Promise.race([answer, pause(IN_TIME, null, { ref: false })]);
  if (ready) {
    if (ready.delivered) after(() => ready.delivered!().catch(report));
    return send(theirs ? { type: CHANGE, data: ready.message } : { type: SAY, data: { ...ready.message, flags: PRIVATE } });
  }
  after(async () => {
    const { message, delivered } = await answer;
    await fillIn(event.token, message);
    await delivered?.();
  });
  return send(theirs ? { type: CHANGE_LATER } : { type: THINK, data: { flags: PRIVATE } });
}

const isTheirs = (event: Interaction) => ((event.message?.flags ?? 0) & PRIVATE) !== 0;

async function fillIn(token: string, message: BotMessage): Promise<void> {
  const path = `/webhooks/${(await site()).appId}/${token}/messages/@original`;
  try {
    await discord('PATCH', path, { body: message });
  } catch {
    // It can overtake the "thinking" it belongs to, and then Discord doesn't know it yet.
    await pause(1_000);
    await discord('PATCH', path, { body: message });
  }
}

/** /setup, typed by the owner in the channel where the buttons should be. */
async function setUp(event: Interaction, address: string): Promise<Answer> {
  const { guild_id: server, channel_id: channel } = event;
  if (event.data?.name !== 'setup' || !server || !channel) return { message: say('That doesn’t work here.') };
  if (!(await site()).ownerIds.includes(whoIs(event))) return { message: say('Only the owner of this bot can do that.') };
  try {
    await discord('POST', `/channels/${encodeURIComponent(channel)}/messages`, { body: panel(address, ways()) });
  } catch (error) {
    if (!(error instanceof DiscordRefusal) || (error.status !== 403 && error.status !== 404)) throw error;
    return {
      message: say('I’m not allowed to write in this channel. In the channel’s settings, under Permissions, let me view the channel and send messages. Then type /setup again.'),
    };
  }
  const guild = await discord<{ name?: string }>('GET', `/guilds/${encodeURIComponent(server)}`).catch(() => null);
  await db.query('update one_inbox.site set server_id = $1, server_name = $2, channel_id = $3, updated_at = now()', [
    server,
    oneLine(guild?.name ?? '', 100) || null,
    channel,
  ]);
  // Commands that are newer than the last time this site was connected to Discord.
  await tellCommands((await site()).appId).catch(report);
  return { message: say('Done. The buttons are in this channel, and everybody in this server can log in now.') };
}

const ways = () => ({ outlook: connectsOutlook(), own: makesAddresses() });

/** /email, typed by the owner: whether a member may have an address made here. */
async function allow(event: Interaction): Promise<Answer> {
  if (!(await site()).ownerIds.includes(whoIs(event))) return { message: say('Only the owner of this bot can do that.') };
  const option = (name: string) => event.data?.options?.find((one) => one.name === name)?.value;
  const member = String(option('member') ?? '');
  const allowed = option('allowed');
  if (!/^\d{5,25}$/.test(member) || typeof allowed !== 'boolean') return { message: say('Pick a member, and whether they may have an email address.') };
  await allowAddress(member, allowed);
  return {
    message: say(allowed ? `<@${member}> can have an email address here.` : `<@${member}> can’t get an email address here any more, and the one they had no longer receives anything.`),
  };
}

async function pressed(event: Interaction, address: string): Promise<Answer> {
  if (event.guild_id !== (await site()).serverId) return { message: say('One Inbox isn’t set up for this server.') };
  const to: Reader = { site: address, member: whoIs(event) };
  const [list, second = '', third = ''] = (event.data?.custom_id ?? '').split(':');
  const [person] = await db.query<{ id: string; mailboxes: number }>(
    `update one_inbox.users u set seen_at = now() where discord_id = $1
     returning id, (select count(*)::int from one_inbox.accounts where user_id = u.id) as mailboxes`,
    [to.member],
  );
  // Nobody has to log in on the site first: Discord says who they are, and adding a mailbox does the rest.
  if (list === 'new') {
    if (!makesAddresses()) return { message: say('This site can’t make email addresses yet.') };
    try {
      return { message: ownAddress(await giveAddress(person?.id ?? (await meet(event))), to) };
    } catch (error) {
      if (error instanceof Problem) return { message: say(error.message) };
      throw error;
    }
  }
  if (makesAddresses() && (list === 'add' ? !connectsOutlook() : !person?.mailboxes)) return { message: getEmail(to, connectsOutlook()) };
  if (list === 'add' || !person?.mailboxes) {
    await keepMessage(event);
    return { message: addEmail(person ? await listAccounts(person.id) : [], list === 'add', to) };
  }

  const page = Number.parseInt(second, 10) || 0;
  if (list === 'past') {
    const { past } = await sortCodes(person.id, Number.POSITIVE_INFINITY);
    return { message: pastCodes(part(past, page, CODES), to) };
  }

  if (!second) {
    // Not when they only turn the page.
    await wakeMailboxes(person.id);
    await catchUp(person.id);
  }
  const accounts = await listAccounts(person.id);
  if (list === 'grab') {
    const since = Number(third) || Date.now();
    const { fresh, past } = await sortCodes(person.id, since);
    const codes = part(fresh, page, CODES);
    return {
      message: newCodes(codes, since, past.length > 0, accounts, to),
      delivered: () => moveToPast(person.id, codes.items, since),
    };
  }

  const wanted = event.data?.values?.[0] ?? third;
  const accountId = isUuid(wanted) && accounts.some((account) => account.id === wanted) ? wanted : null;
  const { items, nextCursor } = await listMessages(person.id, { box: 'inbox', accountId: accountId ?? undefined, limit: 100 });
  return { message: inbox(part(items, page, EMAILS), nextCursor !== null, accountId, accounts, to) };
}

/** Somebody who has never logged in on the site. Discord says who they are, and that they are in the server. */
async function meet(event: Interaction): Promise<string> {
  const user = event.member?.user;
  const names = [user?.global_name, user?.username].map((name) => oneLine(name ?? '', 100));
  const [row] = await db.query<{ id: string }>(
    `insert into one_inbox.users (discord_id, name) values ($1, $2)
     on conflict (discord_id) do update set seen_at = now() returning id`,
    [whoIs(event), names.find(Boolean) ?? 'Somebody'],
  );
  return row!.id;
}

const lock = (member: string) => `message to ${member}`;

/** They are off to Microsoft's page, and the message they came from should say so when it worked. Discord
 *  lets it be changed for 15 minutes. */
async function keepMessage(event: Interaction): Promise<void> {
  await db.query('delete from one_inbox.adding where until < now()');
  await db.query(
    `insert into one_inbox.adding (discord_id, token, until) values ($1, $2, now() + interval '14 minutes')
     on conflict (discord_id) do update set token = excluded.token, until = excluded.until`,
    [whoIs(event), seal(event.token, lock(whoIs(event)))],
  );
}

/** A mailbox was connected. Whoever came from Discord finds it there too. */
export async function tellDiscord(userId: string, email: string): Promise<void> {
  try {
    const [row] = await db.query<{ discord_id: string; token: string }>(
      `select a.discord_id, a.token from one_inbox.adding a join one_inbox.users u using (discord_id)
       where u.id = $1 and a.until > now()`,
      [userId],
    );
    const token = row && unseal(row.token, lock(row.discord_id));
    if (token) await fillIn(token, connected(email));
  } catch (error) {
    report(error); // the site says it as well
  }
}

const whoIs = (event: Interaction) => event.member?.user?.id ?? '';

/** The site checks the mailboxes while it is open. Somebody who only uses Discord never has it open, so
 *  their mailboxes are checked when they press a button. */
async function catchUp(userId: string): Promise<void> {
  const [row] = await db.query<{ due: boolean }>(
    `select exists (
       select from one_inbox.accounts
       where user_id = $1 and kind = 'outlook' and status <> 'reconnect' and coalesce(lock_until, 'epoch') < now() - interval '30 seconds'
     ) as due`,
    [userId],
  );
  if (!row?.due) return;
  const check = syncPerson(userId, 5_000).catch(report);
  // The newest emails come first, and nobody waits longer for them than this. Older ones follow after the answer.
  after(async () => {
    const until = Date.now() + 30_000;
    let result = await check;
    while (result?.more && Date.now() < until) result = await syncPerson(userId, 10_000).catch(report);
  });
  await Promise.race([check, pause(10_000, undefined, { ref: false })]);
}

/** From the setup page: tells Discord about /setup, and where to send what people press. */
export async function connectDiscord(request: Request): Promise<void> {
  const { liveUrl } = env();
  // Never the address this request came in on: anybody can write anything there, and Discord would then
  // send what people press to that place.
  if (!liveUrl) throw new Problem('bad-request', 'Fill in APP_URL in the site’s settings first: the address people open this site at, starting with https://');
  const { appId, serverId } = await asSetup(site());
  if (serverId) await requireOwner(request); // the site is in use
  const endpoint = `${liveUrl}/api/discord`;
  await asSetup(tellCommands(appId));
  // Discord tries the address before it takes it.
  await asSetup(discord('PATCH', '/applications/@me', { body: { interactions_endpoint_url: endpoint } }));
  await db.query('update one_inbox.site set endpoint = $1, updated_at = now()', [endpoint]);
}

function tellCommands(appId: string): Promise<unknown> {
  const about = {
    contexts: [0], // servers only
    default_member_permissions: String(1 << 5), // only shown to people who manage the server
  };
  return discord('PUT', `/applications/${appId}/commands`, {
    body: [
      { name: 'setup', description: 'Put the One Inbox buttons in this channel', ...about },
      {
        name: 'email',
        description: 'Let a member have an email address from this bot, or not',
        options: [
          { type: 6, name: 'member', description: 'Who', required: true },
          { type: 5, name: 'allowed', description: 'True: they can have one. False: switch it off', required: true },
        ],
        ...about,
      },
    ],
  });
}

async function asSetup<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof DiscordRefusal && error.status === 401) {
      throw new Problem('bad-request', 'Discord does not accept the bot’s token any more. Press Reset Token on the Bot page of your app at Discord and put the new one in the settings.');
    }
    if (error instanceof DiscordRefusal && error.status === 400) {
      throw new Problem('bad-request', 'Discord could not reach this site. Check that it opens for somebody who isn’t logged in to Vercel, and try again in a minute.');
    }
    throw error;
  }
}

const send = (answer: { type: number; data?: object }) => Response.json(answer, { headers: { 'cache-control': 'no-store' } });

/** What kind of trouble it was. Never more: a message can quote somebody's mail. */
function report(error: unknown): void {
  const { name, status, code } = (error ?? {}) as { name?: unknown; status?: unknown; code?: unknown };
  console.error(`Discord bot: ${String(name)} ${String(status ?? '')} ${String(code ?? '')}`.trim());
}
