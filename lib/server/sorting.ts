// What we keep of an email: who, when, what it says at the top, and what the promo finder made of it.
// The text of the email itself is read here and then forgotten.

import { readPromos } from '../promo/index.ts';
import type { FoundOffer, PromoResult } from '../promo/types.ts';
import type { Box } from '../types.ts';
import { asText, oneLine, storable } from './text.ts';

export interface OutlookPerson {
  emailAddress?: { name?: string | null; address?: string | null } | null;
}

/** An email as Outlook gives it. Any part can be missing, and a change can come with only a few parts. */
export interface OutlookEmail {
  id: string;
  subject?: string | null;
  bodyPreview?: string | null;
  body?: { contentType?: string | null; content?: string | null } | null;
  from?: OutlookPerson | null;
  sender?: OutlookPerson | null;
  receivedDateTime?: string | null;
  sentDateTime?: string | null;
  isRead?: boolean | string | null;
  hasAttachments?: boolean | null;
  parentFolderId?: string | null;
  '@removed'?: unknown;
}

export const FIELDS = 'subject,bodyPreview,body,from,sender,receivedDateTime,sentDateTime,isRead,hasAttachments';

export interface FoundCode {
  store: string;
  store_key: string;
  code: string;
  code_key: string;
  headline: string;
  expires_on: string | null;
  url: string | null;
}

export interface EmailRow {
  outlook_id: string;
  from_name: string;
  from_address: string;
  subject: string;
  preview: string;
  received_at: string | null;
  is_read: boolean;
  has_attachments: boolean;
  box: Box;
  why: string | null;
  store: string;
  store_key: string;
  codes: string[];
  deal: string | null;
  search: string;
  found: FoundCode[];
}

/** No email needs more than this to say what is on offer, and an enormous one must not hold up the rest. */
const LONGEST_READ = 400_000;
const MOST_CODES = 20;

export function toRow(email: OutlookEmail): EmailRow {
  const person = (email.from?.emailAddress ? email.from : email.sender)?.emailAddress;
  const from_address = oneLine(person?.address, 320).toLowerCase();
  const from_name = oneLine(person?.name, 200) || from_address || 'Unknown sender';
  const subject = oneLine(email.subject, 500);
  const preview = oneLine(email.bodyPreview, 300);
  const received_at = time(email.receivedDateTime) ?? time(email.sentDateTime);

  const promo = read(email, { from_name, from_address, subject, received_at: received_at ?? new Date().toISOString() });
  const store = oneLine(promo.store, 100) || from_name;
  const store_key = oneLine(promo.storeKey, 200);
  const found = codesIn(promo.offers, store, store_key);
  const codes = found.map((one) => one.code);

  return {
    outlook_id: storable(email.id),
    from_name,
    from_address,
    subject: subject || '(no subject)',
    preview,
    received_at,
    is_read: isRead(email) ?? false,
    has_attachments: email.hasAttachments === true,
    box: promo.box,
    why: promo.box === 'promos' && promo.why ? oneLine(promo.why, 200) : null,
    store,
    store_key,
    codes,
    deal: oneLine(promo.offers[0]?.headline, 200) || null,
    search: [from_name, from_address, subject, preview, store, ...codes].join(' ').toLowerCase(),
    found,
  };
}

/** The same email without anything the promo finder said, for when the full row can't be saved. */
export function plainRow(row: EmailRow): EmailRow {
  return { ...row, box: 'inbox', why: null, store: row.from_name, store_key: '', codes: [], deal: null, found: [] };
}

/** Microsoft's own example has the word "true" where it promises a yes or no. */
export function isRead(email: OutlookEmail): boolean | null {
  if (typeof email.isRead === 'boolean') return email.isRead;
  return typeof email.isRead === 'string' ? email.isRead.toLowerCase() === 'true' : null;
}

/** Whether the text of the email is just that, and not a page with markup. */
export function isPlain(email: OutlookEmail): boolean {
  return asText(email.body?.contentType).toLowerCase() === 'text';
}

function read(
  email: OutlookEmail,
  { from_name, from_address, subject, received_at }: { from_name: string; from_address: string; subject: string; received_at: string },
): PromoResult {
  const text = asText(email.body?.content).slice(0, LONGEST_READ);
  try {
    return readPromos({
      fromName: from_name,
      fromAddress: from_address,
      subject,
      preview: asText(email.bodyPreview),
      ...(isPlain(email) ? { text } : { html: text }),
      receivedAt: received_at,
    });
  } catch (error) {
    // Better an email in the wrong place than one that is missing. Its text stays out of the log.
    console.error(`The promo finder stumbled over an email: ${error instanceof Error ? error.name : 'unknown'}`);
    return { box: 'inbox', why: null, store: from_name, storeKey: from_address, offers: [] };
  }
}

function codesIn(offers: FoundOffer[], store: string, store_key: string): FoundCode[] {
  const found = new Map<string, FoundCode>();
  for (const offer of offers) {
    const code = oneLine(offer.code, 60);
    const code_key = code.toUpperCase();
    if (!code || found.has(code_key) || found.size >= MOST_CODES) continue;
    const headline = oneLine(offer.headline, 200) || 'Promo code';
    found.set(code_key, { store, store_key, code, code_key, headline, expires_on: day(offer.expiresOn), url: link(offer.url) });
  }
  return [...found.values()];
}

function time(value: string | null | undefined): string | null {
  const date = new Date(value ?? '');
  // Outlook writes "no date" as the year 1.
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1970 || date.getUTCFullYear() > 2200 ? null : date.toISOString();
}

function day(value: string | null): string | null {
  return value && /^\d{4}-\d\d-\d\d$/.test(value) && time(`${value}T00:00:00Z`)?.startsWith(value) ? value : null;
}

// It becomes something people press, so nothing but an ordinary web address will do.
function link(value: string | null): string | null {
  const url = value && value.length <= 4000 && URL.canParse(value) ? new URL(value) : null;
  return url && /^https?:$/.test(url.protocol) ? storable(url.href) : null;
}
