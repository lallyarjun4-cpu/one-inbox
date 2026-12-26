// Finds the word "code" (or voucher, coupon, promo) and works out what kind of code is meant:
// "discount code" is for paying less, "postcode" and "security code" never are.

import type { Page, Word } from './page.ts';
import { CODE_WORDS, OTHER_KINDS, OTHER_KINDS_IN_TWO, PROMO_KINDS, SLIP_WORDS, SOFT_KINDS, USE_WORDS } from './words.ts';

export interface Cue {
  first: number;
  last: number;
  promo: boolean; // "discount code": for paying less, no doubt about it
  known: boolean; // false for "Pancake Day code": could be anything
  soft: boolean; // "booking code": sometimes for paying less. The code itself has to look like it
  password: boolean; // to a sale: it can be any word
  told: boolean; // "use code": the next word is the code
  pointsOut: boolean; // "this code", "code below", "here's your code": it must be close
  atEnd: boolean; // nothing after it on its line
}

/** Said right before "code" without saying what it is for. */
const PLAIN_KINDS = new Set([
  'your', 'the', 'this', 'that', 'these', 'those', 'a', 'an', 'our', 'my', 'unique', 'personal', 'special', 'secret', 'following', 'new', 'and', 'or',
  'one', 'each', 'both', 'same', 'first', 'simple', 'handy', 'little', 'copy', 'get', 'grab', 'claim', 'reveal', 'is', 'are', 'whose', 'his', 'her', 'their', 'single-use', 'one-off',
]);

/** A password that has to do with signing in. */
const ACCOUNT =
  /\b(?:your|temporary|new|current|old|account|wi-?fi|network|reset|resetting|change|changed|changing|forgot\w*|log-?in|sign-?in|user\w*|one-time|strong|admin|create|choose|set)(?: \w+)? password|password(?: has been| was)? (?:reset|changed?|expire\w*|for your|and user|manager|protected)\b/;

const NOT_NEEDED =
  /\b(?:no|without|without a|without any|don't need|don't need a|don't need any|doesn't need a|not need a|not a|isn't a|needn't enter a|no need for a|no need to enter a|no need for)(?: \w+){0,2}$/;

/** Reads the cue at a word. Null when it isn't one, 'other' when it is a code for something else. */
export function readCue(page: Page, i: number): Cue | 'other' | null {
  const { words, low } = page;
  const word = words[i];
  if (!word?.isWord) return null;
  const isSlip = SLIP_WORDS.has(word.low);
  // "The magic word is ..." is how pubs and cafes say it.
  const isMagic = /^(?:words?|phrase|password)$/.test(word.low) && /^(?:magic|secret|special)$/.test(words[i - 1]?.low ?? '');
  // "Early access password: moonlight", "The password is ..." for a sale, not for an account.
  const isSalePassword = !isMagic && word.low === 'password' && !ACCOUNT.test(low.slice(Math.max(0, word.at - 40), word.end + 25));
  if (!isSlip && !isMagic && !isSalePassword && !CODE_WORDS.has(word.low)) return null;
  const line = word.line;
  if (isSlip && words[i + 1]?.line === line && CODE_WORDS.has(words[i + 1]?.low ?? '')) return null; // "promo code": the next word speaks

  let last = i;
  const next = words[i + 1];
  if (next?.line === line) {
    if (!isSlip && /^(?:of|review|reviews|freeze|base|camp|club|editor|sample|snippet|compliance|reviewers?)$/.test(next.low)) return null;
    if (/^(?:number|numbers|no|nr|num|word|id)$/.test(next.low) && (words[i + 2]?.line === line || next.low.startsWith('number') || next.low === 'word')) {
      last = i + 1;
      if (words[last + 1]?.text === '.') last++;
    } else if (next.text === '(' && words[i + 2]?.low === 's' && words[i + 3]?.text === ')') last = i + 3;
  }

  const lineAt = page.lines[line]?.at ?? 0;
  const ahead = low.slice(Math.max(lineAt, word.at - 60), word.at).trimEnd();
  if (NOT_NEEDED.test(ahead) && !/\b(?:use|enter|quote|apply)\b[^.]*$/.test(ahead.slice(-14))) return null;

  const prev = i > 0 && word.gap !== '\n' && word.gap !== '\t' ? words[i - 1] : undefined;
  const kind = prev?.isWord ? prev.low : (prev?.text ?? '');
  const isOneWord = !isSlip && !isMagic && !isSalePassword && word.low !== 'code' && word.low !== 'codes';
  const promo = isSlip || isOneWord || PROMO_KINDS.has(kind) || PROMO_KINDS.has(kind.replace(/'s$/, ''));
  const isOther = !isSlip && !isOneWord && !isSalePassword && (OTHER_KINDS.has(kind) || OTHER_KINDS_IN_TWO.test(ahead));
  const soft = isSalePassword || (isOther && SOFT_KINDS.has(kind));
  if (isOther && !soft) return 'other';
  // "gift card" pays, "membership card" doesn't
  if (kind === 'card' && !/\b(?:gift|e-gift|store|shopping|reward) card$/.test(ahead)) return 'other';

  const after = words[last + 1];
  const rest = low.slice(word.end, Math.min(page.lines[line]?.end ?? word.end, word.end + 80));
  return {
    first: i,
    last,
    promo,
    known: promo || isMagic || kind === '' || !prev?.isWord || PLAIN_KINDS.has(kind) || USE_WORDS.has(kind),
    soft,
    password: isSalePassword,
    told: USE_WORDS.has(kind) || /\b(?:use|using|enter|entering|apply|with|quote|type|add|mention|redeem)(?: (?:the|our|this|your|my|promo|discount|voucher|coupon|offer|special|exclusive|secret|unique))*$/.test(ahead),
    pointsOut: /\b(?:this|here's|here is|here are|these|copy|your)(?: [\w%-]+){0,4}$/.test(ahead) || /^[ ,(-]*(?:[\w']+ ){0,4}(?:below|following|this|here|above)\b/.test(rest),
    atEnd: !after || after.line !== line || (!after.isWord && !hasWordAfter(words, last + 1, line)),
  };
}

function hasWordAfter(words: Word[], from: number, line: number): boolean {
  for (let i = from; i < from + 12; i++) {
    if (words[i]?.line !== line) return false;
    if (words[i]?.isWord) return true;
  }
  return false;
}
