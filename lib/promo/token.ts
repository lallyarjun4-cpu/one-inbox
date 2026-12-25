// Decides whether a word could be a promo code by the look of it: SAVE20, FREESHIP, summer15,
// BDAY-7KQ2, 6338 1204 5571. What is said around it is judged in codes.ts.

import type { Page, Word } from './page.ts';
import { NEVER_A_CODE, PROMO_BITS } from './words.ts';

export type Shape =
  | 'mixed' // capitals and digits: SAVE20. Hardly ever an ordinary word
  | 'lower' // letters and digits, not all capitals: summer15
  | 'caps' // capitals only: FREESHIP. Could be somebody shouting
  | 'word' // looks like any other word: sunshine
  | 'digits'; // 4821 or 6338 1204 5571. Could be anything

export interface Token {
  code: string;
  low: string;
  at: number;
  end: number;
  first: number; // its words are page.words[first] up to, not including, page.words[past]
  past: number;
  shape: Shape;
  quoted: boolean;
  standsOut: boolean; // capitals in a line that is otherwise in ordinary letters
  solo: boolean; // nothing else on its line
  promoLike: boolean; // made of the pieces shops use: SAVE20, FREESHIP
}

export const QUOTES = '"\'“”„«»‘’‚‹›`';

/** Sizes, times, measures, dates and seasons that look like codes: 10AM, 500ML, 24-HOUR, UK10, SS26. */
const SOMETHING_ELSE = [
  /^\d+(?:st|nd|rd|th|am|pm|ml|cl|ltr|l|g|kg|mg|oz|lbs?|cm|mm|m|km|mi|ft|in|inch|hrs?|hours?|h|mins?|s|secs?|d|days?|wks?|weeks?|months?|yrs?|years?|k|bn|x|w|v|kw|kwh|gb|tb|mb|mbps|mp|hz|pk|pack|pcs?|pts?|pp?|piece|seater|ply|c|f|ish|s)$/i,
  /^\d+-(?:in|for|to|by|day|hour|hr|year|week|month|piece|pack|way|star|seater|course|night|minute|min|person|step|ply|inch|part|litre|mile|bed|seat|door|speed|ml|kg|g|off|month-old)(?:-|$)/i,
  /^(?:size-?|uk|us|eu)\d{1,2}(?:-\d+)?$/i,
  /^(?:ss|aw|fw|pf|fy|ay|h|q)-?\d{1,2}(?:-\d{2})?$/i,
  /^x{0,4}[sl]\d*$/i,
  /^(?:covid|mp|ps|usb|hdmi|wifi|wi-fi|web|ipv|a|b|m|e|s|v|t)-?\d{1,2}$/i,
  /^\d{1,2}-\d{1,2}$|^\d{1,4}-\d{1,2}-\d{1,4}$/,
  /^(?:19|20)\d{2}$|^20\d{2}-\d{2}$/,
];

