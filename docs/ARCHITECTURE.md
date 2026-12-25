# How One Inbox works

One Inbox connects any number of Outlook mailboxes (Outlook.com, Hotmail, Live, Microsoft 365) and
shows them as one inbox. Emails that are selling something are sorted into a second inbox, Promos,
and every promo code found in any email is listed there ready to copy.

- Next.js 16 (App Router), React 19, TypeScript, Postgres. Hosted on Vercel.
- `lib/types.ts` is the contract between server, screens and demo. `lib/promo/types.ts` is the
  contract of the promo finder.
- Nothing in the browser ever sees a Microsoft token.

## Where things live

| Path | What it is |
|---|---|
| `lib/promo/` | The promo finder. Pure functions, no Node or browser features, runs in both |
| `lib/server/` | Database, Microsoft sign-in, Outlook, syncing. Server only |
| `app/api/` | Thin route handlers over `lib/server` |
| `app/`, `components/`, `lib/client/` | The screens |
| `lib/demo/` | The demo: made-up mail and an in-browser stand-in for `/api` |
| `tests/fake-microsoft/` | A pretend Microsoft (sign-in and Outlook) for tests, written from Microsoft's docs |
| `tests/` | `promo/`, `server/`, `e2e/` |

## Settings (environment variables)

| Name | Needed | What it is |
|---|---|---|
| `MICROSOFT_CLIENT_ID` | yes | From the Microsoft app page |
| `MICROSOFT_CLIENT_SECRET` | yes | From the Microsoft app page. Lasts 24 months at most |
| `DATABASE_URL` | yes | Postgres address. `POSTGRES_URL` is used when this is missing. `pglite:<folder>` or `pglite:memory` uses the built-in test database |
| `APP_SECRET` | yes | At least 32 random characters. Locks the saved Microsoft tokens |
| `CRON_SECRET` | no | Protects the daily check. Vercel sends it as `Authorization: Bearer ...` |
| `OPEN_SIGNUPS` | no | `true` lets anybody start their own inbox here. Otherwise the first person to sign in owns the site |
| `APP_URL` | no | The site's address. Worked out from the request when missing |
| `MICROSOFT_LOGIN_BASE`, `MICROSOFT_GRAPH_BASE` | no | Tests only. Default `https://login.microsoftonline.com` and `https://graph.microsoft.com` |

With `NODE_ENV` other than `production` and no `DATABASE_URL`, use `pglite:.data/db`.

## Database

Postgres, in its own schema `one_inbox` (on Supabase the `public` schema is reachable from the
internet, this one is not). Row level security is switched on for every table with no policies, so
only the server's own connection can read them. The app creates and updates its tables by itself the
first time it runs, under an advisory lock, so there is no SQL to paste.

Tables: `users`, `accounts`, `messages`, `offers`, `code_marks`, `sender_rules`, `sessions`.

- `accounts.ms_key` is `<tenant id>.<object id>` from the ID token and is unique. People are
  recognised by this and never by email address (an address can be faked by another organisation).
- Tokens are stored encrypted (AES-256-GCM, key derived from `APP_SECRET`, bound to the account id).
- Email bodies are never stored. For each email: sender, subject, first lines, time, read or not,
  which box, and what the promo finder found. Bodies are fetched from Outlook when an email is opened.
- `code_marks` remembers "used" and "remove" per person, store and code, so a rescan or the same code
  in a new email does not bring it back.

## Inside lib/server

