// Finds the promo codes in an email.
//
// Three kinds of proof. The word "code" (or voucher, coupon, promo) close by, see cues.ts. Being
// told what to do with a word: "use SAVE20 at checkout", "SAVE20 for 20% off". And, in marketing
// only, the look of it: nobody but a shop writes SAVE20 or FREESHIP.
// Security codes, order numbers and codes that are meant for friends are left out.

import {
  doesSomething, endsLine, endsPhrase, firstToken, FOLLOWS_A_CODE, followedByUse, isInMenu, isPointedAt, lastTokenEndingAt, lineNumber, lineOf,
  overQuotes, sentenceAround, startsLine, tokenAfter, wordAt,
} from './around.ts';
import { codesInLinks } from './codeLinks.ts';
import { readCue } from './cues.ts';
import type { Cue } from './cues.ts';
import type { Deal } from './deals.ts';
import { isForFriends } from './friends.ts';
import type { Page } from './page.ts';
import { isCount, isEventName } from './pieces.ts';
import { isInPhrase, QUOTES, readToken } from './token.ts';
import type { Token } from './token.ts';
import { CODE_WORDS, GRAMMAR, LABELS, NEVER_A_CODE, ORDINARY, SCHEMES, SLIP_WORDS, TILL_WORDS, USE_WORDS, WAYS_TO_PAY } from './words.ts';

export interface FoundCode {
  code: string; // exactly as printed
  at: number;
  end: number;
  sure: boolean; // what is said around it makes it a promo code in any email, not only in marketing
  href: string | null; // the link it was read from
}

/**
 * What makes a word a code, from the best proof to the weakest.
 * promo: called a promo code, a voucher or the like. code: called a code. used: "use SAVE20".
 * soft: called a code of some other kind ("booking code"). looks: it only looks like one.
 */
type Proof = 'promo' | 'code' | 'used' | 'soft' | 'looks';

const MAX_CUES = 300;
const MAX_CODES = 40;
const MAX_LOOKED = 600; // words judged in each of the searches below. A long email has 50

