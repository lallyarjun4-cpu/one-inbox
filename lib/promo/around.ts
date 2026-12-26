// Small questions about what stands around a word on the page. codes.ts asks them about every
// word that could be a code.

import type { Line, Page, Word } from './page.ts';
import { QUOTES, readToken } from './token.ts';
import type { Token } from './token.ts';

/** What may come after a code: "SAVE20 at checkout", "SAVE20 for 20% off". */
export const FOLLOWS_A_CODE = new Set([
  'at', 'for', 'to', 'on', 'when', 'and', 'or', 'online', 'in', 'before', 'by', 'until', 'till', 'today', 'now', 'if', 'with', 'during', 'this', 'valid',
  'expires', 'ends', 'gets', 'gives', 'copy', 'as', 'instore', 'in-store', 'which', 'while', 'tonight', 'plus', 'over', 'from', 'via', 'code', 'is', 'then',
  'takes', 'saves', 'works', 'still', 'unlocks', 'applied', 'applies', 'will', 'has', 'was', 'knocks', 'brings', 'cuts', 'between', 'through', 'thru', 'only',
]);

/** What a code does. Said about a word, it makes the word look like a code: "SAVE20 ends tonight". */
const DOES =
  /^(?:(?:still |only |now |just )?(?:ends|expires|expiring|lasts|finishes|closes|runs out|works|applies|copy|copied|valid|knocks|unlocks|cuts|halves|doubles)\b|(?:is|are) (?:live until|live till|live now|still|valid|active|yours|good for|good until|your|waiting|ready to use|the code|all you need|worth)\b|(?:will |also |still )?(?:gets?|gives?|takes?|saves?|brings?|bags?|scores?) (?:you|your|£|\$|€|\d|an? |extra|another|off|them|everyone|everything))/;

export function lineOf(page: Page, t: Token): Line | undefined {
  return page.lines[page.words[t.first]?.line ?? 0];
}

export function lineNumber(page: Page, t: Token): number {
  return page.words[t.first]?.line ?? 0;
}

/** From the start of the sentence a code is in to its end, never past the line it is on. */
export function sentenceAround(page: Page, t: Token): [from: number, to: number] {
  const line = lineOf(page, t);
  if (!line) return [t.at, t.end];
  const start = Math.max(line.at, t.at - 260);
  let from = start;
  for (const mark of page.low.slice(start, t.at).matchAll(/[.!?](?=\s)|[|•·]/g)) from = start + mark.index + 1;
  const to = Math.min(line.end, t.end + 260);
  const stop = /[.!?](?=\s|$)|[|•·]/.exec(page.low.slice(t.end, to));
  return [from, stop ? t.end + stop.index + 1 : to];
}

export function startsLine(page: Page, t: Token): boolean {
  const line = lineOf(page, t);
  if (!line) return false;
  for (let i = t.first - 1; i >= line.first && i > t.first - 6; i--) if (page.words[i]?.isWord) return false;
  return true;
}

export function endsLine(page: Page, t: Token): boolean {
  const past = lineOf(page, t)?.past ?? 0;
  for (let i = t.past; i < past; i++) {
    if (page.words[i]?.isWord) return false;
    if (/[.!?]/.test(page.words[i]?.text ?? '')) return true;
  }
  return true;
}

/** At the start of a line or a sentence, or after a mark that points at it: "Online: SAVE20". */
export function isPointedAt(page: Page, t: Token): boolean {
  if (startsLine(page, t)) return true;
  let before = page.words[t.first - 1];
  if (before && QUOTES.includes(before.text)) before = page.words[t.first - 2];
  if (before && /^(?:is|it's)$/.test(before.low)) return true; // "the right one is SAVE20"
  return !!before && !before.isWord && !',&/%£$€'.includes(before.text);
}

export function followedByUse(page: Page, t: Token): boolean {
  return endsLine(page, t) || page.words[t.past]?.isWord === false || FOLLOWS_A_CODE.has(page.words[t.past]?.low ?? '');
}

/** Nothing after it that it could belong to, unlike RTX3060 in "with RTX3060 graphics". */
export function endsPhrase(page: Page, t: Token): boolean {
  return followedByUse(page, t) && page.words[t.past]?.text !== '-' && page.words[t.past]?.text !== '/';
}

export function doesSomething(page: Page, t: Token): boolean {
  const line = lineOf(page, t);
  return !!line && DOES.test(page.low.slice(t.end, Math.min(line.end, t.end + 40)).trimStart());
}

/** The first word between two places, if it could be a code. */
export function firstToken(page: Page, first: number, past: number): Token | null {
  for (let i = first; i < past && i < first + 8; i++) if (page.words[i]?.isWord) return readToken(page, i);
  return null;
}

/** The word that ends here, or the whole of a long number or of letters printed with gaps. */
export function lastTokenEndingAt(page: Page, i: number): Token | null {
  const { words } = page;
  let best = readToken(page, i);
  for (let j = i - 1; j > i - 20 && words[j]?.isWord && words[j + 1]?.gap === ' '; j--) {
    const longer = readToken(page, j);
    const isSpelled = words[j]?.text.length === 1;
    if (longer && longer.past === i + 1 && (isSpelled || longer.shape !== 'caps')) best = longer;
    else if (longer || !isSpelled) break;
  }
  return best;
}

/** The next word on the same line: "enter the SAVE20", "key in SAVE20", "use: SAVE20". */
export function tokenAfter(page: Page, i: number): Token | null {
  const { words } = page;
  const line = words[i]?.line;
  let j = i + 1;
  while (j < i + 5 && words[j]?.line === line && (!words[j]?.isWord || /^(?:the|our|your|in|offer|discount|promo|reference|ref)$/.test(words[j]?.low ?? ''))) j++;
  return words[j]?.line === line ? readToken(page, j) : null;
}

/** Steps back over quotes. */
export function overQuotes(words: Word[], i: number): number {
  while (i > 0 && words[i] && !words[i]?.isWord && QUOTES.includes(words[i]?.text ?? '')) i--;
  return i;
}

/** One of several single words in capitals, such as WOMEN, FOOTWEAR and OUTLET in a menu. */
export function isInMenu(page: Page, t: Token): boolean {
  const n = lineNumber(page, t);
  return [n - 1, n + 1].some((k) => {
    const line = page.lines[k];
    const other = line ? firstToken(page, line.first, line.past) : null;
    return !!other?.solo && other.shape === 'caps' && !other.promoLike;
  });
}

/** The word that a place in the text is in. */
export function wordAt(words: Word[], at: number): number {
  let low = 0;
  let high = words.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((words[middle]?.end ?? 0) > at) high = middle;
    else low = middle + 1;
  }
  return low;
}
