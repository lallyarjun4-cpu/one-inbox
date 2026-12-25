// Works out who an email is from: a store name a person would recognise, and a key that is the
// same for every address the store sends from.

import { tidy } from './text.ts';

export interface Sender {
  name: string; // 'Gusto Kitchen'
  key: string; // 'gusto-kitchen.example'. For somebody's own mailbox, the whole address
  companyName: string; // the name again, but for "Emma Hart" at a company, the company
  host: string;
  local: string; // what is before the @
  label: string; // the part of the domain that is a name: 'gusto-kitchen'
  isOwnMailbox: boolean; // at a mail provider, where people have their personal address
  isPersonal: boolean; // a person's name with an address to match
}

/** In front of a country ending these belong to it: co.uk, com.au, org.nz */
const SECOND_LEVEL = new Set(
  'co com org net ac gov edu gob govt gouv ltd plc me sch school nhs police mod or ne go gen firm ind nom web info biz id asn asso csiro tm mil'.split(' '),
);

/** Mail providers. An address there is a person's, whatever comes after the dot. */
const MAIL_PROVIDERS = new Set(
  (
    'gmail googlemail hotmail outlook live msn yahoo ymail rocketmail icloud me mac aol aim protonmail proton pm gmx mail email ' +
    'webmail freemail mailbox inbox btinternet btopenworld sky virginmedia talktalk ntlworld blueyonder comcast sbcglobal bellsouth ' +
    'earthlink wanadoo laposte web t-online libero zoho fastmail tutanota tuta hushmail yandex rediffmail qq 163 126 homemail mymail'
  ).split(' '),
);

/** Services that send for thousands of shops from the same domain, so the domain says nothing. */
const SENDS_FOR_OTHERS = new Set([
  'shopifyemail.com', 'myshopify.com', 'mailchimpapp.com', 'mailchimpapp.net', 'mcsv.net', 'rsgsv.net', 'mcdlv.net', 'list-manage.com', 'ccsend.com',
  'constantcontact.com', 'klaviyomail.com', 'sendgrid.net', 'hubspotemail.net', 'squarespace-mail.com', 'wixemails.com', 'substack.com', 'amazonses.com',
]);

/** Addresses that belong to a job, not to a person. */
export const ROLE_ADDRESS =
  /^(?:no-?_?\.?reply|do-?not-?reply|donotreply|noreply.*|offers?|deals?|news|newsletters?|marketing|promos?|promotions?|hello|hi|hey|info|team|shop|sales?|store|support|help|helpdesk|care|service|customer.*|contact|enquiries|rewards?|loyalty|club|members?|membership|vip|updates?|crm|email|mail|mailer|e?news|orders?|bookings?|reservations?|billing|accounts?|alerts?|notifications?|notify|security|postmaster|admin|office|reception|enews|online|hq|messages?|post|bounce.*|events?|tickets?|do\.not\.reply|welcome|everyone|the-?team|press|studio|kitchen|community|digest|editor|delivery|deliveries|tracking|receipts?|invoices?|payments?|statements?|system|auto.*|confirm.*|community|jobs?|careers?|hr|people|payroll|it|facilities|library|pta)\d*$/;

const GENERIC = String.raw`(?:team|crew|offers?|deals?|newsletters?|news|support|help|helpdesk|customer (?:services?|care|support|experience|success|relations|team)|orders?|order (?:updates?|confirmations?)|emails?|e-?mails?|mail|mailer|marketing|info|information|no[- ]?reply|do[- ]?not[- ]?reply|updates?|notifications?|alerts?|promotions?|promos?|bookings?|reservations?|billing|accounts?|enquiries|hello|service|services desk|communications?|comms|member services|deliveries|delivery|dispatch|receipts?|invoices?|payments?|security|sales team)`;
const GENERIC_END = new RegExp(String.raw`(?:[\s,:|/•·-]+|^)${GENERIC}$`, 'i');
const GENERIC_START = new RegExp(String.raw`^${GENERIC}\s*(?:[|:/•·-]|\bat\b|\bfrom\b)\s*`, 'i');
/** Only dropped when what is left is what the domain says: "Northway Rewards" at northway.example */
const EXTRA_END = /[\s,:|/•·-]+(?:rewards?|club|online|store|shop|stores|uk|gb|us|usa|ireland|eu|europe|global|international|direct|outlet|loyalty|members?|membership|vip|insiders?|perks|plus|sale|sales|official|hq|app|community|events?|co|company|group|world|\.com|weekly|daily)$/i;
const COMPANY_END = /[\s,]+(?:ltd|limited|inc|incorporated|llc|llp|plc|gmbh|b\.?v|s\.?a|s\.?r\.?l|pty|pty ltd|corp|corporation)\.?$/i;

export function readSender(fromName: string, fromAddress: string): Sender {
  const address = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/.exec(tidy(String(fromAddress ?? '')).slice(0, 500))?.[0].toLowerCase() ?? '';
  const at = address.lastIndexOf('@');
  const local = at < 0 ? '' : address.slice(0, at);
  const host = at < 0 ? '' : address.slice(at + 1).replace(/^\.+|\.+$/g, '');
  const domain = registrableDomain(host);
  const label = domain.split('.')[0] ?? '';
  const isRole = ROLE_ADDRESS.test(local.replace(/\+.*$/, ''));
  const isOwnMailbox = MAIL_PROVIDERS.has(label) && !isRole;

  const given = cleanName(fromName);
  const { name, matches } = given ? storeName(given, label) : { name: '', matches: false };
  const fromDomain = isOwnMailbox || MAIL_PROVIDERS.has(label) ? '' : titleCase(label);
  const isPersonal = isPersonsName(given, local, matches);
  const shared = SENDS_FOR_OTHERS.has(domain);
  const best = name || (shared ? '' : fromDomain) || titleCase(local.replace(/[+\d].*$/, '')) || address || 'Unknown sender';
  return {
    name: best,
    key: (isOwnMailbox ? address : shared ? `${slug(best)}.${domain}` : domain) || slug(best) || 'unknown',
    companyName: isPersonal && fromDomain && !shared ? fromDomain : best,
    host,
    local,
    label,
    isOwnMailbox,
    isPersonal,
  };
}

