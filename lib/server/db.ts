// The database: Postgres on the live site, a built-in one (PGlite) for tests and trying things out.

import { mkdir } from 'node:fs/promises';
import { rootCertificates } from 'node:tls';
import { env } from './env.ts';
import { Problem } from './http.ts';
import { migrate } from './schema.ts';
import { SUPABASE_CERTIFICATE } from './supabase-certificate.ts';

export interface Db {
  /** Parameters are $1, $2... Times come back as Date. Cast counts to int and dates to text in the SQL. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Connection extends Db {
  /** Several statements at once, no parameters. Only for building the tables. */
  script(sql: string): Promise<void>;
  transaction<T>(work: (tx: Omit<Connection, 'transaction' | 'close'>) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export const db: Db = {
  query: async (sql, params) => (await connection()).query(sql, params),
};

/** All or nothing. Use only `tx` inside: the built-in database waits forever for a second query outside it. */
export async function transaction<T>(work: (tx: Db) => Promise<T>): Promise<T> {
  return (await connection()).transaction(work);
}

export async function closeDatabase(): Promise<void> {
  const open = held.oneInboxDb;
  held.oneInboxDb = undefined;
  await (await open?.connection.catch(() => undefined))?.close();
}

// Kept on globalThis because Next loads this file more than once while developing.
const held = globalThis as { oneInboxDb?: { url: string; connection: Promise<Connection> } };

function connection(): Promise<Connection> {
  const url = env().databaseUrl;
  if (!url) throw new Problem('server', 'This site has no database yet.');
  if (held.oneInboxDb?.url !== url) {
    const opening = open(url);
    held.oneInboxDb = { url, connection: opening };
    // Don't hold on to a failure: the next request tries again.
    opening.catch(() => {
      if (held.oneInboxDb?.connection === opening) held.oneInboxDb = undefined;
    });
  }
  return held.oneInboxDb!.connection;
}

async function open(url: string): Promise<Connection> {
  const connection = url.startsWith('pglite:') ? await openBuiltIn(url) : await openPostgres(url);
  try {
    await migrate(connection);
  } catch (error) {
    await connection.close().catch(() => undefined);
    throw error;
  }
  return connection;
}

async function openPostgres(url: string): Promise<Connection> {
  const { Pool } = await import('pg');
  const pool = new Pool({
    ...address(url),
    max: 5,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 20_000,
    allowExitOnIdle: true,
  });
  // A connection that drops while nobody is using it is not a problem: the next query opens another.
  pool.on('error', () => undefined);

  return {
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    script: async (sql) => void (await pool.query(sql)),
    async transaction(work) {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query('begin');
        const result = await work({
          query: async (sql, params) => (await client.query(sql, params)).rows,
          script: async (sql) => void (await client.query(sql)),
        });
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(() => (broken = true));
        throw error;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

function address(url: string) {
  const parsed = new URL(url);
  const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(parsed.hostname);
  const unchecked = parsed.searchParams.get('sslmode') === 'no-verify';
  // These would win over the `ssl` below if they stayed in the address.
  for (const name of ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) {
    parsed.searchParams.delete(name);
  }
  return {
    connectionString: parsed.toString(),
    ssl: local ? false : { ca: [...rootCertificates, SUPABASE_CERTIFICATE], rejectUnauthorized: !unchecked },
  };
}

async function openBuiltIn(url: string): Promise<Connection> {
  const folder = url.slice('pglite:'.length);
  const inMemory = folder === '' || folder.startsWith('memory');
  if (!inMemory) await mkdir(folder, { recursive: true });
  // The name is put together here so it is left out of the live site.
  const name = ['@electric-sql', 'pglite'].join('/');
  const { PGlite } = (await import(/* turbopackIgnore: true */ /* @vite-ignore */ name)) as typeof import('@electric-sql/pglite');
  const pglite = await PGlite.create(inMemory ? undefined : folder);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pglite.query<T>(sql, params)).rows,
    script: async (sql) => void (await pglite.exec(sql)),
    transaction: (work) =>
      pglite.transaction((tx) =>
        work({
          query: async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows,
          script: async (sql) => void (await tx.exec(sql)),
        }),
      ),
    close: () => pglite.close(),
  };
}
