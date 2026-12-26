// The list of emails comes from our own tables, so it is quick. Opening one asks Outlook: we never keep
// what an email there says. Mail to the site's own addresses has no Outlook, so it is kept here (own.ts).

import type { Box, MessageDetail, MessageQuery, MessageSummary, Page, Person } from '../types.ts';
import { ownAccount } from './accounts.ts';
import { filesIn, listFiles } from './attachments.ts';
import { db } from './db.ts';
import { openLetter } from './own.ts';
import { graph, idInPath } from './graph.ts';
import { Problem } from './http.ts';
import { isPlain, type OutlookEmail, type OutlookPerson } from './sorting.ts';
import { asText, isUuid, oneLine, searchWords, storable } from './text.ts';

export interface MessageRow {
  id: string;
  account_id: string;
  kind: 'outlook' | 'own'; // of its mailbox
  outlook_id: string;
  from_name: string;
  from_address: string;
  subject: string;
  preview: string;
  received_at: Date;
  is_read: boolean;
  has_attachments: boolean;
  box: Box;
  why: string | null;
  codes: string[];
  deal: string | null;
}

const COLUMNS = `id, (select kind from one_inbox.accounts a where a.id = account_id) as kind, account_id, outlook_id, from_name, from_address, subject, preview, received_at, is_read,
  has_attachments, box, why, codes, deal`;

/** Newest first. The Discord bot uses this one too. */
export async function listMessages(userId: string, query: MessageQuery): Promise<Page<MessageSummary>> {
  if (query.accountId) await ownAccount(userId, query.accountId);
  const limit = query.limit ?? 50;
  const values: unknown[] = [userId];
  const value = (one: unknown) => `$${values.push(one)}`;
  // Searching everywhere also finds what was archived in the site's own mailboxes: it is nowhere else.
  const archived = `(place = 'archive' and account_id in (select id from one_inbox.accounts where user_id = $1 and kind = 'own'))`;
  const where = [`user_id = $1 and ${query.box === 'all' && query.q ? `(place = 'inbox' or ${archived})` : `place = 'inbox'`}`];
  if (query.box !== 'all') where.push(`box = ${value(query.box)}`);
  if (query.accountId) where.push(`account_id = ${value(query.accountId)}`);
  if (query.unread) where.push('not is_read');
  for (const word of searchWords(query.q)) where.push(`strpos(search, ${value(word)}) > 0`);
  if (query.cursor) {
    // From the last email shown, not from a page number: new mail at the top moves nothing around.
    const [time, id] = readCursor(query.cursor);
    where.push(`(received_at, id) < (${value(time)}, ${value(id)}::uuid)`);
  }
  // One more than asked for, to know whether there is another page.
  const rows = await db.query<MessageRow>(
    `select ${COLUMNS} from one_inbox.messages where ${where.join(' and ')} order by received_at desc, id desc limit ${value(limit + 1)}`,
    values,
  );
  const shown = rows.slice(0, limit);
  return { items: shown.map(toSummary), nextCursor: rows.length > limit ? toCursor(shown.at(-1)!) : null };
}

/** Somebody else's email is as good as not there. */
export async function ownMessage(userId: string, id: string): Promise<MessageRow> {
  if (isUuid(id)) {
    const [row] = await db.query<MessageRow>(`select ${COLUMNS} from one_inbox.messages where id = $1 and user_id = $2`, [id, userId]);
    if (row) return row;
  }
  throw new Problem('not-found', 'That email is not here any more.');
}

interface OpenedEmail extends OutlookEmail {
  toRecipients?: OutlookPerson[] | null;
  ccRecipients?: OutlookPerson[] | null;
  webLink?: string | null;
}

export async function readMessage(userId: string, id: string): Promise<MessageDetail> {
  const row = await ownMessage(userId, id);
  if (row.kind === 'own') {
    const { html, text, to, cc, files } = await openLetter(row);
    const content = html ?? textToHtml(text);
    return { ...toSummary(row), to, cc, html: content, attachments: filesIn(row.id, files, content), outlookUrl: null, canReply: false, why: row.why };
  }
  const outlook = graph(row.account_id);
  const [email, listed] = await Promise.all([
    outlook.call<OpenedEmail>(`/me/messages/${idInPath(row.outlook_id)}?$select=body,toRecipients,ccRecipients,webLink,hasAttachments`),
    row.has_attachments ? listFiles(outlook, row.outlook_id) : null,
  ]);
  const content = asText(email.body?.content);
  // Outlook doesn't count pictures inside the email as attachments, so those have to be looked for.
  const files = listed ?? (email.hasAttachments || /\bcid:/i.test(content) ? await listFiles(outlook, row.outlook_id) : []);
  return {
    ...toSummary(row),
    to: toPeople(email.toRecipients),
    cc: toPeople(email.ccRecipients),
    html: isPlain(email) ? textToHtml(content) : content,
    attachments: filesIn(row.id, files, content),
    outlookUrl: webAddress(email.webLink),
    canReply: true,
    why: row.why,
  };
}

function toSummary(row: MessageRow): MessageSummary {
  return {
    id: row.id,
    accountId: row.account_id,
    from: { name: row.from_name, address: row.from_address },
    subject: row.subject,
    preview: row.preview,
    receivedAt: row.received_at.toISOString(),
    isRead: row.is_read,
    hasAttachments: row.has_attachments,
    box: row.box,
    codes: row.codes,
    deal: row.deal,
  };
}

function toPeople(people: OutlookPerson[] | null | undefined): Person[] {
  return Array.isArray(people) ? people.map(toPerson).filter((person) => person !== null) : [];
}

function toPerson(person: OutlookPerson): Person | null {
  const address = oneLine(person?.emailAddress?.address, 320).toLowerCase();
  const name = oneLine(person?.emailAddress?.name, 200) || address;
  return name ? { name, address } : null;
}

function webAddress(link: string | null | undefined): string | null {
  return link && URL.canParse(link) && new URL(link).protocol === 'https:' ? link : null;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** A plain email as simple HTML: the same lines, and web addresses that can be pressed. */
export function textToHtml(text: string): string {
  const pieces = storable(text).split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}])/i);
  const html = pieces.map((piece, index) => {
    const safe = escapeHtml(piece).replace(/\r\n?|\n/g, '<br>');
    return index % 2 ? `<a href="${safe}">${safe}</a>` : safe;
  });
  return `<div>${html.join('')}</div>`;
}

function toCursor(row: MessageRow): string {
  return Buffer.from(`${row.received_at.getTime()} ${row.id}`).toString('base64url');
}

function readCursor(cursor: string): [Date, string] {
  const [time, id] = Buffer.from(cursor, 'base64url').toString().split(' ');
  const date = new Date(Number(time));
  if (!isUuid(id) || !/^\d{1,14}$/.test(time ?? '')) throw new Problem('bad-request', 'That part of the list could not be found. Load the list again.');
  return [date, id];
}
