# How One Inbox works

One Inbox is for the members of a Discord server. Each member logs in with Discord, connects any number
of their own Outlook mailboxes (Outlook.com, Hotmail, Live, Microsoft 365) and sees them as one inbox.
Emails that are selling something are sorted into a second inbox, Promos, and every promo code found in
any email is listed there ready to copy. Nobody can see anybody else's mail.

- Next.js 16 (App Router), React 19, TypeScript, Postgres. Hosted on Vercel.
- `lib/types.ts` is the contract between server, screens and demo. `lib/promo/types.ts` is the
  contract of the promo finder.
- Nothing in the browser ever sees a Microsoft token.

## Where things live

| Path | What it is |
|---|---|
| `lib/promo/` | The promo finder. Pure functions, no Node or browser features, runs in both |
| `lib/server/` | Database, Discord, Microsoft sign-in, Outlook, syncing. Server only |
| `app/api/` | Thin route handlers over `lib/server` |
| `app/`, `components/`, `lib/client/` | The screens |
| `lib/demo/` | The demo: made-up mail and an in-browser stand-in for `/api` |
| `tests/fake-microsoft/`, `tests/fake-discord/` | A pretend Microsoft and Discord for tests, written from their own docs |
| `tests/` | `promo/`, `server/`, `e2e/` |

## Settings (environment variables)

| Name | Needed | What it is |
|---|---|---|
| `MICROSOFT_CLIENT_ID` | yes | From the Microsoft app page |
| `MICROSOFT_CLIENT_SECRET` | yes | From the Microsoft app page. Lasts 24 months at most |
| `DATABASE_URL` | yes | Postgres address. `POSTGRES_URL` is used when this is missing. `pglite:<folder>` or `pglite:memory` uses the built-in test database |
| `DISCORD_BOT_TOKEN` | yes | From the Discord app page. The app's id and public key are read from Discord with it |
| `DISCORD_CLIENT_SECRET` | yes | From the Discord app page |
| `APP_SECRET` | yes | At least 32 random characters. Locks the saved Microsoft tokens |
| `CRON_SECRET` | no | Protects the daily check. Vercel sends it as `Authorization: Bearer ...` |
| `MAIL_DOMAIN`, `MAIL_SECRET` | this or Microsoft | Lets the bot make email addresses, see below |
| `APP_URL` | no | The site's address. Worked out from the request, or from Vercel, when missing |
| `MICROSOFT_LOGIN_BASE`, `MICROSOFT_GRAPH_BASE`, `DISCORD_BASE` | no | Tests only. Default `https://login.microsoftonline.com`, `https://graph.microsoft.com` and `https://discord.com` |

With `NODE_ENV` other than `production` and no `DATABASE_URL`, use `pglite:.data/db`.

## Database

Postgres, in its own schema `one_inbox` (on Supabase the `public` schema is reachable from the
internet, this one is not). Row level security is switched on for every table with no policies, so
only the server's own connection can read them. The app creates and updates its tables by itself the
first time it runs, under an advisory lock, so there is no SQL to paste.

Tables: `site`, `users`, `sessions`, `accounts`, `messages`, `offers`, `code_marks`, `sender_rules`,
`shares`, `codes_seen`, `adding`, `addresses`, `blocked`, `letters`.

- `site` has one row: the Discord app, the server whose members can log in, and the channel codes are
  shared in.
- `users.discord_id` says who somebody is.
- `accounts.ms_key` is `<tenant id>.<object id>` from the ID token and is unique. Mailboxes are
  recognised by this and never by email address (an address can be faked by another organisation).
- Tokens are stored encrypted (AES-256-GCM, key derived from `APP_SECRET`, bound to the account id).
- Outlook email bodies are never stored. For each email: sender, subject, first lines, time, read or not,
  which box, and what the promo finder found. Bodies are fetched from Outlook when an email is opened.
- `code_marks` remembers "used" and "remove" per person, store and code, so a rescan or the same code
  in a new email does not bring it back.
- `codes_seen` remembers which codes somebody has been shown in Discord.
- Somebody who has not opened the site or used the bot for 90 days (`users.seen_at`) is deleted by the
  daily check, with everything about them. Their mail in Outlook is untouched.

