// Small jobs on text that comes from emails and from the address bar.

/** Text the database can keep: it refuses the character with code 0 and halves of an emoji. */
export function storable(text: string): string {
  return Buffer.from(text.replaceAll('\0', '')).toString();
}

/** Outlook promises text in most places. Should anything else turn up there, it counts as nothing. */
export function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** At most this many characters, never cutting an emoji in half. */
export function shorten(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

// Control characters, and the ones that make the text after them run backwards.
const UNWANTED = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;
// Shops pad the start of an email with characters nobody can see, to hide the rest of it in a list.
// One on its own can be part of an emoji or a word, so only two or more in a row go.
const GAPS = /[\s\u00AD\u034F\u115F\u1160\u180E\u200B-\u200F\u2060-\u2064\u2800\u3164\uFFFC]{2,}|\s/g;

/** What somebody would read, on one line. */
export function oneLine(text: unknown, length: number): string {
  const start = storable(asText(text).slice(0, length * 10));
  return shorten(start.replace(UNWANTED, '').replace(GAPS, ' ').trim(), length);
}

/** What to look for, in lower case. Every word has to be found, so a few are plenty. */
export function searchWords(q: string | undefined): string[] {
  const words = storable(q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return [...new Set(words)].slice(0, 20).map((word) => shorten(word, 100));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids in our own tables. Anything else would make the database complain instead of finding nothing. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
