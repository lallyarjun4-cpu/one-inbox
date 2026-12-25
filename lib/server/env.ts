// The site's settings, from environment variables. Read fresh every time so tests can change them.

export interface Env {
  clientId: string;
  clientSecret: string;
  databaseUrl: string;
  appSecret: string;
  cronSecret: string;
  openSignups: boolean;
  appUrl: string | null; // https://inbox.example, no path
  loginBase: string;
  graphBase: string;
}

export function env(): Env {
  const get = (name: string) => (process.env[name] ?? '').trim();
  const builtIn = process.env.NODE_ENV === 'production' ? '' : 'pglite:.data/db';
  return {
    clientId: get('MICROSOFT_CLIENT_ID'),
    clientSecret: get('MICROSOFT_CLIENT_SECRET'),
    databaseUrl: get('DATABASE_URL') || get('POSTGRES_URL') || builtIn,
    appSecret: get('APP_SECRET'),
    cronSecret: get('CRON_SECRET'),
    openSignups: get('OPEN_SIGNUPS').toLowerCase() === 'true',
    appUrl: origin(get('APP_URL')),
    loginBase: origin(get('MICROSOFT_LOGIN_BASE')) ?? 'https://login.microsoftonline.com',
    graphBase: origin(get('MICROSOFT_GRAPH_BASE')) ?? 'https://graph.microsoft.com',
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