export function readToken(page: Page, i: number): Token | null {
  const { words } = page;
  const word = words[i];
  if (!word?.isWord) return null;

  let past = i + 1;
  let code = word.text.replace(/['’]s$/i, '');
  const spelled = spelledOut(words, i);
  const groups = spelled ? null : inGroups(words, i);
  if (spelled) [code, past] = spelled;
  else if (groups) [code, past] = [page.text.slice(word.at, (words[groups - 1] ?? word).end), groups];
  if (!standsAlone(words, i, past)) return null;

  const shape = shapeOf(code);
  if (!shape) return null;
  const before = words[i - 1];
  const line = page.lines[word.line];
  const low = code.toLowerCase();
  return {
    code,
    low,
    at: word.at,
    end: (words[past - 1] ?? word).end,
    first: i,
    past,
    shape,
    quoted: !!before && word.gap === '' && (QUOTES.includes(before.text) || before.text === '*' || before.text === '[') && !words[past]?.isWord && words[past]?.gap === '',
    standsOut: shape !== 'word' && !isShouting(page, i, past),
    solo: !!line && !words.slice(line.first, Math.min(line.past, line.first + 60)).some((w, k) => w.isWord && (line.first + k < i || line.first + k >= past)),
    promoLike: isPromoLike(low, shape),
  };
}

function isPromoLike(low: string, shape: Shape): boolean {
  if (shape === 'digits') return false;
  if (shape === 'caps' || shape === 'word') return low.length >= 5 && PROMO_BITS.test(low);
  // Letters and then a round amount, as in PIZZA50, or a piece shops use, as in THANKS-7KQ2
  return /^[a-z]{3,}[-_]?(?:5|10|15|20|25|30|33|35|40|45|50|55|60|65|70|75|80|90|100)$/.test(low) || /\d+off/.test(low) || PROMO_BITS.test(low.replace(/\d+$/, ''));
}

export function shapeOf(code: string): Shape | null {
  if (code.length < 3 || code.length > 36) return null;
  if (SOMETHING_ELSE.some((pattern) => pattern.test(code))) return null;
  const digits = code.replace(/\D/g, '').length;
  const letters = code.replace(/[^\p{L}]/gu, '').length;
  if (letters === 0) return digits >= 4 ? 'digits' : null;
  const isUpper = code === code.toUpperCase();
  if (digits > 0) return isUpper ? 'mixed' : 'lower';
  return isUpper ? 'caps' : 'word';
}

/** S A V E 2 0: letters spaced out, or each in a box of its own. */
function spelledOut(words: Word[], i: number): [code: string, past: number] | null {
  let code = '';
  let j = i;
  for (; j < i + 20; j++) {
    const w = words[j];
    if (!w?.isWord || w.text.length !== 1 || (j > i && w.gap !== ' ' && w.gap !== '\t')) break;
    code += w.text;
  }
  return code.length >= 4 && code === code.toUpperCase() ? [code, j] : null;
}

/** 6338 1204 5571 or AB12 CD34: groups of the same length. Gives the word after the last group. */
function inGroups(words: Word[], i: number): number | null {
  const size = words[i]?.text.length ?? 0;
  if (size < 3 || size > 6) return null;
  let j = i;
  while (j < i + 8 && words[j]?.isWord && words[j]?.text.length === size && (j === i || words[j]?.gap === ' ') && /^(?=[A-Z]*\d)[A-Z0-9]+$/.test(words[j]?.text ?? '')) j++;
  return j - i >= 2 ? j : null;
}

/** False for a piece of something longer: an email address, a web address, a price, a hashtag. */
function standsAlone(words: Word[], first: number, past: number): boolean {
  const before = words[first - 1];
  if (before && words[first]?.gap === '' && first > 0) {
    if (before.isWord || '.@#£$€%&\\?~'.includes(before.text)) return false;
    if ('/+'.includes(before.text) && !looksLikeCode(words[first - 2], before.gap)) return false;
  }
  const after = words[past];
  if (after?.gap === '') {
    if (after.isWord || '@%&\\#'.includes(after.text)) return false;
    const beyond = words[past + 1];
    if ('.:'.includes(after.text) && beyond?.isWord && beyond.gap === '') return after.text === ':' && !/^\d/.test(beyond.text);
    if ('/+'.includes(after.text) && beyond?.gap === '' && !looksLikeCode(beyond, '')) return false;
  }
  return true;
}

function looksLikeCode(word: Word | undefined, gap: string): boolean {
  return !!word && gap === '' && word.isWord && /^(?=.*[A-Z])[A-Z0-9-]{4,}$/.test(word.text);
}

/** Whether the rest of the line is in capitals too, so that capitals mean nothing. */
function isShouting(page: Page, first: number, past: number): boolean {
  const line = page.lines[page.words[first]?.line ?? 0];
  if (!line) return true;
  let capitals = 0;
  let others = 0;
  for (let i = Math.max(line.first, first - 25); i < Math.min(line.past, past + 25); i++) {
    const w = page.words[i];
    if (!w?.isWord || (i >= first && i < past) || !/\p{L}{2}/u.test(w.text)) continue;
    if (w.text === w.text.toUpperCase()) {
      // Other codes and the odd NOW don't make a line a shouted one.
      if (!/\d/.test(w.text)) capitals++;
    } else others++;
  }
  return others === 0 || capitals > others;
}

/** Part of a shouted phrase: BLACK in "CODE: BLACK FRIDAY DEALS". */
export function isInPhrase(page: Page, token: Token): boolean {
  const after = page.words[token.past];
  if (!after?.isWord || after.gap !== ' ') return false;
  return /^[A-Z][A-Z'’-]+$/.test(after.text) && !NEVER_A_CODE.has(after.low);
}