## The site's own addresses

`lib/server/own.ts`. An account of kind `own` has no Outlook behind it, so it is left out of syncing, and
actions on its mail only change our tables. Mail arrives at Cloudflare, `docs/mail-worker.js` posts it
as it is to `/api/mail` with `MAIL_SECRET`, and it goes through the same `toRow` and `insert` as Outlook
mail. The raw email is kept in `letters`, gzipped and sealed with a key for that mailbox and email.

- One open address per Discord member, six months. `addresses` rows are never deleted, so an address is
  never given out twice, and closing one early gives no new one before its time is up. The member is a
  hash with `APP_SECRET` in it, because the row outlives "Delete everything".
- The time of an email is when it came in, never the date in it.
- The daily check warns people by direct message two weeks before, and deletes what is over.
- The owner's `/email` command blocks a member. Blocked and closed addresses refuse mail at once.
- The site needs Microsoft's two settings or the two `MAIL_` ones to open, not both.

## Inside lib/server

| File | What others call |
|---|---|
| `env.ts` | `env()` |
| `db.ts`, `schema.ts` | `db.query(sql, params)`, `transaction(tx => ...)`. The columns are explained in `schema.ts` |
| `http.ts` | `route(handler)`, `json(value)`, `Problem(code, message)`, `readBody(request)`, `siteOrigin(request)` |
| `crypto.ts` | `seal(text, purpose)`, `unseal(sealed, purpose)`, `randomToken()`, `hash(text)`, `equal(a, b)` |
| `session.ts` | `requirePerson(request): Promise<string>`: the id of the signed-in person, or a `signed-out` problem |
| `discord.ts` | `discord(method, path, options)`: calls to Discord. `site()`: the `site` row. `isMember(discordId)` |
| `login.ts` | Logging in with Discord |
| `bot.ts`, `panel.ts` | What the bot does with a press, and the words and buttons it answers with |
| `grab.ts` | Which codes are new to somebody in Discord, and which are past |
| `share.ts` | Posting one code in the channel |
| `microsoft.ts` | Microsoft's sign-in pages: addresses, codes, refresh tokens |
| `tokens.ts` | `accessToken(accountId, refused?): Promise<string>`: one that works now. Pass the one Outlook just refused to get a new one. A mailbox that must sign in again is marked, and a `reconnect` problem thrown |
| `accounts.ts` | `listAccounts(userId): Promise<Account[]>`, `ownAccount(userId, accountId)`: the row, or `not-found` |
| `setup.ts`, `pages.ts` | `setupStatus()`, `currentUser()`: what the pages ask |
| `graph.ts` | `graph(accountId)`: calls to Outlook for one mailbox |
| `sync.ts` | `syncPerson(userId)`, `syncEverybody()`, `startOver(accountId)` |
| `messages.ts`, `actions.ts`, `reply.ts`, `attachments.ts` | listing, reading, moving and answering emails |
| `offers.ts` | `listOffers(userId, query)`, `markOffer(userId, id, status)`, `countCodes(userId, today): Promise<number>` |

Emails moved from here keep their row for a while (`messages.place`) so it can be undone. Archiving an
email here keeps its codes listed. Deleting it here, or taking it out of the Inbox in Outlook, removes
them. A check that was already under way when somebody pressed a button must not undo what they did
(`messages.touched_at`).

## Logging in

People log in with Discord. There are no passwords here.

1. `GET /api/auth/discord` makes state and a PKCE verifier, keeps them in a sealed HttpOnly cookie for
   10 minutes and sends the browser to Discord (`/oauth2/authorize`, `response_type=code`,
   `scope=identify`, `prompt=none`, S256).
2. `GET /api/auth/discord/callback` checks state, swaps the code for a token, reads `/users/@me`, and
   asks the bot whether that person is in the server (`isMember`). Not in it: `not-member`. The token
   is not kept.
3. The Discord id says who it is. The first time makes them an empty inbox.
4. Back to `/`, or `/?problem=<SignInProblem>`.

Until `/setup` has been typed in a server, only the owner of the Discord app can log in.

