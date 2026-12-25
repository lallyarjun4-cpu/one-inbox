// The handle tests use to drive the pretend Microsoft.

export interface FakePerson { name: string; address: string }

export interface FakeAttachment {
  name: string;
  contentType: string;
  content: Uint8Array | string;
  isInline?: boolean;
  contentId?: string;
}

export interface FakeEmail {
  from: FakePerson;
  subject?: string;
  html?: string; // html or text, not both
  text?: string;
  receivedAt: string | Date;
  isRead?: boolean;
  to?: FakePerson[]; // the mailbox itself when left out
  cc?: FakePerson[];
  attachments?: FakeAttachment[];
}

export interface FakeMailbox {
  email: string;
  name: string;
  kind?: 'personal' | 'work'; // personal when left out
  hasMailbox?: boolean; // false: a Microsoft account with no Outlook mailbox
  needsApproval?: boolean; // a work account whose IT admin has to agree first
  emails?: FakeEmail[];
}

export interface StoredEmail { id: string; subject: string; isRead: boolean; receivedAt: string; folder: string }
export interface SentEmail { from: string; to: string[]; cc: string[]; subject: string; html: string; inReplyTo: string | null }
export interface SeenRequest { method: string; path: string; mailbox: string | null; status: number; prefer: string[] }

export interface FakeMicrosoft {
  /** http://127.0.0.1:<port>. Serves both the sign-in pages and Graph. */
  origin: string;
  clientId: string;
  clientSecret: string;

  addMailbox(mailbox: FakeMailbox): void;
  /** Presses a mailbox in the account picker for an authorize address the app produced.
   *  Returns the address Microsoft would send the browser back to. */
  pick(authorizeUrl: string, email: string): Promise<string>;
  /** Presses Cancel instead. */
  cancel(authorizeUrl: string): Promise<string>;

  /** New mail arrives. Returns its id. */
  deliver(mailbox: string, email: FakeEmail): string;
  /** Somebody changes things in another app, such as Outlook on their phone. */
  setRead(mailbox: string, id: string, isRead: boolean): void;
  move(mailbox: string, id: string, folder: 'inbox' | 'archive' | 'deleteditems'): void;
  erase(mailbox: string, id: string): void;

  list(mailbox: string, folder?: 'inbox' | 'archive' | 'deleteditems' | 'drafts' | 'sentitems'): StoredEmail[];
  sent(mailbox: string): SentEmail[];

  expireAccessTokens(mailbox: string): void; // next Graph call: 401
  revoke(mailbox: string): void; // refresh: invalid_grant, until they sign in again
  forgetDelta(mailbox: string): void; // delta links handed out so far: 410
  /** The next `times` Graph calls for this mailbox fail with this status. */
  fail(mailbox: string, options: { times: number; status: 429 | 500 | 502 | 503 | 504; retryAfter?: number }): void;
  setClientSecret(secret: string): void; // the old one then gets invalid_client

  requests: SeenRequest[];
  /** The most Graph calls that were being answered at once for a mailbox. Real limit: 4. */
  busiest(mailbox: string): number;
  /** Milliseconds every Graph call takes. 0 when left alone. */
  setDelay(ms: number): void;
  close(): Promise<void>;
}
