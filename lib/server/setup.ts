// Is the site ready, and if not, what is missing? Every setting gets one plain sentence. Nothing here shows
// a secret or a part of the database's address: anybody can open this page until the site is ready.

import { setTimeout as pause } from 'node:timers/promises';
import type { SetupStatus } from '../types.ts';
import { hash } from './crypto.ts';
import { db } from './db.ts';
import { discord, DiscordRefusal, site } from './discord.ts';
import { env } from './env.ts';
import { secretWorks } from './login.ts';
import { SETTINGS, settingProblem, UNREADABLE, WAYS_IN, type Setting } from './settings.ts';
import { redirectUri } from './trip.ts';

interface App {
  id: string;
  serverId: string | null;
  serverName: string | null;
}

/** Runs on every visit to the front page: when all is well that is one small question to the database. */
export async function checkSetup(request: Request): Promise<SetupStatus> {
  const problems = Object.fromEntries(SETTINGS.map((name) => [name, settingProblem(name)])) as Record<Setting, string | null>;
  const redirect = redirectUri(request, 'discord');
  let app: App | null = null;

  if (!problems.DATABASE_URL) {
    const known = await knownApp();
    if ('problem' in known) problems.DATABASE_URL = known.problem;
    else app = known.app;
  }
  if (!app && !problems.DISCORD_BOT_TOKEN) {
    const asked = await askDiscord(!problems.DATABASE_URL);
    if ('problem' in asked) problems.DISCORD_BOT_TOKEN = asked.problem;
    else app = asked.app;
  }
  // Only worth asking while the site is being set up.
  if (app && !app.serverId && !problems.DATABASE_URL && !problems.DISCORD_CLIENT_SECRET && (await secretWorks(redirect).catch(() => null)) === false) {
    problems.DISCORD_CLIENT_SECRET = 'Discord does not accept this client secret. Make a new one on the OAuth2 page of your app at Discord and copy it here.';
  }

  const items = SETTINGS.map((key) => ({ key, ok: !problems[key], problem: problems[key] }));
  const optional: Setting[] = Object.values(WAYS_IN).flat();
  const someWayIn = Object.values(WAYS_IN).some((names) => names.every((name) => !problems[name]));
  const discordWorks = app !== null && /^\d{5,25}$/.test(app.id) && !problems.DISCORD_BOT_TOKEN && !problems.DISCORD_CLIENT_SECRET;
  return {
    ready: SETTINGS.every((name) => !problems[name] || optional.includes(name)) && someWayIn && Boolean(app?.serverId),
    items,
    microsoftRedirect: redirectUri(request, 'microsoft'),
    discordRedirect: redirect,
    inviteUrl: discordWorks ? invite(app!.id) : null,
    server: app?.serverId ? (app.serverName ?? 'Your server') : null,
  };
}

/** Adds the bot to a server: the /setup command, seeing the channel and posting in it. */
function invite(appId: string): string {
  return `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(appId)}&scope=bot+applications.commands&permissions=3072&integration_type=0`;
}

/** What the database already knows about this bot token: Discord accepted it when that was written down. */
async function knownApp(): Promise<{ app: App | null } | { problem: string }> {
  const token = env().discordToken;
  try {
    const rows = await Promise.race([
      db.query<{ app_id: string; server_id: string | null; server_name: string | null }>(
        'select app_id, server_id, server_name from one_inbox.site where token_hash = $1',
        [token ? hash(token) : ''],
      ),
      pause(5_000, null, { ref: false }),
    ]);
    if (!rows) return { problem: NO_ANSWER };
    const row = rows[0];
    return { app: row ? { id: row.app_id, serverId: row.server_id, serverName: row.server_name } : null };
  } catch (error) {
    return { problem: databaseProblem(error) };
  }
}

/** A new token: is it any good? With a working database the answer is kept, so this happens once. */
async function askDiscord(keep: boolean): Promise<{ app: App } | { problem: string }> {
  try {
    if (!keep) return { app: { id: (await discord<{ id: string }>('GET', '/applications/@me')).id, serverId: null, serverName: null } };
    const { appId, serverId, serverName } = await site();
    return { app: { id: appId, serverId, serverName } };
  } catch (error) {
    if (error instanceof DiscordRefusal && error.status === 401) {
      return { problem: 'Discord does not accept this token. Press Reset Token on the Bot page of your app at Discord and copy the new one here.' };
    }
    return { problem: 'Discord is not answering right now, so this could not be checked. Try again in a minute.' };
  }
}

const NO_ANSWER = 'The database is not answering. Check that it is switched on: free ones fall asleep when nobody uses them. With Supabase, use the address of the pooler and not the direct one.';

const DATABASE_PROBLEMS: Record<string, string> = {
  '28P01': 'The database does not accept this password. Symbols in it often cause that: change it to one with only letters and numbers.',
  '28000': 'The database does not accept this user name. Copy the whole address again.',
  '3D000': 'The database answers, but there is nothing under the name at the end of the address. Copy the whole address again.',
  '42501': 'The database answers, but this user is not allowed to make tables in it.',
  '53300': 'The database has too many visitors at the moment. Try again in a minute.',
  ERR_INVALID_URL: UNREADABLE,
  ENOTFOUND: 'There is no database at this address. Copy the whole address again. With Supabase, use the address of the pooler and not the direct one.',
  ECONNREFUSED: NO_ANSWER,
  ECONNRESET: NO_ANSWER,
  EAI_AGAIN: NO_ANSWER,
  EHOSTUNREACH: NO_ANSWER,
  EPIPE: NO_ANSWER,
  ENETUNREACH: NO_ANSWER,
  ETIMEDOUT: NO_ANSWER,
};

/** The address or the password, as far as can be told. Never the database's own words: they can quote the address. */
function databaseProblem(error: unknown): string {
  if (error instanceof URIError) return UNREADABLE;
  const { code, message, errors } = error as { code?: unknown; message?: unknown; errors?: { code?: unknown }[] };
  const name = String(code ?? errors?.[0]?.code ?? '');
  if (Object.hasOwn(DATABASE_PROBLEMS, name)) return DATABASE_PROBLEMS[name]!;
  const words = String(message ?? '');
  // Supabase's pooler has one answer for a wrong project, a wrong region and a wrong user.
  if (/(tenant|user).*not found/i.test(words)) return 'The database service does not know this project. Copy the whole address again, and check that the project is not paused.';
  if (/password|authentication/i.test(words)) return DATABASE_PROBLEMS['28P01']!;
  if (/certificate|ssl|tls/i.test(words) || /CERT|SSL|TLS/.test(name)) return 'The database answers, but not over a connection this site trusts.';
  if (/timeout|terminated/i.test(words)) return NO_ANSWER;
  // The code helps when asking somebody for help. A database that answers with a piece of its address instead gets nothing.
  const code5 = /^[0-9A-Z]{5}$/.test(name) && !env().databaseUrl.toUpperCase().includes(name);
  return `Something is wrong with the database${code5 ? ` (its own code for it is ${name})` : ''}.`;
}
