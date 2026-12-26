// What can be told about the site's settings just by looking at them: one plain sentence when one is
// missing or can't be right. Never quotes what was filled in.

import { SHORTEST_SECRET } from './crypto.ts';
import { env } from './env.ts';
import { isUuid } from './text.ts';

export const UNREADABLE = 'This address cannot be read. Symbols in the password usually cause that: change it to one with only letters and numbers.';

const CHECKS = {
  MICROSOFT_CLIENT_ID() {
    const { clientId } = env();
    if (!clientId) return 'Paste the Application (client) ID from the overview of your app at Microsoft.';
    if (!isUuid(clientId)) return 'This is not a client ID. Copy the Application (client) ID from the overview of your app at Microsoft: 32 letters and numbers with four dashes.';
    return null;
  },
  MICROSOFT_CLIENT_SECRET() {
    const { clientSecret } = env();
    if (!clientSecret) return 'Paste the Value of a client secret from Certificates & secrets at Microsoft.';
    if (clientSecret.includes('***')) return 'Microsoft only shows the whole Value once. Make a new client secret and copy its Value straight away.';
    if (isUuid(clientSecret)) return 'This is the Secret ID. Microsoft shows the Value next to it, and only once: make a new client secret and copy its Value.';
    return null;
  },
  DATABASE_URL() {
    const { databaseUrl } = env();
    if (!databaseUrl) return 'Paste the address of your Postgres database. It starts with postgresql://';
    if (databaseUrl.startsWith('pglite:')) return null;
    if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) return 'This is not the address of a database. The right one starts with postgresql://';
    if (/(\[|%5B)YOUR-(DATABASE-)?PASSWORD(\]|%5D)/i.test(databaseUrl)) return 'Put the password of your database in the place of [YOUR-PASSWORD], without the square brackets.';
    if (!readable(databaseUrl)) return UNREADABLE;
    return null;
  },
  DISCORD_BOT_TOKEN() {
    return env().discordToken ? null : 'Paste the token from the Bot page of your app at Discord.';
  },
  DISCORD_CLIENT_SECRET() {
    return env().discordSecret ? null : 'Paste the client secret from the OAuth2 page of your app at Discord.';
  },
  APP_SECRET() {
    const { appSecret } = env();
    if (!appSecret) return `Make up a long random text of at least ${SHORTEST_SECRET} characters. It locks the saved mailboxes, so keep it the same from then on.`;
    if (appSecret.length < SHORTEST_SECRET) return `This is too short. Use at least ${SHORTEST_SECRET} random characters.`;
    return null;
  },
  MAIL_DOMAIN() {
    const { mailDomain } = env();
    if (!mailDomain) return 'The web address you bought for the email addresses, such as example.com.';
    if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(mailDomain) || mailDomain.length > 200) return 'This is not a web address. It should look like example.com, without https:// or an @.';
    return null;
  },
  MAIL_SECRET() {
    const { mailSecret } = env();
    if (!mailSecret) return `Make up another long random text of at least ${SHORTEST_SECRET} characters. The mail program at Cloudflare needs the same one.`;
    if (mailSecret.length < SHORTEST_SECRET) return `This is too short. Use at least ${SHORTEST_SECRET} random characters.`;
    return null;
  },
};

/** Two ways to get mail in here. The site needs one of them, and can have both. */
export const WAYS_IN = {
  outlook: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
  own: ['MAIL_DOMAIN', 'MAIL_SECRET'],
} as const satisfies Record<string, readonly (keyof typeof CHECKS)[]>;

export function connectsOutlook(): boolean {
  return WAYS_IN.outlook.every((name) => !settingProblem(name));
}

export type Setting = keyof typeof CHECKS;
export const SETTINGS = Object.keys(CHECKS) as Setting[];

export function settingProblem(name: Setting): string | null {
  return CHECKS[name]();
}

/** Only no when it can't possibly work: the driver copes with some addresses that aren't quite right. */
function readable(address: string): boolean {
  if (!URL.canParse(address)) return false;
  // A # or / in the password ends the address too early. What comes after it, with the @, is then left over.
  const { pathname, hash } = new URL(address);
  return !`${pathname}${hash}`.includes('@');
}
