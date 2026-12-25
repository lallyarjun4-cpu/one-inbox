// Changing emails, answering them and sending.
import { badRequest, notCovered } from './errors.ts';
import { escapeHtml, textToHtml, wholePage } from './html.ts';
import { MESSAGE_PROPERTIES } from './shapes.ts';
import type { Json } from './shapes.ts';
import type { Mailbox, Message } from './store.ts';
import type { FakePerson } from './types.ts';

const wrongType = (type: string) =>
  badRequest(`Cannot convert a primitive value to the expected type '${type}'. See the inner exception for more details.`, 'RequestBodyRead');

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw wrongType('Edm.Boolean');
  return value;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw wrongType('Edm.String');
  return value;
}

function oneOf<T extends string>(value: unknown, choices: T[]): T {
  const found = choices.find(choice => choice.toLowerCase() === text(value).toLowerCase());
  if (!found) throw badRequest(`Requested value '${String(value)}' was not found.`, 'RequestBodyRead');
  return found;
}

function known(value: unknown, names: string[], type: string): Json {
  if (!isObject(value)) throw badRequest(`An unexpected value was found where an object of type '${type}' was expected.`, 'RequestBodyRead');
  for (const name of Object.keys(value)) {
    if (name.startsWith('@') || names.includes(name)) continue;
    throw badRequest(`The property '${name}' does not exist on type '${type}'. Make sure to only use property names that are defined by the type.`, 'RequestBodyRead');
  }
  return value;
}

function list<T>(value: unknown, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw badRequest("An unexpected value was found when reading a collection. A 'StartArray' node was expected.", 'RequestBodyRead');
  return value.map(read);
}

function person(value: unknown): FakePerson {
  const { emailAddress } = known(value, ['emailAddress'], 'microsoft.graph.recipient');
  const { name, address } = known(emailAddress, ['name', 'address'], 'microsoft.graph.emailAddress');
  return { name: name == null ? text(address) : text(name), address: text(address) };
}

/** What may be changed at any time, and what only while it is a draft. */
const ANY_TIME: Record<string, (value: unknown) => Partial<Message>> = {
  isRead: value => ({ isRead: boolean(value) }),
  isReadReceiptRequested: value => ({ isReadReceiptRequested: boolean(value) }),
  isDeliveryReceiptRequested: value => ({ isDeliveryReceiptRequested: boolean(value) }),
  importance: value => ({ importance: oneOf(value, ['low', 'normal', 'high']) }),
  inferenceClassification: value => ({ inferenceClassification: oneOf(value, ['focused', 'other']) }),
  categories: value => ({ categories: list(value, text) }),
  flag: value => {
    const flag = known(value, ['flagStatus', 'startDateTime', 'dueDateTime', 'completedDateTime'], 'microsoft.graph.followupFlag');
    return { flag: { ...flag, flagStatus: oneOf(flag.flagStatus, ['notFlagged', 'complete', 'flagged']) } };
  },
  from: value => ({ from: person(value) }),
  sender: value => ({ from: person(value) }),
};
const DRAFT_ONLY: Record<string, (value: unknown) => Partial<Message>> = {
  subject: value => ({ subject: text(value) }),
  body: value => {
    const body = known(value, ['contentType', 'content'], 'microsoft.graph.itemBody');
    return { body: { contentType: oneOf(body.contentType ?? 'text', ['html', 'text']), content: text(body.content ?? '') } };
  },
  toRecipients: value => ({ to: list(value, person) }),
  ccRecipients: value => ({ cc: list(value, person) }),
  bccRecipients: value => ({ bcc: list(value, person) }),
  replyTo: value => ({ replyTo: list(value, person) }),
  internetMessageId: value => ({ internetMessageId: text(value) }),
};

const NOT_COVERED = ['attachments', 'extensions', 'singleValueExtendedProperties', 'multiValueExtendedProperties'];

/** Everything is checked before anything is changed. */
export function editMessage(mailbox: Mailbox, message: Message, value: unknown): void {
  const json = known(value, [...MESSAGE_PROPERTIES, ...NOT_COVERED], 'microsoft.graph.message');
  const changes: Partial<Message> = {};
  for (const [name, next] of Object.entries(json)) {
    if (name.startsWith('@')) continue;
    const read = ANY_TIME[name] ?? DRAFT_ONLY[name];
    if (NOT_COVERED.includes(name)) throw notCovered(`setting ${name} of an email`);
    if (!read) throw badRequest(`The property '${name}' is read-only and can't be changed.`, 'ErrorInvalidPropertySet');
    if (name in DRAFT_ONLY && !message.isDraft) throw badRequest(`The property '${name}' can only be changed while the message is a draft.`, 'ErrorInvalidPropertySet');
    Object.assign(changes, read(next));
  }
  const { isRead, ...edits } = changes;
  Object.assign(message, edits);
  if (Object.keys(edits).length) {
    message.isRead = isRead ?? message.isRead;
    mailbox.changed(message, 'whole');
  } else if (isRead !== undefined) {
    mailbox.setRead(message, isRead);
  }
}

