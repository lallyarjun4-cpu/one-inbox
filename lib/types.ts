// The shapes shared by the server, the screens and the demo. Both sides are written against this
// file, so change it with care: whatever /api returns must match it exactly.

/** Where an email lives in the app. Outlook itself is never rearranged by this. */
export type Box = 'inbox' | 'promos';

export interface Person {
  name: string; // falls back to the address when the sender gave no name
  address: string; // lower case
}

export type AccountStatus =
  | 'ok' // connected and up to date
  | 'syncing' // connected, older mail is still being loaded
  | 'reconnect' // Microsoft wants the person to sign in to this mailbox again
  | 'error'; // the last check failed; it is tried again by itself

export interface Account {
  id: string;
  kind: 'outlook' | 'own'; // own: made by this site, on its own domain. It can only receive
  closesAt: string | null; // ISO time an address of the site's own stops working
  email: string;
  nickname: string | null; // what the person calls this mailbox, if they named it
  color: number; // 0 to 11, an index into the mailbox colours
  status: AccountStatus;
  problem: string | null; // one plain sentence when status is 'reconnect' or 'error'
  unread: number; // unread emails in the main inbox, promos not counted
  loaded: number; // emails loaded so far
  total: number | null; // emails in the Outlook inbox, when Outlook has told us
  syncedAt: string | null; // ISO time of the last successful check
}

export interface Settings {
  showPictures: boolean; // load pictures from the internet inside emails without asking
}

export interface Counts {
  inboxUnread: number;
  promosUnread: number;
  codes: number; // codes that can still be used
}

export interface Me {
  user: { id: string; name: string }; // the name they use on Discord
  accounts: Account[]; // oldest connection first
  settings: Settings;
  counts: Counts;
  canAdd: { outlook: boolean; own: boolean }; // connect an Outlook mailbox, get an address made here
  sharing: boolean; // there is a Discord channel to share codes in
}

export interface MessageSummary {
  id: string;
  accountId: string;
  from: Person;
  subject: string; // never empty: '(no subject)' when the email has none
  preview: string; // the first line or two, plain text
  receivedAt: string; // ISO time
  isRead: boolean;
  hasAttachments: boolean;
  box: Box;
  codes: string[]; // promo codes found in it, best first
  deal: string | null; // the main offer in a few words: '20% off orders over £50'
}

export interface Attachment {
  id: string;
  name: string;
  contentType: string;
  size: number; // bytes
  isInline: boolean; // a picture used inside the email
  contentId: string | null; // what the email's HTML calls it: <img src="cid:...">
  url: string; // same-site address that serves the file
}

export interface MessageDetail extends MessageSummary {
  to: Person[];
  cc: Person[];
  html: string; // straight from the sender. NOT safe: the screen cleans it before showing it
  attachments: Attachment[];
  outlookUrl: string | null; // opens the email in Outlook on the web
  canReply: boolean; // the site's own addresses can only receive
  why: string | null; // why it was sorted into Promos, in plain words
}

export interface MessageQuery {
  box: Box | 'all'; // 'all' is for searching everywhere
  accountId?: string;
  unread?: boolean; // true: only unread
  q?: string; // every word must appear in the sender, subject, preview, store or a code
  cursor?: string | null;
  limit?: number; // 1 to 100, 50 when left out
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null; // null: that was the last page
}

export type MessageAction =
  | 'read'
  | 'unread'
  | 'archive' // moves it to the mailbox's Archive folder in Outlook
  | 'trash' // moves it to Deleted Items in Outlook, never deletes it for good
  | 'restore' // undoes archive or trash: moves it back to the Outlook inbox
  | 'to-promos' // only changes where it shows in this app
  | 'to-inbox'; // only changes where it shows in this app

export interface ActionRequest {
  ids: string[]; // 1 to 200
  action: MessageAction;
  always?: boolean; // with to-promos or to-inbox: do the same for everything from these senders
}

export interface ActionResult {
  done: string[];
  failed: { id: string; message: string }[];
}

export interface Offer {
  id: string;
  messageId: string; // the newest email it came in
  accountIds: string[]; // every mailbox that was sent this code, newest first
  store: string; // 'Northway Outdoor'
  code: string;
  headline: string; // '20% off orders over £50'
  expiresOn: string | null; // YYYY-MM-DD, the last day it works; null when the email doesn't say
  url: string | null; // the shop link next to the code, when there is one
  subject: string; // subject of that newest email
  receivedAt: string; // ISO time of that newest email
  status: OfferStatus;
  shared: boolean; // somebody has shared this code in the Discord channel already
}

export type OfferStatus = 'active' | 'used' | 'hidden';

export interface OfferQuery {
  today: string; // YYYY-MM-DD where the person is
  show: 'active' | 'past'; // past: used, expired, or older than 90 days with no end date
  accountId?: string;
  q?: string;
}

export interface SyncResult {
  accounts: { id: string; state: 'done' | 'more' | 'busy' | 'reconnect' | 'error'; added: number }[];
  more: boolean; // a mailbox still has mail to load: call again straight away
}

export type ErrorCode =
  | 'signed-out' // 401
  | 'bad-request' // 400
  | 'forbidden' // 403
  | 'not-found' // 404
  | 'reconnect' // 409: that mailbox needs signing in to again
  | 'busy' // 503: Microsoft asked us to slow down
  | 'microsoft' // 502: Microsoft answered with something unexpected
  | 'server'; // 500

/** Every failed /api call answers with this and a matching HTTP status. */
export interface ApiError {
  error: { code: ErrorCode; message: string }; // message: one plain sentence for the person
}

/** What /?problem=... can say after coming back from Discord or Microsoft. */
export type SignInProblem =
  | 'cancelled' // they pressed Cancel or No at Discord or Microsoft
  | 'expired' // took too long, or came back in another browser
  | 'not-member' // not in the Discord server this site is for
  | 'somebody-else' // a link the bot made for one person, opened by another
  | 'taken' // that mailbox is connected to another person's inbox here
  | 'approval' // a work or school account that needs its IT admin to say yes
  | 'no-mailbox' // a Microsoft account with no Outlook mailbox
  | 'setup' // the site's own keys for Discord or Microsoft are wrong or out of date
  | 'discord' // anything else that went wrong at Discord's end
  | 'microsoft'; // anything else that went wrong at Microsoft's end

export interface SetupItem {
  key: string; // the setting's name, for example MICROSOFT_CLIENT_ID
  ok: boolean;
  problem: string | null; // one plain sentence when not ok
}

export interface SetupStatus {
  ready: boolean; // all it needs works, and a Discord server has been chosen
  items: SetupItem[];
  microsoftRedirect: string; // the exact addresses to paste into Microsoft's and Discord's app pages
  discordRedirect: string;
  inviteUrl: string | null; // adds the bot to a server. Null until the Discord settings work
  server: string | null; // the name of the server whose members can log in, once /setup was typed there
}
