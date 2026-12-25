// How emails, attachments, folders and people look in Graph's JSON.
import { createHash } from 'node:crypto';
import { textToHtml, wholePage } from './html.ts';
import type { Preferences } from './odata.ts';
import { plainText } from './store.ts';
import type { Attachment, Folder, Mailbox, Message } from './store.ts';
import type { FakePerson } from './types.ts';

export type Json = Record<string, unknown>;

/** No milliseconds, always UTC. */
export const graphTime = (date: Date) => date.toISOString().replace(/\.\d+Z$/, 'Z');

const recipient = (person: FakePerson) => ({ emailAddress: { name: person.name, address: person.address } });

export const messageId = (message: Message, prefer: Preferences) => (prefer.immutableIds ? message.immutableId : message.id);

/** In the order Graph writes them. The last two only come when asked for by name. */
const MESSAGE: Record<string, (message: Message, prefer: Preferences, mailbox: Mailbox) => unknown> = {
  id: messageId,
  createdDateTime: message => graphTime(message.createdAt),
  lastModifiedDateTime: message => graphTime(message.modifiedAt),
  changeKey: message => message.changeKey,
  categories: message => message.categories,
  receivedDateTime: message => graphTime(message.receivedAt),
  sentDateTime: message => graphTime(message.sentAt),
  hasAttachments: message => message.attachments.some(attachment => !attachment.isInline),
  internetMessageId: message => message.internetMessageId,
  subject: message => message.subject,
  bodyPreview: message => plainText(message).slice(0, 255),
  importance: message => message.importance,
  parentFolderId: message => message.folder.id,
  conversationId: message => message.conversationId,
  conversationIndex: message => `AQHb${createHash('sha256').update(message.conversationId).digest('base64').slice(0, 24)}==`,
  isDeliveryReceiptRequested: message => message.isDeliveryReceiptRequested,
  isReadReceiptRequested: message => message.isReadReceiptRequested,
  isRead: message => message.isRead,
  isDraft: message => message.isDraft,
  webLink: (message, prefer, mailbox) =>
    `https://${mailbox.kind === 'personal' ? 'outlook.live.com' : 'outlook.office365.com'}/owa/?ItemID=${encodeURIComponent(messageId(message, prefer))}&exvsurl=1&viewmodel=ReadMessageItem`,
  inferenceClassification: message => message.inferenceClassification,
  body: (message, prefer) => {
    if (prefer.body === 'text') return { contentType: 'text', content: plainText(message) };
    const { contentType, content } = message.body;
    return { contentType: 'html', content: contentType === 'text' ? textToHtml(content) : wholePage(content) };
  },
  sender: message => (message.from ? recipient(message.from) : null),
  from: message => (message.from ? recipient(message.from) : null),
  toRecipients: message => message.to.map(recipient),
  ccRecipients: message => message.cc.map(recipient),
  bccRecipients: message => message.bcc.map(recipient),
  replyTo: message => message.replyTo.map(recipient),
  flag: message => message.flag,
  uniqueBody: (message, prefer, mailbox) => MESSAGE.body!(message, prefer, mailbox),
  internetMessageHeaders: message => [
    { name: 'MIME-Version', value: '1.0' },
    { name: 'Date', value: message.sentAt.toUTCString() },
    { name: 'Message-ID', value: message.internetMessageId },
    { name: 'Subject', value: message.subject ?? '' },
  ],
};
export const MESSAGE_PROPERTIES = Object.keys(MESSAGE);
const ONLY_WHEN_ASKED = ['uniqueBody', 'internetMessageHeaders'];

export function messageJson(message: Message, mailbox: Mailbox, prefer: Preferences, select: string[] | null): Json {
  const json: Json = { '@odata.etag': `W/"${message.changeKey}"`, id: messageId(message, prefer) };
  for (const [name, read] of Object.entries(MESSAGE)) {
    if (select ? select.includes(name) : !ONLY_WHEN_ASKED.includes(name)) json[name] = read(message, prefer, mailbox);
  }
  return json;
}

