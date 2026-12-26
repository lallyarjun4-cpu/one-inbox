// Files that came with an email. They go straight from Outlook to the person; nothing is kept here.
// A file can be anything a stranger wants it to be, so a browser may only ever show plain pictures.

import type { Attachment } from '../types.ts';
import { graph, idInPath, OutlookProblem, type Outlook } from './graph.ts';
import { Problem } from './http.ts';
import { ownMessage } from './messages.ts';
import { openLetter } from './own.ts';
import { oneLine, shorten } from './text.ts';

export interface OutlookFile {
  '@odata.type'?: string;
  id?: string;
  name?: string | null;
  contentType?: string | null;
  size?: number | null;
  isInline?: boolean | null;
  contentId?: string | null;
}

// contentId belongs to one kind of attachment only, so it has to be asked for by its full name.
const FIELDS = 'id,name,contentType,size,isInline';
const WITH_CONTENT_ID = `${FIELDS},microsoft.graph.fileAttachment/contentId`;

/** Never the files themselves: Outlook would send all of them along. */
export async function listFiles(outlook: Outlook, outlookId: string): Promise<OutlookFile[]> {
  const path = `/me/messages/${idInPath(outlookId)}/attachments`;
  const answer = await outlook.call<{ value?: OutlookFile[] }>(`${path}?$select=${WITH_CONTENT_ID}`).catch((error) => {
    // Should Outlook not like the question after all, everything at once is slower but always allowed.
    if (error instanceof OutlookProblem && error.status === 400) return outlook.call<{ value?: OutlookFile[] }>(path);
    throw error;
  });
  return Array.isArray(answer.value) ? answer.value : [];
}

/** What the screen needs to know. `html` is the email they came with. */
export function filesIn(messageId: string, files: OutlookFile[], html: string): Attachment[] {
  // Outlook calls some files inline that the email never shows. Those would be nowhere to be found.
  const shown = new Set([...html.matchAll(/\bcid:([^"'\s>)]+)/gi)].map((match) => decoded(match[1]!)));
  const attachments: Attachment[] = [];
  for (const file of files) {
    // A link to a file in somebody's cloud has nothing to download. The email itself has the link too.
    if (!file.id || isKind(file, 'referenceAttachment')) continue;
    const contentId = file.contentId?.replace(/^\s*<|>\s*$/g, '') || null;
    attachments.push({
      id: file.id,
      name: nameOf(file),
      contentType: typeOf(file),
      size: Number(file.size) || 0,
      isInline: contentId !== null && shown.has(decoded(contentId)),
      contentId,
      url: `/api/messages/${messageId}/attachments/${encodeURIComponent(file.id)}`,
    });
  }
  return attachments;
}

export async function sendAttachment(userId: string, messageId: string, attachmentId: string): Promise<Response> {
  const row = await ownMessage(userId, messageId);
  // Outlook's ids are letters, digits and a few signs. Anything else can't be one.
  if (!/^[\w+/=-]{1,1000}$/.test(attachmentId)) throw new Problem('not-found', 'That file is not here any more.');
  if (row.kind === 'own') {
    const file = (await openLetter(row)).files.find(({ id }) => id === attachmentId);
    if (!file) throw new Problem('not-found', 'That file is not here any more.');
    return new Response(file.content as BodyInit, { headers: headersFor(file) });
  }
  const outlook = graph(row.account_id);
  const path = `/me/messages/${idInPath(row.outlook_id)}/attachments/${idInPath(attachmentId)}`;
  const [about, content] = await Promise.allSettled([
    outlook.call<OutlookFile>(`${path}?$select=${FIELDS}`),
    outlook.file(`${path}/$value`),
  ]);
  if (about.status === 'rejected' || content.status === 'rejected') {
    if (content.status === 'fulfilled') await content.value.body?.cancel();
    throw notThere(about.status === 'rejected' ? about.reason : (content as PromiseRejectedResult).reason);
  }
  const headers = headersFor(about.value);
  const length = content.value.headers.get('content-length');
  if (length && !content.value.headers.has('content-encoding')) headers.set('content-length', length);
  return new Response(content.value.body, { headers });
}

/** Only these headers. Nothing else Microsoft or the sender says is passed on. */
function headersFor(file: OutlookFile): Headers {
  const type = typeOf(file);
  const isPicture = PICTURES.includes(type);
  return new Headers({
    'content-type': isPicture ? type : 'application/octet-stream',
    'content-disposition': disposition(isPicture ? 'inline' : 'attachment', nameOf(file)),
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
    'cache-control': 'private, no-store',
  });
}

function notThere(error: unknown): unknown {
  if (!(error instanceof OutlookProblem)) return error;
  // 400: not an id of a file. 405: a link to a file in a cloud, which has nothing to download.
  return [400, 404, 405].includes(error.status) ? new Problem('not-found', 'That file is no longer in Outlook.') : error;
}

const PICTURES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif'];

const isKind = (file: OutlookFile, kind: string) => file['@odata.type']?.toLowerCase().endsWith(kind.toLowerCase()) ?? false;

function typeOf(file: OutlookFile): string {
  if (isKind(file, 'itemAttachment')) return 'message/rfc822';
  const type = file.contentType?.split(';')[0]!.trim().toLowerCase() ?? '';
  if (type === 'image/jpg' || type === 'image/pjpeg') return 'image/jpeg';
  return /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream';
}

/** A name every computer can save a file under. */
function nameOf(file: OutlookFile): string {
  const clean = oneLine(file.name ?? '', 1000)
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  // Keep the ending: it decides which program opens the file.
  const ending = isKind(file, 'itemAttachment') ? '.eml' : (/\.\w{1,10}$/.exec(clean)?.[0] ?? '');
  const start = clean.toLowerCase().endsWith(ending.toLowerCase()) ? clean.slice(0, clean.length - ending.length) : clean;
  return (shorten(start, 140).trim() || (ending ? 'Email' : 'File')) + ending;
}

/** RFC 6266: a plain name for old programs, and the real one next to it. */
function disposition(kind: 'inline' | 'attachment', name: string): string {
  const plain = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\%]/g, '_');
  const real = encodeURIComponent(name).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${plain}"; filename*=UTF-8''${real}`;
}

function decoded(name: string): string {
  try {
    return decodeURIComponent(name).toLowerCase();
  } catch {
    return name.toLowerCase();
  }
}