Sessions are random tokens in an HttpOnly, SameSite=Lax cookie, stored hashed, 60 days, renewed at most
once a day while used. Renewing asks the bot again: somebody who has left the server is signed out
everywhere. (When Discord can't be reached they stay signed in, and it is asked the next time.) Every
request that changes something must come from this site (Origin / Sec-Fetch-Site).

`DELETE /api/me` deletes the person and everything about them, at once.

## Connecting an Outlook mailbox

The only way in is Microsoft's own page, where the owner of the mailbox signs in and says yes. On
purpose there is no other: nothing here takes a mailbox password, a token from somewhere else, a list of
accounts, or adds a mailbox for somebody.

1. `GET /api/auth/microsoft[?account=<id>]`, signed in, makes state, nonce and a PKCE verifier in a
   sealed cookie as above and sends the browser to Microsoft (`/common/oauth2/v2.0/authorize`,
   `response_type=code`, `response_mode=query`, `prompt=select_account`, S256). With `account` (one that
   needs signing in to again) also `login_hint`. Scopes:
   `openid profile email offline_access User.Read Mail.ReadWrite Mail.Send`.
2. `GET /api/auth/microsoft/callback` checks state and that the same person is still signed in, swaps the
   code for tokens, checks the ID token's `aud`, `iss`, `exp`, `nonce`, reads `tid` and `oid`, reads `/me`
   and the inbox folder.
3. A mailbox that is new here is connected to that person. One they already have gets its new tokens. One
   that belongs to somebody else: `taken`.
4. Back to `/?added=<account id>`, or `/?problem=<SignInProblem>`.

## The Discord bot

A Discord app with a bot, no program running all the time: Discord sends what people press to
`POST /api/discord`, signed (`X-Signature-Ed25519`, `X-Signature-Timestamp`; a wrong signature is a 401),
and the answer has to be back within three seconds.

- The site sets the app up by itself (`POST /api/discord/connect`, from the setup page): it registers
  `/setup` and its own address with Discord.
- `/setup`, typed by the owner of the Discord app in the channel where people should log in, makes that
  the server and the channel, and posts the panel there: what this is, and five buttons.
- **Grab promo codes** gives every code they haven't seen yet: the store, what it does, the code, its last
  day and when it was sent. Seven on a page. What has been on the screen counts as seen and moves to Past
  promos; pages nobody looked at stay new. Pressed again it gives only what is new since, or says that
  there is nothing. The same code in a newer email is not new, unless it had run out before.
- **Past promos** has the codes they have seen and the ones that had run out before anybody grabbed them:
  what they did, when they were sent, and whether they still work.
- **My inbox** has the newest emails: sender, subject, time, which mailbox, and a link that opens the email
  on the site. What an email says is never sent to Discord.
- **Add email** connects a mailbox without a visit to the site first. The answer has a link to
  `/api/auth/microsoft?member=<their Discord id>`. A browser that isn't logged in as that person goes to
  Discord's login first, comes back as them or not at all (`somebody-else`), and carries on to Microsoft's
  page. So a link that is passed on can't put anybody's mail in the wrong inbox. Once the mailbox is
  connected, the same message in Discord says so: `adding` keeps what is needed for that, sealed, for 14
  minutes. Mailboxes that need signing in to again have a link of their own.
- **Website** is a link to the site.
- Everybody can see the panel, so it never changes. An answer is always a message that only the person who
  pressed can see (ephemeral), and only such a message may be changed by a later press (`reply` in
  `bot.ts`).
- Grab and My inbox check the mailboxes first when that was more than half a minute ago: nobody may have the
  site open. When that takes long, Discord shows "thinking" and the answer follows.
- A press counts only in the server that was set up. Discord says who pressed, so nobody has to log in for
  the bot. Without a mailbox, every button answers with the way to add one.
- **Sharing a code** (`POST /api/offers/:id/share`) is always somebody's own choice, one code at a time, ten
  a day at most. The bot posts the store, the code, what it is for, its last day and who shared it in the
  channel. Never the link in the email: those are often personal.
- Nothing from an email may ping anybody or format the message (`allowed_mentions: { parse: [] }`,
  markdown escaped).

## Syncing

`POST /api/sync` checks all of the person's mailboxes, several at once, least recently checked first,
within a time budget. The screen calls it on opening, every minute while visible, and again straight
away while `more` is true. `GET /api/cron/sync` does the same for everybody once a day, which also
keeps the 90 day refresh tokens alive.

Per mailbox, holding a lock that expires by itself:

1. First load: walk the Inbox with a delta query, newest first
   (`/me/mailFolders/inbox/messages/delta?$select=...&$orderby=receivedDateTime desc`), saving after
   every page so it can stop and carry on. No `$filter` (Outlook stops at 5,000 emails with one).
   While this is going on, every sync first fetches the newest emails directly, so new mail shows at once.
2. After that: follow the saved delta link for what is new, changed or gone. A changed email can come
   back with only a few fields (`id` and `isRead`): change only what is there. `@removed` means it left
   the Inbox.
3. If Outlook has forgotten the delta link (410, `syncStateNotFound`, `resyncRequired`), start again
   from the top without emptying the screen: rows not seen again by the end are deleted.
4. 429 and 503: wait as long as `Retry-After` says if that is short, otherwise stop and try next time.
   `invalid_grant`: the mailbox needs reconnecting.

Requests use `Prefer: IdType="ImmutableId"` so an email keeps its id when it moves folder. Links
handed back by Outlook are only followed when they point at the Graph address we were set up with.

Each new email is read once by the promo finder. Order of say: moved by hand, then the person's rule
for that sender, then the finder.

## API

All answers are JSON in the shapes of `lib/types.ts`; failures are `ApiError`.

| Call | Answer |
|---|---|
| `GET /api/me?today=YYYY-MM-DD` | `Me` |
| `DELETE /api/me` | `{ ok: true }` deletes the person and everything about them, and signs out |
| `PATCH /api/settings` `Partial<Settings>` | `Settings` |
| `PATCH /api/accounts/:id` `{ nickname?: string or null, color?: number }` | `Account` |
| `DELETE /api/accounts/:id` | `{ ok: true }` disconnects it and deletes its mail and codes here |
| `POST /api/accounts/:id/rescan` | `{ ok: true }` starts loading that mailbox again from the top |
| `GET /api/messages?box=&accountId=&unread=1&q=&cursor=&limit=` | `Page<MessageSummary>` newest first |
| `GET /api/messages/:id` | `MessageDetail` |
| `POST /api/messages/actions` `ActionRequest` | `ActionResult` |
| `POST /api/messages/:id/reply` `{ text: string, all?: boolean }` | `{ ok: true }` |
| `GET /api/messages/:id/attachments/:attachmentId` | the file |
| `GET /api/offers?today=&show=&accountId=&q=` | `{ items: Offer[] }`: active ones ending soonest first, then the ones with no end date, newest first. past ones newest first |
| `PATCH /api/offers/:id` `{ status: OfferStatus }` | `Offer` |
| `POST /api/offers/:id/share` | `Offer`, once it is in the Discord channel |
| `POST /api/sync` | `SyncResult` |
| `POST /api/auth/signout` `{ everywhere?: boolean }` | `{ ok: true }` |
| `POST /api/discord/connect` | `{ ok: true }` for the setup page, see above |
| `POST /api/discord` | what Discord expects, see above |

One code sent by one store to several mailboxes, or several times, is one `Offer`.

## The promo finder

`readPromos(email: EmailInput): PromoResult`. Rules, not AI: free, private, instant, the same answer
every time. Losing a real email in Promos is worse than leaving a promo in the inbox, so receipts,
deliveries, bookings, bills, security codes and people writing personally always stay in the inbox,
even with a promo code inside.

## The demo

`/demo` runs the real screens over `lib/demo`, which keeps everything in the browser. The mail in it
is made up, and its codes are found by the real promo finder.

## House rules

- Words on screen are plain and short, sentence case, no jargon. Errors say what happened and what to do.
- Comments say why, in plain English. Small files, no clever abstractions, no unused options.
- Nobody's real name, email or shop in code, tests or sample mail. Made-up shops, `.example` addresses.
- TypeScript runs straight in Node (`node file.ts`), so: `import type` for types, `.ts` in relative
  imports inside `lib/` and `tests/`, no enums or parameter properties.