/** Attachment ids follow the id of the email they are in, so ordinary ones change when it moves. */
export const attachmentId = (idOfMessage: string, index: number) =>
  `${idOfMessage.replace(/=+$/, '')}BEgAQA${createHash('sha256').update(`${idOfMessage}/${index}`).digest('base64url').slice(0, 22)}=`;

const FILE = 'microsoft.graph.fileAttachment';
const BASE = ['id', 'lastModifiedDateTime', 'name', 'contentType', 'size', 'isInline'];
const FILE_ONLY = ['contentId', 'contentLocation', 'contentBytes'];
/** The last three belong to one kind of attachment, so they must be asked for with its full name in front. */
export const ATTACHMENT_PROPERTIES = [...BASE, ...FILE_ONLY.map(name => `${FILE}/${name}`)];

export function attachmentJson(message: Message, index: number, prefer: Preferences, select: string[] | null): Json {
  const attachment = message.attachments[index] as Attachment;
  const all: Json = {
    id: attachmentId(messageId(message, prefer), index),
    lastModifiedDateTime: graphTime(message.modifiedAt),
    name: attachment.name,
    contentType: attachment.contentType,
    size: attachment.content.length,
    isInline: attachment.isInline,
    contentId: attachment.contentId,
    contentLocation: null,
    contentBytes: attachment.content.toString('base64'),
  };
  const wanted = select?.map(name => name.replace(`${FILE}/`, ''));
  const json: Json = { '@odata.type': `#${FILE}`, '@odata.mediaContentType': attachment.contentType, id: all.id };
  for (const [name, value] of Object.entries(all)) if (!wanted || wanted.includes(name)) json[name] = value;
  return json;
}

export const FOLDER_PROPERTIES = ['id', 'displayName', 'parentFolderId', 'childFolderCount', 'unreadItemCount', 'totalItemCount', 'isHidden'];

export function folderJson(folder: Folder, mailbox: Mailbox, select: string[] | null): Json {
  const messages = mailbox.inFolder(folder);
  const isRoot = folder.wellKnown === 'msgfolderroot';
  const all: Json = {
    id: folder.id,
    displayName: folder.displayName,
    parentFolderId: mailbox.folder('msgfolderroot').id,
    childFolderCount: isRoot ? mailbox.folders.length - 2 : 0,
    unreadItemCount: messages.filter(message => !message.isRead).length,
    totalItemCount: messages.length,
    isHidden: folder.wellKnown === 'recoverableitemsdeletions',
  };
  return pick(all, select && ['id', ...select]);
}

const USER = ['businessPhones', 'displayName', 'givenName', 'jobTitle', 'mail', 'mobilePhone', 'officeLocation', 'preferredLanguage', 'surname', 'userPrincipalName', 'id'];
export const USER_PROPERTIES = [...USER, 'accountEnabled', 'city', 'companyName', 'country', 'createdDateTime', 'department',
  'identities', 'mailNickname', 'otherMails', 'proxyAddresses', 'state', 'streetAddress', 'usageLocation', 'userType'];

/** Unlike emails, people come without their id when it was not asked for. */
export function userJson(mailbox: Mailbox, select: string[] | null): Json {
  const [givenName, ...others] = mailbox.name.split(' ');
  const all: Json = {
    businessPhones: [], displayName: mailbox.name, givenName, jobTitle: null, mail: mailbox.hasMailbox ? mailbox.email : null,
    mobilePhone: null, officeLocation: null, preferredLanguage: mailbox.kind === 'personal' ? 'en-GB' : null,
    surname: others.join(' ') || null, userPrincipalName: mailbox.email, id: mailbox.graphId,
  };
  return pick(all, select);
}

function pick(all: Json, select: string[] | null): Json {
  return select ? Object.fromEntries(select.map(name => [name, all[name] ?? null])) : all;
}
