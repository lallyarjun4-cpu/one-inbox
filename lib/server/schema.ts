// The tables. To change them, add a new step at the end of STEPS: never edit one that is already live.

import type { Connection } from './db.ts';

const STEPS: string[] = [
  `
  -- One row: this site's Discord app, and where in Discord it lives.
  create table one_inbox.site (
    only_one boolean primary key default true check (only_one),
    token_hash text not null,                    -- the bot token the next three were read with
    app_id text not null,
    public_key text not null,
    owner_ids text[] not null,                   -- who may type /setup
    server_id text,
    server_name text,
    channel_id text,
    endpoint text,                               -- the address Discord sends button presses to
    updated_at timestamptz not null default now()
  );

  create table one_inbox.users (
    id uuid primary key default gen_random_uuid(),
    discord_id text not null unique,
    name text not null,
    show_pictures boolean not null default false,
    seen_at timestamptz not null default now(),  -- kept to the day, see session.ts
    created_at timestamptz not null default now()
  );

  -- A session is a random token in the browser. Only its hash is kept here.
  create table one_inbox.sessions (
    token_hash text primary key,
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    used_at timestamptz not null default now(),
    expires_at timestamptz not null
  );
  create index sessions_user on one_inbox.sessions (user_id);

  create table one_inbox.accounts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    ms_key text not null unique,                 -- '<tenant id>.<object id>' from Microsoft
    email text not null,
    nickname text,
    color smallint not null default 0,
    tokens text not null,                        -- sealed, see crypto.ts
    status text not null default 'ok' check (status in ('ok', 'reconnect', 'error')),
    problem text,
    total integer,
    synced_at timestamptz,
    -- How far syncing has got
    sync_link text,                              -- where to carry on; null: from the top
    sync_loading boolean not null default true,  -- still walking through the older mail
    sync_round integer not null default 1,       -- one higher each time it starts from the top
    lock_id uuid,
    lock_until timestamptz,
    wait_until timestamptz,                      -- Microsoft asked us to leave it alone until then
    created_at timestamptz not null default now()
  );
  create index accounts_user on one_inbox.accounts (user_id, created_at);

  create table one_inbox.messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    account_id uuid not null references one_inbox.accounts (id) on delete cascade,
    outlook_id text not null,
    from_name text not null,
    from_address text not null,                  -- lower case
    subject text not null,
    preview text not null,
    received_at timestamptz not null,
    is_read boolean not null,
    has_attachments boolean not null,
    place text not null default 'inbox' check (place in ('inbox', 'archive', 'trash')), -- moved from here
    touched_at timestamptz,                      -- when it was last changed from here
    box text not null check (box in ('inbox', 'promos')),
    sorted_by text not null default 'finder' check (sorted_by in ('finder', 'rule', 'hand')),
    why text,
    store text not null,
    store_key text not null,
    codes text[] not null default '{}',
    deal text,
    search text not null,                        -- everything search looks at, in lower case
    round integer not null,                      -- the accounts.sync_round that last saw it
    unique (account_id, outlook_id)
  );
  create index messages_box on one_inbox.messages (user_id, box, received_at desc, id desc) where place = 'inbox';
  create index messages_all on one_inbox.messages (user_id, received_at desc, id desc) where place = 'inbox';
  create index messages_account on one_inbox.messages (account_id, received_at desc, id desc) where place = 'inbox';
  create index messages_unread on one_inbox.messages (account_id, box) where place = 'inbox' and not is_read;
  create index messages_sender on one_inbox.messages (user_id, from_address);

  -- One row per code per email. The screen shows one line per store and code.
  create table one_inbox.offers (
    message_id uuid not null references one_inbox.messages (id) on delete cascade,
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    account_id uuid not null references one_inbox.accounts (id) on delete cascade,
    store text not null,
    store_key text not null,
    code text not null,                          -- as printed
    code_key text not null,                      -- in capitals, so save20 and SAVE20 are one code
    headline text not null,
    expires_on date,
    url text,
    received_at timestamptz not null,
    primary key (message_id, code_key)
  );
  create index offers_code on one_inbox.offers (user_id, store_key, code_key, received_at desc);

  -- Codes the person has used or removed. Outlives the emails they came in.
  create table one_inbox.code_marks (
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    store_key text not null,
    code_key text not null,
    status text not null check (status in ('used', 'hidden')),
    marked_at timestamptz not null default now(),
    primary key (user_id, store_key, code_key)
  );

  -- "Always put this sender in Promos" and the other way round.
  create table one_inbox.sender_rules (
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    address text not null,
    box text not null check (box in ('inbox', 'promos')),
    created_at timestamptz not null default now(),
    primary key (user_id, address)
  );

  -- Codes posted in the Discord channel, so the same one isn't posted twice.
  create table one_inbox.shares (
    store_key text not null,
    code_key text not null,
    user_id uuid references one_inbox.users (id) on delete set null,
    shared_at timestamptz not null default now(),
    primary key (store_key, code_key)
  );

  -- No policies on purpose: only the site's own connection can read any of this.
  alter table one_inbox.site enable row level security;
  alter table one_inbox.shares enable row level security;
  alter table one_inbox.users enable row level security;
  alter table one_inbox.sessions enable row level security;
  alter table one_inbox.accounts enable row level security;
  alter table one_inbox.messages enable row level security;
  alter table one_inbox.offers enable row level security;
  alter table one_inbox.code_marks enable row level security;
  alter table one_inbox.sender_rules enable row level security;
  `,
  `
  -- Codes somebody has been shown in Discord. "Grab promo codes" only gives them the others.
  create table one_inbox.codes_seen (
    user_id uuid not null references one_inbox.users (id) on delete cascade,
    offer_id text not null,                      -- store and code, see offers.ts
    last_day date,                               -- as it was then: a code sent again after that is new
    seen_at timestamptz not null,
    primary key (user_id, offer_id)
  );
  alter table one_inbox.codes_seen enable row level security;

  -- Somebody pressed "Add email" in Discord. Their message there changes once a mailbox is connected.
  create table one_inbox.adding (
    discord_id text primary key,
    token text not null,                         -- sealed. Discord takes it for 15 minutes
    until timestamptz not null
  );
  alter table one_inbox.adding enable row level security;
  `,
  `
  -- Mailboxes this site makes itself, see own.ts. They have no Outlook behind them.
  alter table one_inbox.accounts add column kind text not null default 'outlook' check (kind in ('outlook', 'own'));

  -- Every address ever given out. A row never goes, so nobody gets an address that was somebody else's.
  create table one_inbox.addresses (
    address text primary key,
    member text not null,                        -- who, as a hash: see memberKey in own.ts
    account_id uuid unique references one_inbox.accounts (id) on delete set null,
    closes_at timestamptz not null,
    warned_at timestamptz,
    created_at timestamptz not null default now()
  );
  create index addresses_member on one_inbox.addresses (member, closes_at);
  alter table one_inbox.addresses enable row level security;

  -- Members the owner doesn't let have an address.
  create table one_inbox.blocked (
    member text primary key,
    created_at timestamptz not null default now()
  );
  alter table one_inbox.blocked enable row level security;

  -- The emails themselves, for those mailboxes only: packed and sealed.
  create table one_inbox.letters (
    message_id uuid primary key references one_inbox.messages (id) on delete cascade,
    raw text not null,
    size integer not null
  );
  alter table one_inbox.letters enable row level security;
  `,
];

export async function migrate(connection: Connection): Promise<void> {
  if ((await stepsDone(connection)) >= STEPS.length) return;
  await connection.transaction(async (tx) => {
    // Two servers can start at the same moment. The second waits here, then finds nothing left to do.
    await tx.query('select pg_advisory_xact_lock(706172001)');
    await tx.script(`
      create schema if not exists one_inbox;
      create table if not exists one_inbox.steps (step integer primary key, done_at timestamptz not null default now());
      alter table one_inbox.steps enable row level security;
    `);
    for (let step = await stepsDone(tx); step < STEPS.length; step++) {
      await tx.script(STEPS[step]!);
      await tx.query('insert into one_inbox.steps (step) values ($1)', [step + 1]);
    }
  });
}

async function stepsDone(db: Pick<Connection, 'query'>): Promise<number> {
  const [table] = await db.query<{ there: boolean }>(`select to_regclass('one_inbox.steps') is not null as there`);
  if (!table?.there) return 0;
  const [row] = await db.query<{ step: number }>('select coalesce(max(step), 0)::int as step from one_inbox.steps');
  return row?.step ?? 0;
}