export function findCodes(page: Page, deals: Deal[], store: string): FoundCode[] {
  const { words, lines, low } = page;
  const found = new Map<string, FoundCode>();
  const storeWord = store.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  // 1. The word "code", when the code comes right after it or later in the same sentence.
  const waiting: Cue[] = [];
  const others = new Set<string>(); // codes for something else: "Door code: HOME20"
  let cues = 0;
  for (let i = 0; i < words.length && cues < MAX_CUES; i++) {
    const cue = readCue(page, i);
    if (!cue) continue;
    cues++;
    if (cue === 'other') {
      const t = codeForSomethingElse(i);
      if (t) others.add(t.low);
      continue;
    }
    const t = afterCue(cue);
    if (!t) waiting.push(cue);
    else if (!isSettled(t)) {
      take(t, proofOf(cue), cue);
      takeMore(t, proofOf(cue));
    }
  }

  // 2. "use SAVE20 at checkout", "20% off with SAVE20", "SAVE20 for 20% off"
  usedAtTheTill();
  nextToDeals();

  // 3. The word "code" with nothing useful in its own sentence: the code is on a line of its own.
  for (const cue of waiting) {
    const column = inColumn(cue);
    for (const t of column) take(t, proofOf(cue), cue);
    if (column.length > 0) continue;
    const t = before(cue) ?? inNextSentence(cue) ?? onLinesAfter(cue) ?? onLinesBefore(cue);
    if (!t) continue;
    take(t, proofOf(cue), cue);
    if (t.solo) alsoInList(t, proofOf(cue));
  }

  // 4. SAVE20 with nothing said about it.
  inBoxes();
  withoutACue();

  // 5. Links that carry it.
  const sells = (from: number, to: number) => savesBetween(from, to) || PAYING_LESS.test(low.slice(Math.max(0, from), to));
  for (const code of codesInLinks(page, found, sells, (from, to) => SIGNING_IN.test(low.slice(Math.max(0, from), to)))) {
    if (found.size < MAX_CODES) found.set(code.code.toLowerCase(), code);
  }
  return [...found.values()].sort((a, b) => a.at - b.at);

  // Taking a code

  function take(t: Token, proof: Proof, cue?: Cue): void {
    const [from, to] = sentenceAround(page, t);
    const hasDeal = proof === 'looks' ? savesBetween(from, to) : dealsBetween(from, to);
    if (others.has(t.low) && proof !== 'promo' && !(hasDeal && (hints(t) > 0 || doesSomething(page, t)))) return;
    // For a code on a line of its own, what it is for is said where the word "code" is.
    const said = cue && (cue.first < t.first ? low.slice(words[cue.first]?.at ?? 0, Math.min((words[cue.first]?.at ?? 0) + 120, t.at)) : low.slice(t.end, words[cue.last]?.end));
    const over = proof === 'looks' && t.solo ? low.slice(lines[lineNumber(page, t) - 1]?.at ?? t.at, t.at) : '';
    if ((!cue?.password && isForSomethingElse(t, `${low.slice(from, to)} ${said ?? over}`, hasDeal, proof)) || isSeason(t) || isForFriends(page, t, from, to, hasDeal)) return;
    const sure = proof === 'promo' || hasDeal || (proof === 'soft' ? hints(t) > 1 && isNearDeal(t) : isSure(t, proof));

    const earlier = found.get(t.low);
    if (!earlier && [...found.values()].some((c) => t.at >= c.at && t.end <= c.end)) return; // a piece of a longer one
    if (earlier) {
      earlier.sure ||= sure;
      // The body is a better guide to how it is written than a subject in capitals.
      if (earlier.at < page.bodyAt && t.at >= page.bodyAt) Object.assign(earlier, { code: t.code, at: t.at, end: t.end });
    } else if (found.size < MAX_CODES) {
      found.set(t.low, { code: t.code, at: t.at, end: t.end, sure, href: null });
    }
  }

  /**
   * Whether a code with no deal in its own sentence is for paying less in any email at all. One
   * that could be anything (XK4-99PT) needs the offer before it: a sign-in code is often followed
   * by "Save 20% on your next order".
   */
  function isSure(t: Token, proof: Proof): boolean {
    if (t.shape === 'digits') return isInBox(t) && isNearDeal(t);
    if (AT_THE_TILL.test(low.slice(...sentenceAround(page, t)))) return true;
    if (proof !== 'looks' && repeatsAmount(t)) return true;
    if (proof !== 'looks' && (REDEEM.test(low.slice(Math.max(0, t.at - 30), t.at)) || (hints(t) > 0 && doesSomething(page, t)))) return true;
    if (hints(t) > 1 && (isNearDeal(t) || (t.saysSaving && proof !== 'looks'))) return true;
    const above = lines[lineNumber(page, t) - 1];
    if (t.solo && above && (hints(t) > 0 || looksRandom(t) || isInBox(t)) && savesBetween(above.at, above.end)) return true;
    if (proof === 'looks') return false;
    const from = Math.max(low.lastIndexOf('\n', Math.max(0, t.at - 160)), 0);
    return savesBetween(from, t.at) || PROMISING.test(low.slice(from, t.at));
  }

  /** "SAVE10, SAVE20 or SAVE30": carries on after the first one. */
  function takeMore(first: Token, proof: Proof): void {
    let last = first;
    for (let n = 0; n < 12; n++) {
      let i = last.past;
      let joined = false;
      while (i < last.past + 4 && words[i] && (!words[i]?.isWord || /^(?:or|and|then|plus)$/.test(words[i]?.low ?? ''))) {
        if (/^(?:or|and|,|\/|&|\+)$/.test(words[i]?.low ?? '')) joined = true;
        i++;
      }
      const next = joined ? readToken(page, i) : null;
      if (!next || next.shape !== last.shape || next.shape === 'word' || isOrdinary(next)) break;
      if (next.shape === 'caps' && !next.standsOut) break;
      take(next, proof);
      last = next;
    }
    // "LADIES20 for womenswear and GENTS20 for menswear", "PIZZA25 for pizza or SIDES for a side"
    if (first.shape !== 'mixed' && first.shape !== 'lower') return;
    const end = sentenceAround(page, first)[1];
    for (let i = last.past; i < last.past + 40 && (words[i]?.at ?? end) < end; i++) {
      if (!/^(?:or|and|with|use|code|then|,|;|:)$/.test(words[i - 1]?.low ?? '')) continue;
      const next = readToken(page, i);
      if (next && !isOrdinary(next) && followedByUse(page, next) && (next.shape === first.shape ? hints(next) > 1 : next.shape === 'caps' && next.standsOut && words[next.past]?.low === 'for')) take(next, proof);
    }
  }

  /** Found before, with nothing more to learn about it. */
  function isSettled(t: Token): boolean {
    const known = found.get(t.low);
    return !!known?.sure && known.at >= page.bodyAt;
  }

  // Judging a word by its looks

  /**
   * How much a word looks as if a shop made it up. SAVE20 in an email with "20% off" is 3,
   * THANKS15 without a deal is 2, GLOW10 is 1 (it could be a face cream) and SOFAS is 0.
   */
  function hints(t: Token): number {
    if (t.shape === 'digits' || isCount(t.low)) return 0;
    const letters = t.low.replace(/[^\p{L}]/gu, '');
    const isNamed = t.shape !== 'caps' && t.shape !== 'word' && letters.length > 2 && storeWord.startsWith(letters);
    return (t.promoLike || isNamed ? 1 : 0) + (t.saysSaving ? 1 : 0) + (matchesDeal(t) ? 1 : 0);
  }

  function matchesDeal(t: Token): boolean {
    const numbers: string[] = t.code.match(/\d+/g) ?? [];
    // PIZZA241 is how shops write 2 for 1.
    if (numbers.includes('241') && deals.some((d) => d.numbers.includes('2') && d.numbers.includes('1'))) return true;
    return numbers.some((n) => deals.some((d) => d.kind !== 'price' && d.numbers.includes(n)));
  }

  function isOrdinary(t: Token): boolean {
    return NEVER_A_CODE.has(t.low) || ORDINARY.has(t.low);
  }

  function isStore(t: Token): boolean {
    const word = t.low.replace(/[-_]/g, '');
    return storeWord.length > 2 && (storeWord.startsWith(word) || word === storeWord);
  }

  /** SUMMER26 before "collection", or "SPRING26 is here", is a season and not a code. */
  function isSeason(t: Token, isGuess = false): boolean {
    if (t.shape !== 'mixed' && t.shape !== 'lower') return false;
    const next = words[t.past];
    if (next?.gap === ' ' && /^(?:collection|collections|range|lookbook|edit|drop|trends|season|styles|catalogue|catalog|campaign|show|festival|conference|summit|expo|awards)$/.test(next.low)) return true;
    return isGuess && !matchesDeal(t) && /^(?:spring|summer|autumn|winter|fall|xmas|christmas|easter|halloween|holiday|bfcm|bf|cyber|blackfriday|mothersday|fathersday|festive|party|resort|cruise|fw|new|year|newyear)-?(?:20)?(?:2[4-9]|3[0-5])$/.test(t.low);
  }

  /** A brand or a scheme: "20% off with DYSON", when it is also written Dyson somewhere. */
  function isName(t: Token): boolean {
    if (SCHEMES.has(t.low)) return true;
    let at = low.indexOf(t.low);
    for (let n = 0; at >= 0 && n < 8; n++) {
      const isWhole = !/[\p{L}\d]/u.test((low[at - 1] ?? ' ') + (low[at + t.low.length] ?? ' '));
      const print = page.text.slice(at, at + t.low.length);
      if (isWhole && print !== t.code && print !== t.low) return true;
      at = low.indexOf(t.low, at + t.low.length);
    }
    return false;
  }

  // Judging a word by what is around it

  function inSubject(line: number): boolean {
    return (lines[line]?.at ?? 0) < page.bodyAt;
  }

  function dealsBetween(from: number, to: number): boolean {
    return deals.some((d) => d.at < to && d.end > from);
  }

  /** The same without "from £19", which is only a price. */
  function savesBetween(from: number, to: number): boolean {
    return deals.some((d) => d.at < to && d.end > from && d.kind !== 'price');
  }

  /** A deal on the same line, or on the one before or after it. */
  function isNearDeal(t: Token): boolean {
    const n = lineNumber(page, t);
    const from = inSubject(n - 1) ? (lines[n]?.at ?? 0) : (lines[n - 1]?.at ?? 0);
    return savesBetween(Math.max(from, t.at - 200), Math.min(lines[n + 1]?.end ?? t.end, t.end + 200));
  }

  function isForSomethingElse(t: Token, sentence: string, hasDeal: boolean, proof: Proof): boolean {
    if (TEXT_IN.test(sentence)) return true;
    if (t.shape === 'digits') return SIGNING_IN.test(sentence) || FOR_SOMETHING_ELSE.test(sentence);
    // "Verify your email with 7KQ2PL and get 10% off" is a security code all the same.
    if (SIGNING_IN.test(sentence)) return !(hasDeal && t.shape === 'caps') && !(hints(t) > 0 && (hasDeal || (t.shape === 'caps' && isNearDeal(t)))) && !dealsBetween(t.end, t.end + 12) && !/\bat (?:the )?checkout\b/.test(sentence);
    return FOR_SOMETHING_ELSE.test(sentence) && !hasDeal && proof !== 'promo' && !t.saysSaving;
  }

  function endsLineOrSentence(t: Token): boolean {
    return endsLine(page, t) || /[.!?,;)]/.test(words[t.past]?.text ?? '');
  }

  /** CHILL39 in a sentence with "£39" */
  function repeatsAmount(t: Token): boolean {
    const number = /\d+/.exec(t.code)?.[0];
    if (!number || t.shape === 'digits' || isOrderLike(t)) return false;
    const sentence = low.slice(...sentenceAround(page, t));
    return new RegExp(`[£$€] ?${number}(?!\\d)|(?<!\\d)${number}(?:%| ?(?:% )?off\\b| points\\b|gb\\b)`).test(sentence.replace(t.low, ''));
  }

  function tillInSentence(t: Token): boolean {
    const sentence = low.slice(...sentenceAround(page, t));
    return AT_THE_TILL.test(sentence) || IN_PERSON.test(sentence);
  }

  function followedByTill(t: Token): boolean {
    for (let i = t.past; i < t.past + 5 && words[i]?.line === lineNumber(page, t); i++) if (TILL_WORDS.has(words[i]?.low ?? '')) return true;
    return false;
  }

  function hasCue(line: number): boolean {
    const { first, past } = lines[line] ?? { first: 0, past: 0 };
    for (let i = first; i < past && i < first + 40; i++) if (CODE_WORDS.has(words[i]?.low ?? '')) return true;
    return false;
  }

  /** Whether the email talks about codes at all, here or within a few lines of a place. */
  function talksOfCodes(near?: number): boolean {
    if (near === undefined) return cues > 0 || found.size > 0 || AT_THE_TILL.test(low);
    for (let n = Math.max(0, near - 8); n <= near + 8 && n < lines.length; n++) {
      if (hasCue(n) || AT_THE_TILL.test(low.slice(lines[n]?.at, lines[n]?.end))) return true;
    }
    return false;
  }

  // 1. The word "code"

  /** "Team code: BLUE20", "The door code is DOOR20", or on the next line */
  function codeForSomethingElse(cue: number): Token | null {
    let i = cue + 1;
    while (i < cue + 6 && (!words[i]?.isWord || /^(?:is|was|number|no|for|today|to|use|your|the)$/.test(words[i]?.low ?? ''))) i++;
    const t = readToken(page, i, true);
    return t && (words[i]?.line ?? 0) <= (words[cue]?.line ?? 0) + 1 ? t : null;
  }

  function afterCue(cue: Cue): Token | null {
    let i = afterBrackets(cue.last + 1);
    let isPointed = false;
    let isColon = false;
    for (; i < words.length && i < cue.last + 9; i++) {
      const w = words[i];
      if (!w) return null;
      if (w.isWord) {
        if (!/^(?:is|are|was|it's|reads)$/.test(w.low)) break;
        isPointed = true;
      } else if (w.text === '?' && i === cue.last + 1) {
        isPointed = true; // "The code? SAVE20"
      } else if (w.text === '.' || w.text === '!' || w.text === '?') {
        if (words[i + 1]?.gap !== '') return laterInSentence(cue, i);
      } else if (!QUOTES.includes(w.text)) {
        isPointed = true;
        if (w.text === ':' || w.text === '=') isColon = true;
      }
    }
    const t = readToken(page, i, true);
    const cueLine = words[cue.last]?.line ?? 0;
    const line = words[i]?.line ?? 0;
    if (line !== cueLine && (line > cueLine + 1 || inSubject(cueLine))) return null;
    if (t && line !== cueLine) {
      // On the next line, with nothing in between: "Use code" and then "SAVE20 at checkout"
      return fitsAlone(t, cue) || (startsLine(page, t) && followedByUse(page, t) && fits(t, cue, false, false)) ? withNumber(t) : null;
    }
    if (t && fits(t, cue, isPointed, isColon)) return withNumber(t);
    return laterInSentence(cue, i);
  }

  /** Steps over the brackets in "code (CDP) 884213" and "code (one use only): KQ72MM", but not in "code (SAVE20)". */
  function afterBrackets(i: number): number {
    if (words[i]?.text !== '(') return i;
    let j = i + 1;
    while (j < i + 10 && words[j] && words[j]?.text !== ')') j++;
    if (words[j]?.text !== ')') return i;
    const next = words[j + 1];
    const isMore = next?.line === words[i]?.line && (next?.text === ':' || (next?.isWord && !!readToken(page, j + 1, true) && /\d/.test(next.text)));
    return isMore ? j + 1 : i;
  }

  /** Whether the word right after "code" is the code. */
  function fits(t: Token, cue: Cue, isPointed: boolean, isColon: boolean): boolean {
    if (cue.password) return (isNearDeal(t) || EARLY.test(low)) && !isOrdinary(t) && t.code.length > 3 && (t.quoted || ((isColon || t.shape !== 'word') && endsPhrase(page, t)));
    if (cue.soft) return hints(t) > 0 && t.shape !== 'word' && (t.shape !== 'caps' || t.standsOut) && (isNearDeal(t) || tillInSentence(t));
    const isNever = NEVER_A_CODE.has(t.low);
    switch (t.shape) {
      case 'mixed':
        return true;
      case 'lower':
        return !isNever;
      case 'digits':
        return cue.promo || dealsBetween(t.end, t.end + 25) || tillInSentence(t);
      case 'caps':
        // "Use code MORE at checkout", but not "CODE BELOW" or "USE CODE NOW"
        if (isNever) return t.standsOut && (t.quoted || (!GRAMMAR.has(t.low) && (cue.told || isColon) && followedByUse(page, t)));
        if (ORDINARY.has(t.low)) return t.quoted || t.standsOut || (isColon && endsLine(page, t)) || (cue.told && followedByUse(page, t));
        return t.quoted || !isInPhrase(page, t);
      case 'word':
        if (t.quoted) return !isNever && t.code.length >= 4;
        if (isNever || ORDINARY.has(t.low) || t.code.length < 4) return false;
        if (isColon) return endsLine(page, t) || followedByUse(page, t);
        // "the code is slowdown", but not "the code is case-sensitive"
        if (isPointed) return (t.promoLike || hasInnerCapital(t)) && endsPhrase(page, t);
        return cue.told && followedByUse(page, t);
    }
  }

  /** "Your code for 10% off your first order: HELLO10", "the code you need is SAVE20" */
  function laterInSentence(cue: Cue, from: number): Token | null {
    const line = words[cue.last]?.line;
    for (let i = from; i < words.length && i < from + 28; i++) {
      const w = words[i];
      if (!w || w.line !== line) return null;
      if (w.isWord && (CODE_WORDS.has(w.low) || SLIP_WORDS.has(w.low))) return null;
      if ((w.text === '.' || w.text === '!' || w.text === '?') && words[i + 1]?.gap !== '') return null;
      const t = i > from || !w.isWord ? readToken(page, i) : null;
      if (!t || t.first <= cue.last) continue;
      const pointer = words[i - 1];
      const isPointed = !!pointer && (/^(?:is|are|was|it's|reads)$/.test(pointer.low) || (!pointer.isWord && !',.)%£$€&/'.includes(pointer.text)));
      if (t.shape === 'mixed' && (hints(t) > 0 || (isPointed && !cue.soft))) return t;
      if (!isPointed || (cue.soft && hints(t) === 0)) continue;
      if (t.shape === 'lower' && (hints(t) > 0 || t.quoted)) return t;
      if (t.shape === 'digits' && cue.promo) return t;
      if (t.shape === 'caps' && !isOrdinary(t) && (t.quoted || t.standsOut || (endsLine(page, t) && pointer?.text === ':'))) return t;
      if (t.shape === 'word' && t.quoted && !NEVER_A_CODE.has(t.low) && t.code.length >= 5) return t;
    }
    return null;
  }

  /** "There's a code hidden in this email. Psst, it's HIDEANDSEEK." */
  function inNextSentence(cue: Cue): Token | null {
    if (deals.length === 0 && !cue.promo) return null;
    const line = words[cue.last]?.line;
    for (let i = cue.last + 1; i < cue.last + 32 && words[i]?.line === line; i++) {
      if (CODE_WORDS.has(words[i]?.low ?? '')) return null;
      const pointer = words[words[i - 1]?.isWord ? i - 1 : i - 2]?.low ?? '';
      if (!words[i]?.isWord || !(/^(?:is|it's|its)$/.test(pointer) || words[i - 1]?.text === ':')) continue;
      const t = readToken(page, i);
      if (!t || isOrdinary(t) || isStore(t) || !endsPhrase(page, t)) continue;
      if (t.shape === 'caps' ? t.standsOut && t.code.length > 3 : t.shape !== 'word' && t.shape !== 'digits' && (hints(t) > 0 || looksRandom(t))) return t;
    }
    return null;
  }

  /** "SAVE20 is your code", "with the FREESHIP code" */
  function before(cue: Cue): Token | null {
    const line = words[cue.first]?.line;
    const i = overQuotes(words, cue.first - 1);
    const near = lastTokenEndingAt(page, i);
    if (near && words[near.first]?.line === line && !isStore(near) && !NEVER_A_CODE.has(near.low) && !(cue.soft && hints(near) === 0)) {
      if (near.shape === 'mixed' || (near.shape === 'lower' && hints(near) > 0)) return near;
      if (near.shape === 'caps' && near.standsOut && near.code.length >= 4 && !ORDINARY.has(near.low)) return near;
    }
    // "X is your ... code", "X: your code for 20% off"
    for (let j = i; j > cue.first - 9 && j > 0; j--) {
      const w = words[j];
      if (!w || w.line !== line || w.text === '.') return null;
      if (w.low !== 'is' && !'-–—:='.includes(w.text)) continue;
      const t = lastTokenEndingAt(page, overQuotes(words, j - 1));
      if (!t || words[t.first]?.line !== line) continue;
      if (cue.soft && hints(t) === 0) return null;
      if (t.shape === 'mixed' || (t.shape === 'lower' && hints(t) > 0) || (t.shape === 'digits' && cue.promo)) return t;
      return t.shape === 'caps' && (t.standsOut || t.quoted || hints(t) > 0) && !isOrdinary(t) && !isStore(t) ? t : null;
    }
    return null;
  }

  function onLinesAfter(cue: Cue): Token | null {
    const cueLine = words[cue.last]?.line ?? 0;
    if (inSubject(cueLine)) return null; // the next line is the top of the email
    for (let n = cueLine + 1; n <= cueLine + 4; n++) {
      const line = lines[n];
      if (!line) return null;
      const t = firstToken(page, line.first, line.past);
      if (t && (cue.atEnd || cue.pointsOut || t.shape === 'mixed') && (n <= cueLine + 2 || t.shape === 'mixed' || hints(t) > 0) && fitsAlone(t, cue)) return t;
      if (t?.shape === 'mixed' && startsLine(page, t) && hints(t) > 0) return t;
      // Another "code" further down speaks for what comes after it.
      if (hasCue(n)) return null;
    }
    return null;
  }

  /** A table with "Spend", "Save" and "Code" above it: the codes are all in one column. */
  function inColumn(cue: Cue): Token[] {
    const n = words[cue.first]?.line ?? 0;
    const row = lines[n]?.row;
    let start = n;
    while (lines[start - 1]?.row === row && start > n - 8) start--;
    let past = n + 1;
    while (lines[past]?.row === row && past < n + 8) past++;
    const cells = past - start;
    const line = lines[n];
    if (cells < 2 || inSubject(n) || !line || line.past - line.first > 4) return [];
    const beside = lines[n + 1];
    if (n + 1 < past && beside && firstToken(page, beside.first, beside.past)?.solo) return []; // "Code" and SAVE20 side by side
    const codes: Token[] = [];
    for (let at = past; at < past + 20 * cells; at += cells) {
      const cell = lines[at + n - start];
      if (!cell || lines[at]?.row !== lines[at + cells - 1]?.row || lines[at]?.row === lines[at + cells]?.row) break;
      const t = firstToken(page, cell.first, cell.past);
      if (t?.solo && !NEVER_A_CODE.has(t.low) && !isStore(t) && (t.shape !== 'digits' || cue.promo) && (t.shape !== 'word' || t.quoted)) codes.push(t);
    }
    return codes;
  }

  function onLinesBefore(cue: Cue): Token | null {
    const cueLine = words[cue.first]?.line ?? 0;
    for (let n = cueLine - 1; n >= cueLine - 2 && n >= 0 && !inSubject(n); n--) {
      const line = lines[n];
      const t = line ? firstToken(page, line.first, line.past) : null;
      if (!t?.solo || isStore(t) || NEVER_A_CODE.has(t.low) || (cue.soft && hints(t) === 0)) continue;
      if (t.shape === 'mixed' || (t.shape === 'lower' && hints(t) > 0)) return t;
      if (t.shape === 'caps' && !ORDINARY.has(t.low) && (hints(t) > 0 || (cue.pointsOut && n === cueLine - 1))) return t;
      if (t.shape === 'digits' && cue.promo) return t;
    }
    return null;
  }

  /** Whether a code on a line of its own, near the word "code", is the one meant. */
  function fitsAlone(t: Token, cue: Cue): boolean {
    if (!t.solo || (cue.soft && hints(t) === 0)) return false;
    if (t.shape === 'mixed' || t.shape === 'lower') return true;
    if (t.shape === 'digits') return cue.promo || (deals.length > 0 && !cue.known);
    if (NEVER_A_CODE.has(t.low) || isStore(t)) return false;
    if (t.shape === 'word') return t.quoted;
    if (ORDINARY.has(t.low)) return t.quoted || (cue.atEnd && (cue.told || cue.promo) && t.code.length > 3);
    return hints(t) > 0 || !isInMenu(page, t);
  }

  /** More codes on the lines around the first: a list or a table of them. */
  function alsoInList(t: Token, proof: Proof): void {
    const at = lineNumber(page, t);
    let quiet = 0;
    for (let n = at + 1; n < at + 24 && quiet < 4; n++) {
      const line = lines[n];
      const next = line ? firstToken(page, line.first, line.past) : null;
      quiet++;
      // "Students", STUDENT15, "Teachers", TEACH10: a word and a round number is enough here.
      if (next && next.shape === t.shape && next.shape !== 'digits' && next.solo && hints(next) > (t.shape === 'mixed' ? 0 : 1)) {
        take(next, proof);
        quiet = 0;
      }
    }
  }

  /** "SUMMER 20" when that is how it is printed after "use code". */
  function withNumber(t: Token): Token {
    const next = words[t.past];
    const after = words[t.past + 1];
    if (t.shape !== 'caps' || !next || next.gap !== ' ' || !/^\d{1,3}$/.test(next.text) || (after && after.gap === '' && !'.,!)"\'’”'.includes(after.text))) return t;
    if (after && after.isWord && after.line === next.line && !FOLLOWS_A_CODE.has(after.low)) return t;
    const code = `${t.code} ${next.text}`;
    return { ...t, code, low: code.toLowerCase(), end: next.end, past: t.past + 1, shape: 'mixed' };
  }

  // 2. Told what to do with it

  function usedAtTheTill(): void {
    let looked = 0;
    for (let i = 0; i < words.length && looked < MAX_LOOKED && found.size < MAX_CODES; i++) {
      const w = words[i];
      if (!w?.isWord) continue;
      const verb = w.low === 'w' && words[i + 1]?.text === '/' ? 'with' : w.low;
      const t = USE_WORDS.has(verb) ? tokenAfter(page, i) : null;
      if (t && !isSettled(t)) {
        looked++;
        if (isUsed(t, verb)) {
          take(t, 'used');
          takeMore(t, 'used');
          continue;
        }
      }
      const isTill = TILL_WORDS.has(w.low) || w.low === 'copy' || (w.low === 'out' && words[i - 1]?.low === 'check');
      const near = isTill ? (beforeTill(i) ?? afterTill(i)) : APPLIED.has(w.low) ? beforeApplied(i) : null;
      if (!near || isSettled(near)) continue;
      looked++;
      take(near, 'used');
    }
  }

  /** "use SAVE20" needs a till or a deal near it, otherwise it could be a train or a phone. */
  function isUsed(t: Token, verb: string): boolean {
    if (NEVER_A_CODE.has(t.low) || WAYS_TO_PAY.has(t.low)) return false;
    const [from, to] = sentenceAround(page, t);
    const till = tillInSentence(t);
    const deal = dealsBetween(from, to);
    const near = deal || till || dealsBetween(t.at - 160, t.end + 160);
    // "Redeem with SAVE20" says as much as "use SAVE20", "boots with GORETEX" doesn't.
    const said = /^(?:now|today|online|early)$/.test(words[t.first - 2]?.low ?? '') ? 3 : 2;
    const loose = LOOSE.has(verb) && !(verb === 'with' && UNLOCKING.has(words[t.first - said]?.low ?? ''));
    switch (t.shape) {
      case 'mixed':
        if (deal && repeatsAmount(t) && endsPhrase(page, t)) return true;
        if (hints(t) > 1) return !loose || near || deals.length > 0;
        if (hints(t) > 0) return loose ? (deal || till) && endsPhrase(page, t) : near;
        if (/^(?:redeem|redeeming|claim|unlock)$/.test(verb)) return looksRandom(t) || deal || till;
        if (loose) return till || (endsPhrase(page, t) && ((deal && looksRandom(t)) || (verb === 'with' && repeatsAmount(t))));
        // "Quote JL-48213 if you write to us" is about an order.
        return deal || till || (dealsBetween(t.at - 160, t.at) && !SPOKEN.has(verb) && !isOrderLike(t));
      case 'lower':
        return near && (hints(t) > 0 || t.quoted) && (!loose || till || deal);
      case 'caps':
        if (isStore(t) && !till) return false;
        if (ORDINARY.has(t.low)) return t.standsOut && followedByTill(t);
        if (!t.standsOut && !t.quoted && !followedByTill(t)) return false;
        if (hints(t) > 0) return loose ? deal || till : near || deals.length > 0 || talksOfCodes(lineNumber(page, t));
        // "Use APPLE PAY", "show your STUDENT ID": part of something longer. "20% off with UNIDAYS": a name
        if (!endsPhrase(page, t) || words[t.first - 1]?.low === 'your' || t.code.length < 4 || SCHEMES.has(t.low)) return false;
        if (SPOKEN.has(verb)) return deal || till;
        if (verb === 'with' || verb === 'via') return savesBetween(from, t.at) && !isName(t); // but not "shop with CONFIDENCE"
        // "Just enter POSTIE.", but not "Use DAILY for best results"
        return !loose && (deal || till || (near && endsLineOrSentence(t) && !t.low.endsWith('ly')));
      case 'word':
        if (t.code.length < 4 || ORDINARY.has(t.low)) return false;
        if (t.quoted) return (deal || till) && (!loose || SPOKEN.has(verb));
        // "Use Hello-Spring at the checkout for 10% off"
        return !loose && deal && /^ ?(?:at|on|in) (?:the |our |your )?(?:online )?(?:checkout|till)\b/.test(low.slice(t.end, t.end + 30));
      case 'digits':
        return !loose && deal && (till || SPOKEN.has(verb) || verb === 'use' || verb === 'enter');
    }
  }

  /** "SAVE20 at checkout" */
  function beforeTill(till: number): Token | null {
    let i = till - 1;
    const line = words[till]?.line;
    if (words[till]?.low === 'out') i--;
    while (i > till - 6 && /^(?:the|your|our|online|in|or|store|in-store|instore|app)$/.test(words[i]?.low ?? '')) i--;
    const isAt = /^(?:at|in|into|on|to)$/;
    if (!isAt.test(words[i]?.low ?? '') && !isAt.test(words[i + 1]?.low ?? '')) return null;
    if (isAt.test(words[i]?.low ?? '')) i--;
    const t = lastTokenEndingAt(page, overQuotes(words, i));
    if (!t || words[t.first]?.line !== line || isOrdinary(t) || WAYS_TO_PAY.has(t.low)) return null;
    // "Add BATTERIES to your basket", "GLOW10 is in your bag": that is shopping.
    const verb = words[t.first - 1]?.low ?? '';
    if (hints(t) < 2 && /^(?:basket|bag|cart)$/.test(words[till]?.low ?? '') && !/^(?:use|enter|apply|code|type|paste)$/.test(verb)) return null;
    if (t.shape === 'mixed') return t;
    if (t.shape === 'lower') return hints(t) > 0 || t.quoted ? t : null;
    if (t.shape === 'caps') {
      if (t.quoted || hints(t) > 0) return t;
      // "Turn on LIGHTSOUT at checkout", but not "choose GIFT WRAP at checkout"
      const isPart = /^[A-Z]{2,}$/.test(words[t.first - 1]?.text ?? '');
      return t.standsOut && t.code.length > 3 && !isPart && words[till]?.low !== 'basket' && words[till]?.low !== 'bag' && words[till]?.low !== 'cart' ? t : null;
    }
    return null;
  }

  /** "At checkout: SAVE20", and "Use at checkout" with SAVE20 on the line above or below */
  function afterTill(till: number): Token | null {
    const next = words[till + 1];
    const n = words[till]?.line ?? 0;
    // "Till: 20" is on every receipt, "At the till: SAVE20" isn't.
    const isAt = words[till]?.low === 'checkout' || words[till]?.low === 'out' || /^(?:at|the)$/.test(words[till - 1]?.low ?? '');
    if (isAt && next && next.line === n && !next.isWord && /[:=>→–—-]/.test(next.text)) {
      const t = tokenAfter(page, till);
      if (t && !isOrdinary(t) && (t.shape === 'mixed' || (hints(t) > 0 && t.shape !== 'word') || (t.shape === 'caps' && t.standsOut && endsLine(page, t)))) return t;
    }
    const line = lines[n];
    if (!line || inSubject(n) || line.past - line.first > 8) return null;
    for (const near of [n - 1, n + 1]) {
      const other = inSubject(near) ? undefined : lines[near];
      const t = other ? firstToken(page, other.first, other.past) : null;
      if (t?.solo && !isStore(t) && !NEVER_A_CODE.has(t.low) && (t.shape === 'mixed' || (t.shape !== 'word' && t.shape !== 'digits' && hints(t) > 0))) return t;
    }
    return null;
  }

  /** "SAVE20 is applied automatically", "SAVE20 already added for you" */
  function beforeApplied(applied: number): Token | null {
    let i = applied - 1;
    const line = words[applied]?.line;
    while (i > applied - 8 && words[i]?.line === line && (IS_BEING.has(words[i]?.low ?? '') || (!words[i]?.isWord && QUOTES.includes(words[i]?.text ?? '')))) i--;
    const t = lastTokenEndingAt(page, i);
    if (!t || words[t.first]?.line !== line || isOrdinary(t) || WAYS_TO_PAY.has(t.low)) return null;
    // "GLOW10 added to your bag", but "SAVE20 already added for you"
    if (hints(t) < 2 && !/applie|auto/.test(words[applied]?.low ?? '') && !/^ (?:to|in|into) (?:your |the )?(?:bag|basket|cart|trolley|wishlist)?/.test(low.slice(words[applied]?.end, (words[applied]?.end ?? 0) + 20))) return null;
    if (t.shape === 'mixed') return hints(t) > 0 || deals.length > 0 ? t : null;
    return (t.shape === 'lower' || (t.shape === 'caps' && (t.standsOut || t.quoted))) && hints(t) > 0 ? t : null;
  }

  /** "SAVE20 for 20% off", "SAVE20 = 20% off", "20% off (SAVE20)" */
  function nextToDeals(): void {
    for (const deal of deals.slice(0, 200)) {
      // Back from the deal, over "for", "to get" and the like
      let i = wordAt(words, deal.at) - 1;
      const line = words[i + 1]?.line ?? 0;
      let link = '';
      while (i > 0 && words[i]?.line === line && LINKING.has(words[i]?.low ?? '') && link.length < 40) link = `${words[i--]?.low} ${link}`;
      const t = link ? lastTokenEndingAt(page, i) : null;
      if (t && words[t.first]?.line === line && !isOrdinary(t) && !isCount(t.low) && (hints(t) > 1 || !isLabelled(t))) {
        const isSpoken = /[a-z]/.test(link);
        const starts = startsLine(page, t) || !words[t.first - 1]?.isWord || /^(?:or|and|with|use|code|try|is)$/.test(words[t.first - 1]?.low ?? '');
        const isHeading = startsLine(page, t) && inSubject(line);
        // "OFFICE365 for £59" and "GLOW10 - 20% off" are things to buy.
        const isPrice = deal.kind === 'price' || deal.kind === 'sale';
        const isTold = isSpoken && !isPrice;
        // Nothing but a code "gets you 20% off".
        const isGiving = isTold && starts && GIVING.test(link);
        if (t.shape === 'mixed' && (hints(t) > 1 || isGiving || (isTold && (hints(t) > 0 || (starts && (talksOfCodes() || looksRandom(t))))) || (isHeading && !isPrice && looksRandom(t)))) {
          take(t, 'looks');
          if (isTold) takeMore(t, 'looks');
        }
        else if (t.shape === 'caps' && (t.standsOut || t.quoted) && !isPrice && ((t.promoLike && (isSpoken || (starts && !isEventName(t.low)))) || (isGiving && t.code.length > 3 && !isStore(t) && !isName(t)))) take(t, 'looks');
        else if (t.shape === 'lower' && starts && (hints(t) > 1 || (hints(t) > 0 && (isTold || isHeading)))) take(t, 'looks');
      }
      // On from the deal, over ":" and "(" and the like
      let j = wordAt(words, deal.end - 1) + 1;
      let marks = '';
      while (words[j] && !words[j]?.isWord && words[j]?.line === line && marks.length < 4) marks += words[j++]?.text;
      const u = marks && !/[.!?,]$/.test(marks) ? readToken(page, j) : null;
      if (u && words[u.first]?.line === line && !isOrdinary(u) && !isStore(u) && !isCount(u.low) && endsPhrase(page, u)) {
        const isPointing = deal.kind !== 'price' && (/[(:=[]/.test(marks) || (endsLine(page, u) && (u.shape === 'caps' || looksRandom(u))));
        if (u.shape === 'mixed' && (hints(u) > 1 || (isPointing && (hints(u) > 0 || looksRandom(u))))) take(u, 'looks');
        else if (u.shape === 'caps' && (u.standsOut || u.quoted) && isPointing && u.promoLike && !isEventName(u.low)) take(u, 'looks');
        else if (u.shape === 'lower' && (hints(u) > 1 || (isPointing && hints(u) > 0))) take(u, 'looks');
      }
    }
  }

  /** "Take 20% off any order this month: ANOTHERGO", but not "20% off: SOFAS" */
  function isLoneAfterColon(t: Token): boolean {
    const line = lineOf(page, t);
    if (!line || words[t.first - 1]?.text !== ':' || !endsLine(page, t) || t.code.length < 4) return false;
    return t.first - line.first > 6 && savesBetween(line.at, t.at) && !isName(t);
  }

  // 4. Only its looks

  /** Alone in a box with a dashed line around it, under "20% off your next order" */
  function inBoxes(): void {
    for (const at of [...page.boxes].slice(0, 50)) {
      const t = readToken(page, wordAt(words, at));
      if (!t || !isInBox(t) || found.has(t.low) || isOrdinary(t) || isStore(t) || t.code.length < 4 || !(isNearDeal(t) || t.saysSaving || (t.promoLike && matchesDeal(t)))) continue;
      if (t.shape !== 'digits' || t.code.length > 5) take(t, 'looks');
    }
  }

  function isInBox(t: Token): boolean {
    return t.solo && page.boxes.has(t.at);
  }

  /** "SAVE20 is live", "Students: STUDENT15", or on a line of its own. */
  function withoutACue(): void {
    const isLikely = deals.length > 0 || talksOfCodes();
    let looked = 0;
    for (let i = 0; i < words.length && looked < 1_500; i++) {
      const w = words[i];
      if (w && /^\d{4,}$/.test(w.text) && w.at === lines[w.line]?.at) {
        const number = readToken(page, i);
        if (number && isVoucherNumber(number)) take(number, 'looks');
        continue;
      }
      if (!w?.isWord || !/^(?=.*\d)(?=.*\p{L})[\p{L}\d_-]{4,}$|^[A-Z]{5,}$/u.test(w.text)) continue;
      looked++;
      const t = readToken(page, i);
      if (!t || !(isLikely || t.saysSaving) || found.has(t.low) || isOrdinary(t) || isStore(t) || isSeason(t, true) || isLabelled(t) || !standsForItself(t)) continue;
      take(t, 'looks');
      if (t.solo && t.saysSaving) alsoInList(t, 'looks');
    }
  }

  /** The line above says what you save. */
  function isUnderDeal(n: number): boolean {
    const above = lines[n - 1];
    return !!above && !inSubject(n - 1) && savesBetween(above.at, above.end);
  }

  /** "£5 off £25", then a long number on a line of its own, then "Scan at the till" */
  function isVoucherNumber(t: Token): boolean {
    const n = lineNumber(page, t);
    const above = lines[n - 1];
    const under = lines[n + 1];
    if (!t.solo || !above || !under || t.code.replace(/\D/g, '').length < 8 || !savesBetween(above.at, above.end)) return false;
    return AT_THE_TILL.test(low.slice(under.at, under.end)) || /\b(?:scan|barcode)\b/.test(low.slice(under.at, under.end));
  }

  function standsForItself(t: Token): boolean {
    const n = lineNumber(page, t);
    const near = isNearDeal(t);
    const does = doesSomething(page, t);
    // Pointed at: "Online: SAVE20", or at the start of a line with nothing else after it.
    const isPointed = isPointedAt(page, t) && endsPhrase(page, t) && page.words[t.past]?.text !== ',';
    const isAlone = t.solo || (isPointed && (t.saysSaving || !page.words[t.past]?.isWord || endsLine(page, t)));
    switch (t.shape) {
      case 'mixed':
        if (hints(t) > 2) return does || isPointed || t.solo || endsPhrase(page, t);
        if (hints(t) > 1) return does || (isAlone && (near || t.saysSaving));
        return (hints(t) > 0 || looksRandom(t)) && t.solo && near && (talksOfCodes(n) || isUnderDeal(n));
      case 'lower':
        return hints(t) > 1 ? does || (isAlone && near) : hints(t) > 0 && t.solo && near && talksOfCodes(n);
      case 'caps':
        if (t.standsOut && isLoneAfterColon(t)) return true;
        if (!t.promoLike || isInMenu(page, t) || isEventName(t.low)) return false;
        return (t.solo && near && (talksOfCodes(n) || isUnderDeal(n))) || (t.standsOut && isPointedAt(page, t) && does && talksOfCodes());
      default:
        return false;
    }
  }

  /** "SKU LAMP20", "Your plan HOME20", "Username" with SUNNY20 on the next line */
  function isLabelled(t: Token): boolean {
    let i = t.first - 1;
    for (let n = 0; n < 5 && i > 0; n++, i--) {
      const w = words[i];
      if (!w || (/[.!?]/.test(w.text) && !/^(?:no|ref|tel)$/.test(words[i - 1]?.low ?? ''))) return false;
      if (w.isWord && !/^(?:is|are|was|number|no|id|name|called)$/.test(w.low)) break;
    }
    const label = words[i];
    const line = lineNumber(page, t);
    if (!label || !LABELS.has(label.low)) return false;
    if (label.line === line) return true;
    const above = lines[label.line];
    return t.solo && label.line === line - 1 && !!above && above.past - above.first <= 4;
  }
}

function proofOf(cue: Cue): Proof {
  return cue.promo ? 'promo' : cue.soft || !cue.known ? 'soft' : 'code';
}

/**
 * XK4-99PT, 7QX-M2P-K9D: letters and digits by turns, as a computer makes them. AIRMAX90 and
 * JL-48213 have the letters first and the digits last, like the names of things and orders.
 */
function looksRandom(t: Token): boolean {
  if (t.shape !== 'mixed' || t.code.length < 6) return false;
  return (t.code.match(/\p{L}+|\d+/gu) ?? []).length > 2 && !/^(?:rtx|gtx|spf|wd|xr|kd|mk|gb|vat|sku|iso|en|bs|ref|no|ip|cr|rx|hd|uhd|lte)[-\d]/.test(t.low);
}

/** HelloSpring, Hello-Spring */
function hasInnerCapital(t: Token): boolean {
  return /\p{Ll}-?\p{Lu}/u.test(t.code);
}

/** JL-48213, but not JUNO2026 */
function isOrderLike(t: Token): boolean {
  return /^[a-z]{1,5}[-_]?\d{4,}$/.test(t.low) && !/^[a-z]{3,}[-_]?202\d$/.test(t.low);
}

/** Said about many things besides codes: "add S26 to your basket", "try PS5 games". */
const LOOSE = new Set(['with', 'via', 'add', 'adding', 'show', 'showing', 'try', 'say', 'pop', 'put', 'key', 'punch', 'plug', 'drop']);
const UNLOCKING = new Set(['redeem', 'claim', 'unlock', 'activate', 'checkout', 'out', 'shop', 'order', 'online', 'save', 'book', 'buy', 'pay', 'rejoin', 'subscribe', 'upgrade', 'saving', 'it', 'yours']);
const SPOKEN = new Set(['say', 'saying', 'show', 'showing', 'quote', 'quoting', 'mention', 'mentioning']);
const APPLIED = new Set(['applied', 'applies', 'auto-applied', 'auto-applies', 'pre-applied', 'automatically', 'added', 'activated', 'included']);
const IS_BEING = new Set(['is', 'are', 'was', 'will', 'be', 'been', 'has', 'gets', 'being', 'already', 'automatically', 'auto', 'now', "'ll", 'code', '(', ')']);

/** Between a code and what it gives: "SAVE20 gets you 20% off". */
const GIVING = /\b(?:gets?|gives?|takes?|saves?|unlocks?|knocks|cuts|bags|scores|brings|earns|means)\b/;
const LINKING = new Set([
  'for', 'to', 'get', 'gets', 'knocks', 'cuts', 'bags', 'scores', 'grabs', 'also', 'still', 'brings', 'earns', 'worth', 'us', 'off', 'another', 'extra', 'up',
  'you', 'gives', 'give', 'save', 'saves', 'takes', 'take', 'unlocks', 'unlock', '=', ':', '-', '–', '—', '→', '>', '|', 'an', 'a', 'your', 'receive', 'enjoy',
  'claim', 'means', 'will', 'and', '(', ',', 'it', 'that', 'which', 'halves', 'doubles',
]);

const AT_THE_TILL =
  /\b(?:at|in|into|on|to) (?:the |your |our )?(?:online )?(?:checkout|check[- ]out|till|tills|basket|cart|counter|(?:payment|billing|order) page)\b|\bcheckout\b|\b(?:promo|code|discount|voucher|coupon|offer|gift)(?: code)? (?:box|field)\b/;
/** Where you say a code instead of typing it. */
const IN_PERSON =
  /\bwhen (?:you|you're|you are|calling|booking|ordering|paying|visiting) ?(?:call|calling|book|booking|order|ordering|visit|pay|phone|ring|email|arrive|reserve|check in|get here|come in|quote)?\b|\bat the (?:bar|counter|desk|reception|door|box office|restaurant|front desk|kiosk)\b|\bover the phone\b|\bon arrival\b|\bto (?:your|our|the|a member of) (?:server|waiter|barista|team|staff|cashier|driver|stylist)\b/;

const EARLY = /\b(?:early access|sale|pre-?sale|before (?:anyone|everyone) else|new drop|private view)\b/;

/** Never for paying less, even with "and get 10% off" in the same breath. */
const SIGNING_IN =
  /\b(?:verif(?:y|ies|ication|ying)|authenticat\w+|sign(?:ing)?[- ]in|log(?:ging)?[- ]?in|reset(?:ting)?|password|passcode|two-factor|2-step|confirm (?:your|it's|that) (?:\w+ )?(?:you|email|account|identity|address|number|login|sign-in|device)|unlock your account|trusted device|don't share (?:this|it|your) (?:code )?with anyone|never share|expires in \d+ min\w*|valid for \d+ min\w*|within \d+ min\w*)\b/;

/** "Text SUMMER20 to 60777": a word to enter a draw or stop texts with. */
const TEXT_IN = /\btext(?: the word| the code)? ["'“‘]?[\w-]+["'”’]? to \d{4,6}\b/;

/** What other codes are for. */
const FOR_SOMETHING_ELSE =
  /\b(?:check(?:ing)?[- ]in|collect your|pick(?:ing)? up|collection point|to join|join (?:with|using|by|the (?:meeting|call|webinar|class|waiting|session|group))|dial|meeting|the door|the gate|front door|key ?safe|locker|wi-?fi|track(?:ing)? (?:your|it|the|with|using)|parcel|if you (?:contact|need|write|reply|have any)|in any (?:reply|correspondence|email)|tax code|to print your|the driver|car hire|pick-?up|to open|(?:payment|bank|transfer|your|as (?:the|your|a)) reference|bank transfer|the (?:transfer|fees|rent)|to play)\b/;

/** Before a code, enough to say it is for paying less, in any email. "Free" and "save" say too little. */
const REDEEM = /\bredeem(?:ing)?(?: (?:your|the|our|with|using|code|voucher|coupon|gift))*[ :"'“‘]*$/;
const PROMISING = /\b(?:discounts?|offers?|vouchers?|coupons?|promo|promotions?|gift card|reward|treat|deal|(?:next|first) (?:order|purchase|visit|shop|booking|stay|box))\b/;

const PAYING_LESS =
  /%|\b(?:checkout|check-out|till|basket|cart|discounts?|offers?|vouchers?|coupons?|promo|promotions?|sav(?:e|es|ing|ings)|free|treat|gift|gifts|rewards?|redeem|spend|half price|off|deals?|sale|perks?|next (?:order|purchase|visit|shop|booking|stay|box)|first (?:order|purchase|visit|shop|booking|stay|box))\b/;
