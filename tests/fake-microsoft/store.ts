// The mailboxes: their folders, their emails, and a diary of everything that happened to them.
import { createHash, randomBytes } from 'node:crypto';
import type { SyncPoint } from './delta.ts';
import { htmlToText } from './html.ts';
import type { FakeEmail, FakeMailbox, FakePerson, SentEmail } from './types.ts';

/** The tenant every personal Microsoft account belongs to. */
export const PERSONAL_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

const FOLDERS = {
  msgfolderroot: 'Top of Information Store', inbox: 'Inbox', drafts: 'Drafts', sentitems: 'Sent Items',
  deleteditems: 'Deleted Items', archive: 'Archive', junkemail: 'Junk Email', outbox: 'Outbox',
  recoverableitemsdeletions: 'Deletions',
};
export type WellKnownFolder = keyof typeof FOLDERS;

export interface Folder { id: string; wellKnown: WellKnownFolder; displayName: string }

export interface Attachment { name: string; contentType: string; content: Buffer; isInline: boolean; contentId: string | null }

export interface Message {
  immutableId: string;
  /** The ordinary id. Outlook makes a new one every time the email changes folder. */
  id: string;
  folder: Folder;
  createdAt: Date;
  modifiedAt: Date;
  receivedAt: Date;
  sentAt: Date;
  changeKey: string;
  /** null when the email came without a subject. */
  subject: string | null;
  body: { contentType: 'html' | 'text'; content: string };
  from: FakePerson | null;
  to: FakePerson[];
  cc: FakePerson[];
  bcc: FakePerson[];
  replyTo: FakePerson[];
  isRead: boolean;
  isDraft: boolean;
  isReadReceiptRequested: boolean;
  isDeliveryReceiptRequested: boolean | null;
  importance: 'low' | 'normal' | 'high';
  categories: string[];
  flag: Record<string, unknown>;
  inferenceClassification: 'focused' | 'other';
  internetMessageId: string;
  conversationId: string;
  attachments: Attachment[];
  /** For replies: the email being answered. */
  inReplyTo: string | null;
}

/** `whole`: it came into the folder, or something about it was edited. `read`: only read or unread. */
export interface Change { at: number; folder: Folder; message: Message; kind: 'whole' | 'read' | 'gone'; id: string }

const uuidFrom = (text: string) =>
  createHash('sha256').update(text).digest('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');

/** Ids as long and as alike as Outlook's: only a part in the middle differs. They are case-sensitive. */
const makeId = (start: string, bytes: number) => `${start}${randomBytes(bytes).toString('base64url')}AAA=`;

/** Graph's times have no milliseconds. */
const wholeSecond = (date: Date) => new Date(Math.floor(date.getTime() / 1000) * 1000);

export class Mailbox {
  readonly email: string;
  readonly name: string;
  readonly kind: 'personal' | 'work';
  readonly hasMailbox: boolean;
  readonly needsApproval: boolean;
  readonly tenantId: string;
  readonly objectId: string;
  /** What /me gives as the id. For personal accounts that is not the object id of the ID token. */
  readonly graphId: string;
  readonly folders: Folder[];
  readonly messages = new Map<string, Message>();
  readonly diary: Change[] = [];
  /** Goes up by one with every line in the diary. */
  clock = 0;
  /** What the links handed out by delta stand for. */
  readonly syncPoints = new Map<string, SyncPoint>();
  readonly sent: SentEmail[] = [];
  /** Graph calls being answered right now, and the most there ever were. */
  calls = 0;
  busiest = 0;
  readonly failures: { times: number; status: number; retryAfter?: number }[] = [];
  readonly #idStart: string;

  constructor(options: FakeMailbox) {
    this.email = options.email;
    this.name = options.name;
    this.kind = options.kind ?? 'personal';
    this.hasMailbox = options.hasMailbox ?? true;
    this.needsApproval = options.needsApproval ?? false;
    const id = uuidFrom(`person ${options.email.toLowerCase()}`);
    if (this.kind === 'personal') {
      this.tenantId = PERSONAL_TENANT;
      this.objectId = `00000000-0000-0000-${id.slice(0, 4)}-${id.slice(24)}`;
      this.graphId = this.objectId.slice(19).replace('-', '');
    } else {
      this.tenantId = uuidFrom(`tenant ${options.email.toLowerCase().split('@')[1]}`);
      this.objectId = id;
      this.graphId = id;
    }
    this.#idStart = Buffer.from(this.objectId.slice(19)).toString('base64url').slice(0, 20);
    this.folders = Object.entries(FOLDERS).map(([wellKnown, displayName]) => ({
      id: makeId(`AAMk${this.#idStart}AuA`, 40), wellKnown: wellKnown as WellKnownFolder, displayName,
    }));
    for (const email of options.emails ?? []) this.deliver(email);
  }

