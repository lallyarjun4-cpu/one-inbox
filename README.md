# One Inbox

Connect all your emails into one big inbox, an unlimited amount, and it grabs promos for you.

One Inbox is a website and a bot for the members of one Discord server. Members log in with Discord and add their own Outlook, Hotmail, Live or Microsoft 365 mailboxes. No member can see another member's mail.

**[Set it up](docs/SETUP.md)**

## What it does

- Makes each member a brand new email address, if whoever runs it has a domain for that. One each, for six months, and it only receives.
- Shows all your mailboxes as one inbox. You can read, search, reply, archive and delete.
- Sorts emails that are selling something into a second inbox, Promos.
- Lists the promo codes it finds in any email, ready to copy.
- Puts buttons in a Discord channel: Get an email, Grab promo codes, Past promos, My inbox, Add email and Website. The answers are only shown to whoever pressed.
- Posts a code in that channel when a member chooses to share it.

## What it doesn't do

- It doesn't work with Gmail, Yahoo or iCloud. It only reads the Inbox folder, not Junk or other folders.
- It never asks for a mailbox password. People sign in on Microsoft's own page.
- It never deletes an email for good. Delete moves it to Deleted Items in Outlook.
- Sorting changes nothing in Outlook.
- It doesn't use AI. It follows [fixed rules](docs/PROMOS.md), and leaves an email in the inbox when unsure. It can miss a promo.

## What it stores, and where

Everything is in the site's own Postgres database (at Supabase, if you follow the guide), in a part called `one_inbox`:

- **People:** Discord id and name, their settings, and their logins as one-way scrambled text.
- **Mailboxes:** the address, a nickname and colour, and the keys from Microsoft. The keys are encrypted with `APP_SECRET`, which is not in the database.
- **Emails in the inbox:** sender, subject, first lines, time, read or not, whether there are attachments, which box it is in and why, and the promos found in it.
- **Choices:** codes seen, used, removed or shared, and which senders always go where.
- **The site:** its Discord app, server and channel.

The full text of an Outlook email and its attachments are never stored. They are fetched from Outlook when somebody opens the email. Emails sent to an address made by the site have no other home, so those are stored whole, encrypted, until the address closes.

What the bot answers passes through Discord: codes, and who the newest emails are from and what they are about. Never what an email says.

Anybody can delete everything about themselves on the Accounts page. Codes they shared stay in the Discord channel. Somebody who hasn't used the site or the bot for 90 days is deleted by itself. Whoever runs the site holds its keys, and could get at what is stored.

## Try it

The demo is at `/demo` on the site: the real screens with made-up mail, all inside your browser.

On a computer you need [Node.js](https://nodejs.org) 22.18 or newer, which runs the code.

```
npm install
npm run dev
```

Then open <http://localhost:3000/demo>.

The practice copy is the whole thing, with a pretend Discord, a pretend Microsoft and made-up mail:

```
node tests/e2e/practice.ts
```

It prints two addresses, one for the Discord channel and one for the website. Choose Sam Rowe whenever it asks who you are.

## Run the tests

```
npm test
```

They use the same pretend Discord and Microsoft, so no accounts are needed.

## Where things live

| Folder | What is in it |
|---|---|
| `lib/promo/` | The promo finder |
| `lib/server/` | Database, Discord, Microsoft sign-in, Outlook |
| `app/`, `components/`, `lib/client/` | The screens |
| `app/api/` | The addresses the screens and Discord call |
| `lib/demo/` | The demo |
| `tests/` | Tests, and the pretend Discord and Microsoft |

More in [how it works](docs/ARCHITECTURE.md). The settings are listed in [.env.example](.env.example).
