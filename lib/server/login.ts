// Logging in with Discord. All that is kept is who they are: the id, and the name they go by there.

import { db } from './db.ts';
import { discord, DiscordRefusal, isMember, site } from './discord.ts';
import { env } from './env.ts';
import { startSession } from './session.ts';
import { settingProblem } from './settings.ts';
import { oneLine } from './text.ts';
import { endTrip, redirectUri, startTrip, Stopped, travel } from './trip.ts';

const ISSUER = 'https://discord.com'; // Discord signs its answers with this

export function leaveForDiscord(request: Request): Promise<Response> {
  return travel('discord', (cookies) => discordPage(request, cookies));
}

/** The address of Discord's own page. `about.member`: only this person may come back from it. */
export async function discordPage(request: Request, cookies: string[], about: { member?: string; next?: string } = {}): Promise<string> {
  if (settingProblem('DISCORD_BOT_TOKEN') || settingProblem('DISCORD_CLIENT_SECRET') || settingProblem('APP_SECRET')) {
    throw new Stopped('setup', 'a setting for logging in is missing');
  }
  const { appId } = await asBot(site());
  const trip = startTrip(request, 'discord', cookies, about);
  const page = new URL(`${env().discordBase}/oauth2/authorize`);
  page.search = new URLSearchParams({
    client_id: appId,
    response_type: 'code',
    redirect_uri: redirectUri(request, 'discord'),
    scope: 'identify',
    prompt: 'none', // whoever said yes before goes straight through
    state: trip.state,
    code_challenge: trip.challenge,
    code_challenge_method: 'S256',
  }).toString();
  return page.href;
}

export function backFromDiscord(request: Request): Promise<Response> {
  return travel('discord', async (cookies) => {
    const trip = endTrip(request, 'discord', cookies);
    if (!trip) throw new Stopped('expired', 'no such trip');
    const answer = new URL(request.url).searchParams;
    if ((answer.get('iss') ?? ISSUER) !== ISSUER) throw new Stopped('discord', 'the answer did not come from Discord');
    const code = answer.get('code');
    if (answer.get('error') === 'access_denied') throw new Stopped('cancelled', 'they pressed Cancel');
    if (!code || answer.has('error')) throw new Stopped('discord', 'Discord did not let them through');

    const token = await swapCode(code, trip.verifier, redirectUri(request, 'discord'));
    const user = await discord<{ id?: unknown; username?: unknown; global_name?: unknown }>('GET', '/users/@me', { bearer: token });
    if (typeof user?.id !== 'string' || !/^\d{5,25}$/.test(user.id)) throw new Stopped('discord', 'Discord did not say who they are');
    // A link from the bot is for whoever pressed the button there, and nobody else. Passed on, it would
    // log somebody in for a trip that isn't theirs.
    if (trip.member && trip.member !== user.id) throw new Stopped('somebody-else', 'the link was made for somebody else');
    if (!(await asBot(isMember(user.id)))) throw new Stopped('not-member', 'not in the server');

    const names = [user.global_name, user.username].map((name) => oneLine(String(name ?? ''), 100));
    const [row] = await db.query<{ id: string }>(
      `insert into one_inbox.users (discord_id, name) values ($1, $2)
       on conflict (discord_id) do update set name = excluded.name, seen_at = now() returning id`,
      [user.id, names.find(Boolean) ?? 'Somebody'],
    );
    cookies.push(await startSession(request, row!.id));
    return trip.next ?? '/';
  });
}

/** Discord turning the bot itself away means the site's own token is no good. */
function asBot<T>(work: Promise<T>): Promise<T> {
  return work.catch((error) => {
    throw error instanceof DiscordRefusal && error.status === 401 ? new Stopped('setup', 'Discord does not accept DISCORD_BOT_TOKEN') : error;
  });
}

async function swapCode(code: string, verifier: string, redirect: string): Promise<string> {
  const { status, token, error } = await askForToken({ code, code_verifier: verifier, redirect_uri: redirect });
  if (token) return token;
  if (error === 'invalid_client') throw new Stopped('setup', 'Discord does not accept DISCORD_CLIENT_SECRET');
  if (error === 'invalid_grant') throw new Stopped('expired', 'the code was used before or is too old');
  throw new Stopped('discord', `swapping the code got a ${status}`);
}

/** Does Discord accept the client secret? It looks at that before it looks at the code, so any code will do.
 *  Null when it didn't say. */
export async function secretWorks(redirect: string): Promise<boolean | null> {
  const { status, error } = await askForToken({ code: 'only-checking', redirect_uri: redirect });
  return error === 'invalid_client' ? false : status >= 400 && status < 500 && status !== 429 ? true : null;
}

/** Status 0: no answer. */
async function askForToken(form: Record<string, string>): Promise<{ status: number; token: string | null; error: string }> {
  const { discordBase, discordSecret, liveUrl } = env();
  const { appId } = await asBot(site());
  try {
    const response = await fetch(`${discordBase}/api/oauth2/token`, {
      method: 'POST',
      headers: { 'user-agent': `DiscordBot (${liveUrl ?? 'https://localhost'}, 1)` },
      body: new URLSearchParams({ client_id: appId, client_secret: discordSecret, grant_type: 'authorization_code', ...form }),
      redirect: 'error', // the secret goes to Discord and nowhere else
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    const answer = (await response.json().catch(() => null)) as { access_token?: unknown; error?: unknown } | null;
    const token = response.ok && typeof answer?.access_token === 'string' ? answer.access_token : null;
    return { status: response.status, token, error: String(answer?.error ?? '') };
  } catch {
    return { status: 0, token: null, error: '' };
  }
}