/** 'mail.northway.co.uk' is 'northway.co.uk' */
export function registrableDomain(host: string): string {
  const labels = host.split('.').filter(Boolean);
  const country = labels.at(-1) ?? '';
  const size = country.length === 2 && SECOND_LEVEL.has(labels.at(-2) ?? '') ? 3 : 2;
  return labels.slice(-size).join('.');
}

function cleanName(raw: string): string {
  let name = tidy(String(raw ?? '').slice(0, 300)).replace(/\s+/g, ' ').trim();
  name = name.replace(/^["'“‘]+|["'”’]+$/g, '').trim();
  // Some mail programs put the address where the name goes.
  if (/\S@\S/.test(name)) name = name.replace(/<?\S+@\S+>?/g, ' ').replace(/\s+/g, ' ').trim();
  // Emoji and other decoration
  return name.replace(/[^\p{L}\p{N}\p{P}\p{Sc}+| ]/gu, '').replace(/\s+/g, ' ').trim();
}

/** Takes "Emma at", "The ... Team", "Offers" and the like off a name. */
function storeName(given: string, label: string): { name: string; matches: boolean } {
  const domainWord = squash(label);
  const fits = (part: string) => {
    const word = squash(part);
    return word.length > 2 && domainWord.length > 2 && (domainWord.includes(word) || word.includes(domainWord));
  };
  let name = given.replace(/\s*\((?:via|no|do not|uk|us|usa)[^)]*\)$/i, '').replace(/\s+via\s+.+$/i, '').trim();

  const isDomain = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+)(?:\.[a-z]{2,8}){1,2}$/i.exec(name);
  if (isDomain) name = titleCase(isDomain[1] ?? '');

  // "Emma at Gusto Kitchen", "Emma from Gusto Kitchen", "Emma @ Gusto Kitchen"
  const at = /^(.{1,40}?)\s+(?:at|from|@)\s+(.{2,})$/i.exec(name);
  if (at && !(squash(name) === domainWord)) name = at[2] ?? name;
  name = name.replace(GENERIC_START, '').trim() || name;

  // "Emma | Gusto Kitchen", "Gusto Kitchen - Offers", "Emma, Gusto Kitchen"
  const parts = name.split(/\s*[|•·]\s*|\s+[-–—/:]\s+|:\s+|,\s+/).filter(Boolean);
  if (parts.length > 1) name = parts.find((part) => fits(part) && !isGeneric(part)) ?? parts.find((part) => !isGeneric(part)) ?? name;

  name = name.replace(COMPANY_END, '');
  for (let i = 0; i < 4; i++) {
    const shorter = name.replace(GENERIC_END, '').trim();
    if (shorter === name) break;
    // "The Northway Team" is Northway, "The Good Loaf" stays "The Good Loaf".
    name = /^the /i.test(shorter) && !squash(shorter).startsWith(domainWord.slice(0, 5)) ? shorter.replace(/^the /i, '') : shorter;
  }
  name = name.replace(/^team\s+/i, '');
  const shorter = name.replace(EXTRA_END, '').trim();
  if (shorter && shorter !== name && domainWord !== '' && squash(shorter) === domainWord) name = shorter;
  if (isGeneric(name) || !/[\p{L}\p{N}]/u.test(name)) name = '';

  // NORTHWAY OUTDOOR is easier to read as Northway Outdoor. Short ones may be initials.
  const letters = name.replace(/[^\p{L}]/gu, '');
  if (letters.length > 5 && name === name.toUpperCase()) name = name.toLowerCase().replace(/(^|[\s&-])(\p{L})/gu, (_, gap: string, c: string) => gap + c.toUpperCase());
  return { name: name.slice(0, 80), matches: name !== '' && fits(name) };
}

function isGeneric(name: string): boolean {
  const rest = name.replace(GENERIC_END, '').replace(/^(?:the|our|your)$/i, '').trim();
  return rest === '' || /^(?:sales?|shop|store|office|admin|contact|contact us|reception|website|customers?|members?|rewards?|club|us|me|online|web ?shop)$/i.test(rest);
}

/** "Emma Hart" writing from emma.hart@..., as opposed to a shop that is called what its domain says. */
function isPersonsName(name: string, local: string, isStoreName: boolean): boolean {
  if (isStoreName || name === '' || /\d/.test(name) || /\b(?:at|from|team|ltd|&|shop|store|club)\b/i.test(name)) return false;
  const words = name.toLowerCase().normalize('NFD').replace(/[^\p{L}\s'-]/gu, '').split(/\s+/).filter((w) => w.length > 1);
  if (words.length === 0 || words.length > 4) return false;
  const address = local.toLowerCase().replace(/\+.*$/, '').replace(/[^a-z]/g, '');
  if (address === '' || ROLE_ADDRESS.test(local.replace(/\+.*$/, ''))) return false;
  return words.some((w) => w.length > 2 && address.includes(w.replace(/[^a-z]/g, ''))) || address === words.map((w) => w[0]).join('');
}

function titleCase(slugged: string): string {
  return slugged.split(/[-_.]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function squash(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
}

function slug(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