| File | What others call |
|---|---|
| `env.ts` | `env()` |
| `db.ts`, `schema.ts` | `db.query(sql, params)`, `transaction(tx => ...)`. The columns are explained in `schema.ts` |
| `http.ts` | `route(handler)`, `json(value)`, `Problem(code, message)`, `readBody(request)`, `siteOrigin(request)` |
| `crypto.ts` | `seal(text, purpose)`, `unseal(sealed, purpose)`, `randomToken()`, `hash(text)`, `equal(a, b)` |
| `session.ts` | `requirePerson(request): Promise<string>`: the id of the signed-in person, or a `signed-out` problem |
| `microsoft.ts` | Microsoft's sign-in pages: addresses, codes, refresh tokens |
| `tokens.ts` | `accessToken(accountId, refused?): Promise<string>`: one that works now. Pass the one Outlook just refused to get a new one. A mailbox that must sign in again is marked, and a `reconnect` problem thrown |
| `accounts.ts` | `listAccounts(userId): Promise<Account[]>`, `ownAccount(userId, accountId)`: the row, or `not-found` |
| `setup.ts`, `pages.ts` | `setupStatus()`, and what the pages ask |
| `graph.ts` | `graph(accountId)`: calls to Outlook for one mailbox |
| `sync.ts` | `syncPerson(userId)`, `syncEverybody()`, `startOver(accountId)` |
| `messages.ts`, `actions.ts`, `reply.ts`, `attachments.ts` | listing, reading, moving and answering emails |
| `offers.ts` | `listOffers(userId, query)`, `markOffer(userId, id, status)`, `countCodes(userId, today): Promise<number>` |

Emails moved from here keep their row for a while (`messages.place`) so it can be undone. Archiving an
email here keeps its codes listed. Deleting it here, or taking it out of the Inbox in Outlook, removes
them. A check that was already under way when somebody pressed a button must not undo what they did
(`messages.touched_at`).

## Signing in

There is no separate password: signing in with any connected Outlook mailbox opens the inbox.

1. `GET /api/auth/start?intent=signin|add|reconnect[&account=<id>]` makes state, nonce and a PKCE
   verifier, keeps them in a sealed HttpOnly cookie for 10 minutes and sends the browser to Microsoft
   (`/common/oauth2/v2.0/authorize`, `response_type=code`, `response_mode=query`,
   `prompt=select_account`, S256). `reconnect` also sends `login_hint`. Scopes:
   `openid profile email offline_access User.Read Mail.ReadWrite Mail.Send`.
2. `GET /api/auth/callback` checks state, swaps the code for tokens, checks the ID token's `aud`,
   `iss`, `exp`, `nonce`, reads `tid` and `oid`, reads `/me` and the inbox folder.
3. Who is this?
   - mailbox already connected: sign in as its owner (when adding while signed in as somebody else: `taken`)
   - adding while signed in: connect it to the signed-in person. The person signed in now must be the
     one who pressed the button
   - nobody owns the site yet, or `OPEN_SIGNUPS=true`: new person, first mailbox
   - otherwise: `private`
4. Back to `/` with `?added=<account id>`, or `?problem=<SignInProblem>`.

Sessions are random tokens in an HttpOnly, SameSite=Lax cookie, stored hashed, 60 days, renewed while
used. Every request that changes something must come from this site (Origin / Sec-Fetch-Site).
Disconnecting the last mailbox deletes the person and frees the site.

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
| `PATCH /api/settings` `Partial<Settings>` | `Settings` |
| `PATCH /api/accounts/:id` `{ nickname?: string or null, color?: number }` | `Account` |
| `DELETE /api/accounts/:id` | `{ signedOut: boolean }` (true when it was the last one) |
| `POST /api/accounts/:id/rescan` | `{ ok: true }` starts loading that mailbox again from the top |
| `GET /api/messages?box=&accountId=&unread=1&q=&cursor=&limit=` | `Page<MessageSummary>` newest first |
| `GET /api/messages/:id` | `MessageDetail` |
| `POST /api/messages/actions` `ActionRequest` | `ActionResult` |
| `POST /api/messages/:id/reply` `{ text: string, all?: boolean }` | `{ ok: true }` |
| `GET /api/messages/:id/attachments/:attachmentId` | the file |
| `GET /api/offers?today=&show=&accountId=&q=` | `{ items: Offer[] }`: active ones ending soonest first, then the ones with no end date, newest first. past ones newest first |
| `PATCH /api/offers/:id` `{ status: OfferStatus }` | `Offer` |
| `POST /api/sync` | `SyncResult` |
| `POST /api/auth/signout` `{ everywhere?: boolean }` | `{ ok: true }` |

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
