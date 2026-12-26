// The site's settings, from environment variables. Read fresh every time so tests can change them.

export interface Env {
  clientId: string;
  clientSecret: string;
  databaseUrl: string;
  discordToken: string;
  discordSecret: string;
  appSecret: string;
  cronSecret: string;
  mailDomain: string; // where the site makes addresses of its own: 'inbox.example'
  mailSecret: string;
  appUrl: string | null; // https://inbox.example, no path
  liveUrl: string | null; // the same, or what Vercel says the live site's address is
  loginBase: string;
  graphBase: string;
  discordBase: string;
}

export function env(): Env {
  const get = (name: string) => (process.env[name] ?? '').trim();
  const builtIn = process.env.NODE_ENV === 'production' ? '' : 'pglite:.data/db';
  return {
    clientId: get('MICROSOFT_CLIENT_ID'),
    clientSecret: get('MICROSOFT_CLIENT_SECRET'),
    databaseUrl: get('DATABASE_URL') || get('POSTGRES_URL') || builtIn,
    discordToken: get('DISCORD_BOT_TOKEN'),
    discordSecret: get('DISCORD_CLIENT_SECRET'),
    appSecret: get('APP_SECRET'),
    cronSecret: get('CRON_SECRET'),
    mailDomain: get('MAIL_DOMAIN').toLowerCase().replace(/^@/, ''),
    mailSecret: get('MAIL_SECRET'),
    appUrl: origin(get('APP_URL')),
    liveUrl: origin(get('APP_URL')) ?? origin(get('VERCEL_PROJECT_PRODUCTION_URL')),
    loginBase: origin(get('MICROSOFT_LOGIN_BASE')) ?? 'https://login.microsoftonline.com',
    graphBase: origin(get('MICROSOFT_GRAPH_BASE')) ?? 'https://graph.microsoft.com',
    discordBase: origin(get('DISCORD_BASE')) ?? 'https://discord.com',
  };
}

function origin(value: string): string | null {
  if (!value) return null;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).origin;
  } catch {
    return null;
  }
}