const same = (a: FakePerson, b: FakePerson) => a.address.toLowerCase() === b.address.toLowerCase();
const named = (people: FakePerson[]) => people.map(({ name, address }) => `${escapeHtml(name)} &lt;${escapeHtml(address)}&gt;`).join('; ');

/** The email being answered, under a line, the way Outlook writes it. */
function quoted(original: Message): string {
  const html = original.body.contentType === 'text' ? textToHtml(original.body.content) : wholePage(original.body.content);
  const inside = /<body\b[^>]*>([\s\S]*?)(<\/body\s*>|$)/i.exec(html)?.[1] ?? '';
  const day = original.sentAt.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const time = original.sentAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return `<hr tabindex="-1" style="display:inline-block; width:98%">\r\n<div id="divRplyFwdMsg" dir="ltr"><font face="Calibri, sans-serif" color="#000000" style="font-size:11pt"><b>From:</b> ${named(original.from ? [original.from] : [])}<br>\r\n<b>Sent:</b> ${day} ${time}<br>\r\n<b>To:</b> ${named(original.to)}<br>\r\n${original.cc.length ? `<b>Cc:</b> ${named(original.cc)}<br>\r\n` : ''}<b>Subject:</b> ${escapeHtml(original.subject ?? '')}</font>\r\n<div>&nbsp;</div>\r\n</div>\r\n${inside}`;
}

/** Makes the draft of an answer. Leaves it in Drafts. */
export function draftReply(mailbox: Mailbox, original: Message, toAll: boolean, value: unknown, withComment: boolean): Message {
  const { message: details, comment } = known(value, ['message', 'comment'], 'microsoft.graph.message');
  const words = comment == null ? '' : text(comment);
  if (words && isObject(details) && details.body != null) {
    throw badRequest('Specify either a comment or the body property of the message parameter, not both.', 'ErrorInvalidRequest');
  }
  const me: FakePerson = { name: mailbox.name, address: mailbox.email };
  const to = original.replyTo.length ? original.replyTo : original.from ? [original.from] : [];
  const others = original.to.filter(one => !same(one, me) && !to.some(already => same(already, one)));
  // A comment never shows up in the draft itself. That is a known problem of the real one.
  const above = withComment && words ? `<div>${escapeHtml(words).replace(/\r?\n/g, '<br>')}</div>` : '';
  const draft = mailbox.add('drafts', {
    isDraft: true,
    subject: /^re:/i.test(original.subject ?? '') ? original.subject : `RE: ${original.subject ?? ''}`,
    body: { contentType: 'html', content: wholePage(`${above}${quoted(original)}`) },
    from: me,
    to: toAll ? [...to, ...others] : to,
    cc: toAll ? original.cc.filter(one => !same(one, me) && !to.some(already => same(already, one))) : [],
    conversationId: original.conversationId,
    attachments: original.attachments.filter(attachment => attachment.isInline),
    inReplyTo: original.immutableId,
  });
  if (details != null) {
    try {
      editMessage(mailbox, draft, details);
    } catch (error) {
      mailbox.erase(draft);
      throw error;
    }
  }
  return draft;
}

export function sendDraft(mailbox: Mailbox, draft: Message): void {
  if (!draft.isDraft) throw badRequest('The message has already been sent.', 'ErrorInvalidRequest');
  const everybody = [...draft.to, ...draft.cc, ...draft.bcc];
  if (!everybody.length || everybody.some(({ address }) => !/^[^\s@]+@[^\s@]+$/.test(address))) {
    throw badRequest('At least one recipient is not valid.', 'ErrorInvalidRecipients');
  }
  const now = new Date();
  draft.isDraft = false;
  draft.sentAt = now;
  draft.receivedAt = now;
  mailbox.move(draft, mailbox.folder('sentitems'));
  mailbox.sent.push({
    from: draft.from?.address ?? mailbox.email,
    to: draft.to.map(one => one.address),
    cc: draft.cc.map(one => one.address),
    subject: draft.subject ?? '',
    html: draft.body.contentType === 'text' ? textToHtml(draft.body.content) : draft.body.content,
    inReplyTo: draft.inReplyTo,
  });
}
