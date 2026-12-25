// Calls to Discord, and what this site knows about its own Discord app.

import { hash } from './crypto.ts';
import { db } from './db.ts';
import { env } from './env.ts';
import { Problem } from './http.ts';

/** Discord said no. `status` is the HTTP status, `code` Discord's own number for what was wrong. */
export class DiscordRefusal extends Error {
  readonly status: number;
  readonly code: number;
  constructor(status: number, code: number) {
    super(`Discord answered ${status} (${code})`);
    this.status = status;
    this.code = code;
  }
}

/** Speaks as the bot, or as a person when given their token. */
export async function discord<T>(method: string, path: string, options: { body?: unknown; bearer?: string } = {}): Promise<T> {
  const { discordBase, discordToken, liveUrl } = env();
  let response: Response;
  try {
    response = await fetch(`${discordBase}/api/v10${path}`, {
      method,
      headers: {
        authorization: options.bearer ? `Bearer ${options.bearer}` : `Bot ${discordToken}`,
        // Discord turns away anything that doesn't introduce itself like this.
        'user-agent': `DiscordBot (${liveUrl ?? 'https://localhost'}, 1)`,
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Problem('server', 'Discord is not answering. Try again in a minute.');
  }
  const answer = (await response.json().catch(() => null)) as (T & { code?: number }) | null;
  if (!response.ok) throw new DiscordRefusal(response.status, Number(answer?.code) || 0);
  return answer as T;
}

export interface Site {
  appId: string;
  publicKey: string; // hex
  ownerIds: string[];
  serverId: string | null;
  serverName: string | null;
  channelId: string | null;
  endpoint: string | null;
}

interface AppDetails {
  id: string;
  verify_key: string;
  owner?: { id: string };
  team?: { members: { user: { id: string } }[] } | null;
}

/** The app's own details. Asked from Discord once per bot token, and kept in the database. */
export async function site(): Promise<Site> {
  const { discordToken } = env();
  if (!discordToken) throw new Problem('server', 'This site is not set up yet: DISCORD_BOT_TOKEN is missing.');
  const tokenHash = hash(discordToken);
  const [row] = await db.query<SiteRow>('select * from one_inbox.site where token_hash = $1', [tokenHash]);
  if (row) return toSite(row);

  const app = await discord<AppDetails>('GET', '/applications/@me');
  const owners = app.team ? app.team.members.map((member) => member.user.id) : app.owner ? [app.owner.id] : [];
  // A new token for the same app changes nothing else. Another app starts afresh.
  const [saved] = await db.query<SiteRow>(
    `insert into one_inbox.site as s (token_hash, app_id, public_key, owner_ids) values ($1, $2, $3, $4)
     on conflict (only_one) do update set
       token_hash = excluded.token_hash, public_key = excluded.public_key, owner_ids = excluded.owner_ids,
       server_id = case when s.app_id = excluded.app_id then s.server_id end,
       server_name = case when s.app_id = excluded.app_id then s.server_name end,
       channel_id = case when s.app_id = excluded.app_id then s.channel_id end,
       endpoint = case when s.app_id = excluded.app_id then s.endpoint end,
       app_id = excluded.app_id, updated_at = now()
     returning *`,
    [tokenHash, app.id, app.verify_key, owners],
  );
  return toSite(saved!);
}

/** Is this person in the server the site is for? Before there is a server, only the app's owner is. */
export async function isMember(discordId: string): Promise<boolean> {
  const { serverId, ownerIds } = await site();
  if (!serverId) return ownerIds.includes(discordId);
  try {
    await discord('GET', `/guilds/${encodeURIComponent(serverId)}/members/${encodeURIComponent(discordId)}`);
    return true;
  } catch (error) {
    // Only when Discord says it about the person. A bot that was taken out of the server gets a 404 as well,
    // and that must not log everybody out.
    if (error instanceof DiscordRefusal && (error.code === 10007 || error.code === 10013)) return false;
    throw error;
  }
}

interface SiteRow {
  app_id: string;
  public_key: string;
  owner_ids: string[];
  server_id: string | null;
  server_name: string | null;
  channel_id: string | null;
  endpoint: string | null;
}

function toSite(row: SiteRow): Site {
  return {
    appId: row.app_id,
    publicKey: row.public_key,
    ownerIds: row.owner_ids,
    serverId: row.server_id,
    serverName: row.server_name,
    channelId: row.channel_id,
    endpoint: row.endpoint,
  };
}