  folder(wellKnown: WellKnownFolder): Folder {
    return this.folders.find(folder => folder.wellKnown === wellKnown)!;
  }

  /** Either kind of id will do, as with the real thing. */
  find(id: string): Message | undefined {
    const byImmutableId = this.messages.get(id);
    if (byImmutableId) return byImmutableId;
    for (const message of this.messages.values()) if (message.id === id) return message;
    return undefined;
  }

  inFolder(folder: Folder): Message[] {
    return [...this.messages.values()].filter(message => message.folder === folder);
  }

  deliver(email: FakeEmail): Message {
    if (email.html !== undefined && email.text !== undefined) throw new Error('Give an email html or text, not both.');
    const receivedAt = wholeSecond(new Date(email.receivedAt));
    if (Number.isNaN(receivedAt.getTime())) throw new Error(`Not a date: ${String(email.receivedAt)}`);
    return this.add('inbox', {
      createdAt: receivedAt, modifiedAt: receivedAt, receivedAt, sentAt: new Date(receivedAt.getTime() - 2000),
      subject: email.subject ?? null,
      body: email.text === undefined ? { contentType: 'html', content: email.html ?? '' } : { contentType: 'text', content: email.text },
      from: email.from,
      to: email.to ?? [{ name: this.name, address: this.email }],
      cc: email.cc ?? [],
      isRead: email.isRead ?? false,
      internetMessageId: `<${randomBytes(16).toString('hex')}@${email.from.address.split('@')[1]}>`,
      attachments: (email.attachments ?? []).map(({ name, contentType, content, isInline, contentId }) => ({
        name, contentType, content: Buffer.from(content as string), isInline: isInline ?? false, contentId: contentId ?? null,
      })),
    });
  }

  add(folder: WellKnownFolder, details: Partial<Message>): Message {
    const now = wholeSecond(new Date());
    const message: Message = {
      immutableId: makeId(`AAkALgAAAAAAHYQD${this.#idStart}`, 24),
      id: makeId(`AAMk${this.#idStart}BGAAAAAA`, 72),
      folder: this.folder(folder),
      createdAt: now, modifiedAt: now, receivedAt: now, sentAt: now, changeKey: '',
      subject: '', body: { contentType: 'html', content: '' },
      from: { name: this.name, address: this.email }, to: [], cc: [], bcc: [], replyTo: [],
      isRead: true, isDraft: false, isReadReceiptRequested: false, isDeliveryReceiptRequested: null,
      importance: 'normal', categories: [], flag: { flagStatus: 'notFlagged' }, inferenceClassification: 'focused',
      internetMessageId: `<${randomBytes(16).toString('hex').toUpperCase()}@pretend.prod.outlook.example>`,
      conversationId: makeId(`AAQk${this.#idStart}`, 24),
      attachments: [], inReplyTo: null,
      ...details,
    };
    this.messages.set(message.immutableId, message);
    this.#write(message, 'whole');
    return message;
  }

  move(message: Message, to: Folder): void {
    this.#write(message, 'gone');
    message.folder = to;
    message.id = makeId(`AAMk${this.#idStart}BGAAAAAA`, 72);
    this.changed(message, 'whole');
  }

  erase(message: Message): void {
    this.#write(message, 'gone');
    this.messages.delete(message.immutableId);
  }

  setRead(message: Message, isRead: boolean): void {
    if (message.isRead === isRead) return;
    message.isRead = isRead;
    this.changed(message, 'read');
  }

  changed(message: Message, kind: 'whole' | 'read'): void {
    message.modifiedAt = wholeSecond(new Date());
    this.#write(message, kind);
  }

  #write(message: Message, kind: Change['kind']): void {
    message.changeKey = `CQAAABYA${randomBytes(18).toString('base64url')}`;
    this.clock += 1;
    this.diary.push({ at: this.clock, folder: message.folder, message, kind, id: message.id });
  }
}

export const plainText = (message: Message) =>
  message.body.contentType === 'text' ? message.body.content : htmlToText(message.body.content);
