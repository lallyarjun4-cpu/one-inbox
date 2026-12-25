// Small jobs on text that comes from emails and from the address bar.

/** Text the database can keep: it refuses the character with code 0 and halves of an emoji. */
export function storable(text: string): string {
  return Buffer.from(text.replaceAll('\0', '')).toString();
}

/** At most this many characters, never cutting an emoji in half. */
export function shorten(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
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
