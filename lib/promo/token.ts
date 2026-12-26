// Decides whether a word could be a promo code by the look of it: SAVE20, FREESHIP, summer15,
// BDAY-7KQ2, 6338 1204 5571. What is said around it is judged in codes.ts.

import type { Page, Word } from './page.ts';
import { isGlued, isSavingWord, isWordAndNumber } from './pieces.ts';
import { NEVER_A_CODE } from './words.ts';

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
  promoLike: boolean; // made of the pieces shops use: SAVE20, GLOW20, FREESHIP
  saysSaving: boolean; // SAVE20, THANKS10: the word itself is about paying less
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
  /^(?:spf|rtx|gtx|iso|gu|cr|ip|hd|uhd|dvd|lte|pm|ph|vo|wd|mk|no|vol|ch|pt|ep|ks|gcse|ofsted)-?\d{1,5}\+?$/i,
];

/** `told`: it comes right after "use code", so 241, 2026, #SAVE20 and 10%OFF are codes too. */
export function readToken(page: Page, i: number, told = false): Token | null {
  const { words } = page;
  const word = words[i];
  if (!word?.isWord) return null;

  let past = i + 1;
  let code = word.text.replace(/['’]s$/i, '');
  const spelled = spelledOut(words, i);
  const groups = spelled ? null : inGroups(words, i);
  if (spelled) [code, past] = spelled;
  else if (groups) [code, past] = [page.text.slice(word.at, (words[groups - 1] ?? word).end), groups];
  if (told && words[i + 1]?.text === '%' && words[i + 1]?.gap === '' && words[i + 2]?.gap === '' && words[i + 2]?.low === 'off') {
    [code, past] = [page.text.slice(word.at, (words[i + 2] ?? word).end), i + 3];
  }
  const joined = told ? withAmpersand(words, i) : null;
  if (joined) [code, past] = [page.text.slice(word.at, (words[joined - 1] ?? word).end), joined];
  if (!standsAlone(words, i, past, told)) return null;

  const shape = told && /^\d{3,4}$/.test(code) ? 'digits' : told && /^\d+%off$/i.test(code) ? 'mixed' : shapeOf(code);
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
    saysSaving: shape === 'mixed' || shape === 'lower' ? isSavingWord(low) : false,
  };
}

function isPromoLike(low: string, shape: Shape): boolean {
  if (shape === 'digits' || /^\d+(?:for|4)\d+$/.test(low)) return false; // 3FOR2 is a deal more often than a code
  return shape === 'caps' || shape === 'word' ? isGlued(low) : isWordAndNumber(low);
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

/** 25&FREE, SAVE+SHIP: gives the word after it. */
function withAmpersand(words: Word[], i: number): number | null {
  const [mark, next] = [words[i + 1], words[i + 2]];
  const isJoined = (mark?.text === '&' || mark?.text === '+') && mark.gap === '' && next?.gap === '' && next.isWord;
  return isJoined && /^[A-Z0-9]{2,}$/.test(words[i]?.text ?? '') && /^[A-Z0-9]{2,}$/.test(next.text) ? i + 3 : null;
}

/** S A V E 2 0: letters spaced out, or each in a box of its own. */
function spelledOut(words: Word[], i: number): [code: string, past: number] | null {
  let code = '';
  let j = i;
  for (; j < i + 24; j++) {
    const w = words[j];
    if (!w || w.text.length !== 1 || (j > i && w.gap !== ' ' && w.gap !== '\t')) break;
    if (!w.isWord && !(w.text === '-' && j > i && words[j + 1]?.isWord && words[j + 1]?.text.length === 1)) break;
    code += w.text;
  }
  const isCode = code === code.toUpperCase() ? /\p{L}/u.test(code) : /^[a-z]{3,}-?\d+$/.test(code);
  return code.length >= 4 && isCode ? [code, j] : null;
}

/** 6338 1204 5571 or AB12 CD34: groups of the same length. Gives the word after the last group. */
function inGroups(words: Word[], i: number): number | null {
  const size = words[i]?.text.length ?? 0;
  if (size < 3 || size > 6) return null;
  let j = i;
  while (j < i + 8 && words[j]?.isWord && words[j]?.text.length === size && (j === i || words[j]?.gap === ' ') && /^(?=[A-Z]*\d)[A-Z0-9]+$/.test(words[j]?.text ?? '')) j++;
  // STEP1 STEP2 STEP3 is not one long code
  const start = /^\p{L}{3,}/u.exec(words[i]?.text ?? '')?.[0];
  return j - i >= 2 && !(start && words[i + 1]?.text.startsWith(start)) ? j : null;
}

/** False for a piece of something longer: an email address, a web address, a price, a hashtag. */
function standsAlone(words: Word[], first: number, past: number, told: boolean): boolean {
  const before = words[first - 1];
  if (before && words[first]?.gap === '' && first > 0) {
    if (before.isWord || '.@£$€%&\\?~'.includes(before.text) || (before.text === '#' && !told)) return false;
    if ('/+'.includes(before.text) && words[first - 2]?.low !== 'w' && !looksLikeCode(words[first - 2], before.gap)) return false;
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


