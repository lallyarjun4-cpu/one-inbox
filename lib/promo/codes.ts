// Finds the promo codes in an email.
//
// Three ways in: the word "code" (or voucher, coupon, promo) and what is around it; words like
// "use ... at checkout" and "... for 20% off"; and links that carry the code for you.
// Security codes, order numbers and codes that are meant for friends are left out.

import type { Deal } from './deals.ts';
import type { Page, Word } from './page.ts';
import { isInPhrase, QUOTES, readToken, shapeOf } from './token.ts';
import type { Token } from './token.ts';
import {
  CODE_WORDS, NEVER_A_CODE, ORDINARY, OTHER_KINDS, OTHER_KINDS_IN_TWO, PROMO_KINDS, SLIP_WORDS, TILL_WORDS, USE_WORDS, WAYS_TO_PAY,
} from './words.ts';

export interface FoundCode {
  code: string; // exactly as printed
  at: number;
  end: number;
  sure: boolean; // what is said around it makes it a promo code in any email, not only in marketing
  href: string | null; // the link it was read from
}

const MAX_CUES = 300;
const MAX_CODES = 40;

/** The word "code" and what kind of code it is. */
interface Cue {
  first: number;
  last: number;
  promo: boolean; // "discount code": for paying less, no doubt about it
  known: boolean; // false for "Pancake Day code": could be anything
  told: boolean; // "use code": the next word is the code
  pointsOut: boolean; // "this code", "code below", "here's your code": it must be close
  atEnd: boolean; // nothing after it on its line
}

export function findCodes(page: Page, deals: Deal[], store: string): FoundCode[] {
  const { words, lines, low } = page;
  const found = new Map<string, FoundCode>();
  const storeWord = store.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  const inSubject = (line: number) => (lines[line]?.at ?? 0) < page.bodyAt;
  const dealsBetween = (from: number, to: number) => deals.some((d) => d.at < to && d.end > from);
  const isStore = (t: Token) => storeWord.length > 2 && (storeWord.startsWith(t.low.replace(/[-_]/g, '')) || t.low.replace(/[-_]/g, '') === storeWord);
  const matchesDeal = (t: Token) => {
    const numbers = t.code.match(/\d+/g) ?? [];
    return numbers.some((n) => deals.some((d) => d.numbers.includes(n)));
  };
  const hints = (t: Token) => (t.promoLike ? 1 : 0) + (t.shape !== 'digits' && matchesDeal(t) ? 1 : 0);

  const take = (t: Token, surely: boolean): boolean => {
    const [from, to] = sentenceAround(page, t.first, t.past);
    const sentence = low.slice(from, to);
    const hasDeal = dealsBetween(from, to);
    if (FOR_SOMETHING_ELSE.test(sentence) && !(hasDeal && t.shape !== 'digits') && !(hints(t) > 0 && !/verif|sign|log/.test(sentence))) return false;
    if (isSeason(t, words)) return false;
    if (isForFriends(page, t, from, to)) return false;
    const sure = surely || hasDeal || isAboutPaying(page, deals, t);
    const key = t.low;
    const earlier = found.get(key);
    if (earlier) {
      earlier.sure ||= sure;
      // The body is a better guide to how it is written than a subject in capitals.
      if (earlier.at < page.bodyAt && t.at >= page.bodyAt) Object.assign(earlier, { code: t.code, at: t.at, end: t.end });
    } else if (found.size < MAX_CODES) {
      found.set(key, { code: t.code, at: t.at, end: t.end, sure, href: null });
    }
    return true;
  };

  /** Found before, with nothing more to learn about it. */
  const isSettled = (t: Token) => {
    const known = found.get(t.low);
    return !!known?.sure && known.at >= page.bodyAt;
  };

  /** "SAVE10, SAVE20 or SAVE30": carries on after the first one. */
  const takeMore = (t: Token, sure: boolean) => {
    let last = t;
    for (let n = 0; n < 12; n++) {
      let i = last.past;
      let joined = false;
      while (i < last.past + 4 && words[i] && (!words[i]?.isWord || /^(?:or|and|then|plus)$/.test(words[i]?.low ?? ''))) {
        if (/^(?:or|and|,|\/|&|\+)$/.test(words[i]?.low ?? '')) joined = true;
        i++;
      }
      const next = joined ? readToken(page, i) : null;
      if (!next || next.shape !== last.shape || next.shape === 'word' || NEVER_A_CODE.has(next.low) || ORDINARY.has(next.low)) return;
      if (next.shape === 'caps' && !next.standsOut) return;
      take(next, sure);
      last = next;
    }
  };

  // 1. The word "code", when the code comes right after it or later in the same sentence.
  const waiting: Cue[] = [];
  let cues = 0;
  for (let i = 0; i < words.length && cues < MAX_CUES; i++) {
    const cue = readCue(page, i);
    if (!cue) continue;
    cues++;
    const t = afterCue(cue);
    if (t && isSettled(t)) continue;
    if (t) {
      take(t, cue.promo);
      takeMore(t, cue.promo);
    } else {
      waiting.push(cue);
    }
  }

  // 2. "use SAVE20 at checkout", "20% off with SAVE20", "SAVE20 for 20% off"
  usedAtTheTill();
  nextToDeals();

  // 3. The word "code" with nothing useful in its own sentence: the code is on a line of its own.
  for (const cue of waiting) {
    const t = before(cue) ?? onLinesAfter(cue) ?? onLinesBefore(cue);
    if (t) {
      take(t, cue.promo);
      if (t.solo) alsoInList(t, cue.promo);
    }
  }
  onTheirOwn();

  // 4. Links that carry it.
  for (const code of codesInLinks(page, found, dealsBetween)) {
    if (found.size < MAX_CODES) found.set(code.code.toLowerCase(), code);
  }

  return [...found.values()].sort((a, b) => a.at - b.at);

  function afterCue(cue: Cue): Token | null {
    let i = cue.last + 1;
    let pointed = false;
    let isColon = false;
    for (; i < words.length && i < cue.last + 9; i++) {
      const w = words[i];
      if (!w) return null;
      if (w.isWord) {
        if (!POINTING.has(w.low)) break;
        pointed = true;
      } else if (w.text === '.' || w.text === '!' || w.text === '?') {
        if (words[i + 1]?.gap !== '') return laterInSentence(cue, i);
      } else if (!QUOTES.includes(w.text)) {
        pointed = true;
        if (w.text === ':' || w.text === '=') isColon = true;
      }
    }
    const t = readToken(page, i);
    const cueLine = words[cue.last]?.line ?? 0;
    const line = words[i]?.line ?? 0;
    if (line !== cueLine && (line > cueLine + 1 || inSubject(cueLine))) return null;
    if (t && line !== cueLine) {
      // On the next line, with nothing in between: "Use code" and then "SAVE20 at checkout"
      return fitsAlone(t, cue) || (startsLine(t) && followedByUse(t) && fits(t, cue, false, false)) ? withNumber(t) : null;
    }
    if (t && fits(t, cue, pointed, isColon)) return withNumber(t);
    return laterInSentence(cue, i);
  }

  /** Whether the word right after "code" is the code. */
  function fits(t: Token, cue: Cue, pointed: boolean, isColon: boolean): boolean {
    switch (t.shape) {
      case 'mixed':
        return true;
      case 'lower':
        return !NEVER_A_CODE.has(t.low);
      case 'digits':
        return cue.promo || dealFollows(t) || tillInSentence(t);
      case 'caps':
        if (NEVER_A_CODE.has(t.low)) return t.quoted && t.standsOut;
        if (ORDINARY.has(t.low)) return t.quoted || t.standsOut || (isColon && endsLine(t)) || followedByTill(t);
        return t.quoted || !isInPhrase(page, t);
      case 'word':
        if (t.quoted) return !NEVER_A_CODE.has(t.low) && t.code.length >= 4;
        if (NEVER_A_CODE.has(t.low) || ORDINARY.has(t.low) || t.code.length < 4) return false;
        if (isColon) return endsLine(t) || followedByUse(t);
        return cue.told && !pointed && followedByUse(t);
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
      const pointed = !!pointer && (POINTING.has(pointer.low) || (!pointer.isWord && !',.)%£$€&/'.includes(pointer.text)));
      if (t.shape === 'mixed' && (pointed || hints(t) > 0)) return t;
      if (!pointed) continue;
      if (t.shape === 'lower' && (hints(t) > 0 || t.quoted)) return t;
      if (t.shape === 'digits' && cue.promo) return t;
      if (t.shape === 'caps' && !NEVER_A_CODE.has(t.low) && !ORDINARY.has(t.low) && (t.quoted || t.standsOut || (endsLine(t) && pointer?.text === ':'))) return t;
      if (t.shape === 'word' && t.quoted && !NEVER_A_CODE.has(t.low) && !t.code.includes(' ') && t.code.length >= 5) return t;
    }
    return null;
  }

  /** "SAVE20 is your code", "with the FREESHIP code" */
  function before(cue: Cue): Token | null {
    const line = words[cue.first]?.line;
    let i = cue.first - 1;
    while (i > 0 && words[i] && !words[i]?.isWord && QUOTES.includes(words[i]?.text ?? '')) i--;
    const near = lastTokenEndingAt(i);
    if (near && words[near.first]?.line === line && !isStore(near) && !NEVER_A_CODE.has(near.low)) {
      if (near.shape === 'mixed' || (near.shape === 'lower' && hints(near) > 0)) return near;
      if (near.shape === 'caps' && near.standsOut && near.code.length >= 4 && !ORDINARY.has(near.low)) return near;
    }
    // "X is your ... code", "X: your code for 20% off"
    for (let j = i; j > cue.first - 9 && j > 0; j--) {
      const w = words[j];
      if (!w || w.line !== line || w.text === '.') return null;
      if (w.low !== 'is' && w.text !== '-' && w.text !== '–' && w.text !== '—' && w.text !== ':' && w.text !== '=') continue;
      let k = j - 1;
      while (k > 0 && !words[k]?.isWord && QUOTES.includes(words[k]?.text ?? '')) k--;
      const t = lastTokenEndingAt(k);
      if (!t || words[t.first]?.line !== line) continue;
      if (t.shape === 'mixed' || (t.shape === 'lower' && hints(t) > 0) || (t.shape === 'digits' && cue.promo)) return t;
      if (t.shape === 'caps' && (t.standsOut || t.quoted || hints(t) > 0) && !NEVER_A_CODE.has(t.low) && !ORDINARY.has(t.low) && !isStore(t)) return t;
      return null;
    }
    return null;
  }

  function onLinesAfter(cue: Cue): Token | null {
    const cueLine = words[cue.last]?.line ?? 0;
    if (inSubject(cueLine)) return null; // the next line is the top of the email
    for (let n = cueLine + 1; n <= cueLine + 4 && n < lines.length; n++) {
      const line = lines[n];
      if (!line) return null;
      const t = firstToken(line.first, line.past);
      if (t && (cue.atEnd || cue.pointsOut || t.shape === 'mixed') && (n <= cueLine + 2 || t.shape === 'mixed' || hints(t) > 0) && fitsAlone(t, cue)) return t;
      if (t?.shape === 'mixed' && startsLine(t) && hints(t) > 0) return t;
      // Another "code" further down speaks for what comes after it.
      if (hasCue(line.first, line.past)) return null;
    }
    return null;
  }

  function onLinesBefore(cue: Cue): Token | null {
    const cueLine = words[cue.first]?.line ?? 0;
    for (let n = cueLine - 1; n >= cueLine - 2 && n >= 0 && !inSubject(n); n--) {
      const line = lines[n];
      if (!line) return null;
      const t = firstToken(line.first, line.past);
      if (!t?.solo || isStore(t) || NEVER_A_CODE.has(t.low)) continue;
      if (t.shape === 'mixed' || (t.shape === 'lower' && hints(t) > 0)) return t;
      if (t.shape === 'caps' && !ORDINARY.has(t.low) && (hints(t) > 0 || (cue.pointsOut && n === cueLine - 1))) return t;
      if (t.shape === 'digits' && cue.promo) return t;
    }
    return null;
  }

  /** Whether a code on a line of its own, near the word "code", is the one meant. */
  function fitsAlone(t: Token, cue: Cue): boolean {
    if (!t.solo) return false;
    if (t.shape === 'mixed' || t.shape === 'lower') return true;
    if (t.shape === 'digits') return cue.promo || (!!deals.length && !cue.known);
    if (NEVER_A_CODE.has(t.low) || isStore(t)) return false;
    if (t.shape === 'word') return t.quoted;
    if (ORDINARY.has(t.low)) return t.quoted || (cue.atEnd && (cue.told || cue.promo) && t.code.length > 3);
    return hints(t) > 0 || !isInMenu(t);
  }

  /** One of several single words in capitals, such as WOMEN, FOOTWEAR and OUTLET in a menu. */
  function isInMenu(t: Token): boolean {
    const at = words[t.first]?.line ?? 0;
    return [at - 1, at + 1].some((n) => {
      const line = lines[n];
      const other = line ? firstToken(line.first, line.past) : null;
      return !!other?.solo && other.shape === 'caps';
    });
  }

  /** More codes on the lines around the first: a list or a table of them. */
  function alsoInList(t: Token, sure: boolean): void {
    const at = words[t.first]?.line ?? 0;
    let quiet = 0;
    for (let n = at + 1; n < at + 24 && n < lines.length && quiet < 4; n++) {
      const line = lines[n];
      const next = line ? firstToken(line.first, line.past) : null;
      quiet++;
      if (next && next.shape === t.shape && next.shape !== 'digits' && next.solo && hints(next) > 1) {
        take(next, sure);
        quiet = 0;
      }
    }
  }

  function usedAtTheTill(): void {
    let looked = 0;
    for (let i = 0; i < words.length && looked < 600 && found.size < MAX_CODES; i++) {
      const w = words[i];
      if (!w?.isWord) continue;
      if (USE_WORDS.has(w.low)) {
        const t = tokenAfter(i);
        if (!t || isSettled(t)) continue;
        looked++;
        if (isUsed(t, w.low)) {
          take(t, false);
          takeMore(t, false);
        }
      } else if (TILL_WORDS.has(w.low) || (w.low === 'out' && words[i - 1]?.low === 'check')) {
        const t = beforeTill(i) ?? afterTill(i);
        if (!t || isSettled(t)) continue;
        looked++;
        take(t, false);
      }
    }
  }

  /** "use SAVE20" needs a till or a deal in the same breath, otherwise it could be a train or a phone. */
  function isUsed(t: Token, verb: string): boolean {
    if (NEVER_A_CODE.has(t.low) || WAYS_TO_PAY.has(t.low)) return false;
    const [from, to] = sentenceAround(page, t.first, t.past);
    const till = tillInSentence(t);
    const deal = dealsBetween(from, to);
    const loose = LOOSE.has(verb);
    const near = deal || till || dealsBetween(t.at - 160, t.end + 160);
    switch (t.shape) {
      case 'mixed':
        return hints(t) > 0 ? near : loose ? till : deal || till || (near && QUOTING.has(verb));
      case 'lower':
        return near && (hints(t) > 0 || t.quoted) && (!loose || till || deal);
      case 'caps':
        if (isStore(t) && !till) return false;
        if (ORDINARY.has(t.low)) return t.standsOut && followedByTill(t);
        return (t.standsOut || t.quoted || followedByTill(t)) && (loose ? (deal || till) && hints(t) > 0 : deal || till) && (t.code.length > 3 || till);
      case 'word':
        return t.quoted && t.code.length >= 4 && !ORDINARY.has(t.low) && (deal || till) && !loose;
      case 'digits':
        return !loose && deal && (till || QUOTING.has(verb));
    }
  }

  /** "SAVE20 at checkout" */
  function beforeTill(till: number): Token | null {
    let i = till - 1;
    const line = words[till]?.line;
    if (words[till]?.low === 'out') i--;
    while (i > till - 6 && words[i]?.isWord && /^(?:the|your|our|online|in|or|store|in-store|instore|app|our)$/.test(words[i]?.low ?? '')) i--;
    if (!/^(?:at|in|into|on|to)$/.test(words[i]?.low ?? '') && !/^(?:at|in|into|on|to)$/.test(words[i + 1]?.low ?? '')) return null;
    if (/^(?:at|in|into|on|to)$/.test(words[i]?.low ?? '')) i--;
    while (words[i] && !words[i]?.isWord && QUOTES.includes(words[i]?.text ?? '')) i--;
    const t = lastTokenEndingAt(i);
    if (!t || words[t.first]?.line !== line || NEVER_A_CODE.has(t.low) || ORDINARY.has(t.low) || WAYS_TO_PAY.has(t.low)) return null;
    if (t.shape === 'mixed') return t;
    if (t.shape === 'lower') return hints(t) > 0 || t.quoted ? t : null;
    if (t.shape === 'caps') return t.quoted || hints(t) > 0 || (t.standsOut && t.code.length > 3 && USE_WORDS.has(words[t.first - 1]?.low ?? '')) ? t : null;
    return null;
  }

  /** "At checkout: SAVE20", and "Use at checkout" with SAVE20 on the line above or below */
  function afterTill(till: number): Token | null {
    const next = words[till + 1];
    const n = words[till]?.line ?? 0;
    if (next && next.line === n && !next.isWord && /[:=>→–—-]/.test(next.text)) {
      const t = tokenAfter(till);
      if (t && (t.shape === 'mixed' || (hints(t) > 0 && t.shape !== 'word' && !NEVER_A_CODE.has(t.low)))) return t;
    }
    const line = lines[n];
    if (!line || inSubject(n) || line.past - line.first > 8) return null;
    for (const near of [n - 1, n + 1]) {
      const other = lines[near];
      const t = other && !inSubject(near) ? firstToken(other.first, other.past) : null;
      if (t?.solo && !isStore(t) && !NEVER_A_CODE.has(t.low) && (t.shape === 'mixed' || (t.shape !== 'word' && t.shape !== 'digits' && hints(t) > 0))) return t;
    }
    return null;
  }

  /** "SAVE20 for 20% off", "SAVE20 = 20% off", "20% off (SAVE20)" */
  function nextToDeals(): void {
    let n = 0;
    for (const deal of deals) {
      if (++n > 200) return;
      // Back from the deal, over "for", "to get" and the like
      let i = wordAt(words, deal.at) - 1;
      const line = words[i + 1]?.line;
      let link = '';
      while (i > 0 && words[i]?.line === line && LINKING.has(words[i]?.low ?? '') && link.length < 40) link = `${words[i--]?.low} ${link}`;
      const t = link ? lastTokenEndingAt(i) : null;
      if (t && words[t.first]?.line === line && !NEVER_A_CODE.has(t.low) && !ORDINARY.has(t.low)) {
        const spoken = /[a-z]/.test(link);
        const starts = t.first === lines[line ?? 0]?.first || !words[t.first - 1]?.isWord || /^(?:or|and|with|use|code|try)$/.test(words[t.first - 1]?.low ?? '');
        if (t.shape === 'mixed' && (hints(t) > 0 || (spoken && starts && hasAnyCue()))) take(t, false);
        else if (t.shape === 'caps' && spoken && hints(t) > 0 && (t.standsOut || t.quoted)) take(t, false);
        else if (t.shape === 'lower' && spoken && hints(t) > 1) take(t, false);
      }
      // On from the deal, over ":" and "(" and the like
      let j = wordAt(words, deal.end - 1) + 1;
      let marks = '';
      while (words[j] && !words[j]?.isWord && words[j]?.line === line && marks.length < 4) marks += words[j++]?.text;
      const u = marks && !/[.!?,]$/.test(marks) ? readToken(page, j) : null;
      if (u && words[u.first]?.line === line && !NEVER_A_CODE.has(u.low) && hints(u) > 0) {
        if (u.shape === 'mixed' || (u.shape === 'caps' && !ORDINARY.has(u.low) && /[([:]$/.test(marks) && (u.standsOut || u.quoted) && hasAnyCue())) take(u, false);
      }
    }
  }

  /** SAVE20 on a line of its own next to a deal, or in the subject: only in marketing. */
  function onTheirOwn(): void {
    let looked = 0;
    for (let i = 0; i < words.length && looked < 3_000; i++) {
      const w = words[i];
      if (!w?.isWord || !/^(?=.*[A-Z])[A-Z0-9_-]{4,}$/.test(w.text)) continue;
      looked++;
      const n = w.line;
      if (!inSubject(n) && words[i + 1]?.line === n && !/^(?:expires?|ends?|is|runs|copy|copied|valid|until)$/.test(words[i + 1]?.low ?? '')) continue;
      const t = readToken(page, i);
      if (!t || found.has(t.low) || NEVER_A_CODE.has(t.low) || t.shape === 'word' || hints(t) === 0) continue;
      const next = words[t.past];
      const lasts = next?.line === n && /^(?:expires?|ends?|runs|copy|valid|until)$/.test(next.low);
      const nearDeal = [n - 1, n, n + 1].some((k) => lines[k] && !inSubject(k) && dealsBetween(lines[k]?.at ?? 0, lines[k]?.end ?? 0));
      if (t.shape === 'mixed' && (inSubject(n) || lasts || (t.solo && nearDeal))) take(t, false);
      else if (t.shape === 'caps' && !ORDINARY.has(t.low) && !isStore(t) && ((t.solo && nearDeal && cueNear(n)) || (lasts && t.standsOut && hasAnyCue()))) take(t, false);
    }
  }

  // Small questions about a word's surroundings

  function tokenAfter(i: number): Token | null {
    let j = i + 1;
    // "key in SAVE20", "enter the SAVE20"
    while (j < i + 5 && words[j] && words[j]?.line === words[i]?.line && (!words[j]?.isWord || /^(?:the|our|your|in)$/.test(words[j]?.low ?? ''))) j++;
    return words[j]?.line === words[i]?.line ? readToken(page, j) : null;
  }

  function lastTokenEndingAt(i: number): Token | null {
    let best = readToken(page, i);
    // Step back over the groups of a long voucher number, or over letters printed with gaps.
    for (let j = i - 1; j > i - 20 && words[j]?.isWord && words[j + 1]?.gap === ' '; j--) {
      const longer = readToken(page, j);
      const isSpelled = words[j]?.text.length === 1;
      if (longer && longer.past === i + 1 && (isSpelled || longer.shape !== 'caps')) best = longer;
      else if (longer || !isSpelled) break;
    }
    return best;
  }

  function firstToken(first: number, past: number): Token | null {
    for (let i = first; i < past && i < first + 8; i++) if (words[i]?.isWord) return readToken(page, i);
    return null;
  }

  function startsLine(t: Token): boolean {
    const line = lines[words[t.first]?.line ?? 0];
    if (!line) return false;
    for (let i = line.first; i < t.first; i++) if (words[i]?.isWord) return false;
    return true;
  }

  function endsLine(t: Token): boolean {
    const line = lines[words[t.first]?.line ?? 0];
    for (let i = t.past; i < (line?.past ?? 0); i++) {
      if (words[i]?.isWord) return false;
      if (/[.!?]/.test(words[i]?.text ?? '')) return true;
    }
    return true;
  }

  function followedByUse(t: Token): boolean {
    return endsLine(t) || words[t.past]?.isWord === false || FOLLOWS_A_CODE.has(words[t.past]?.low ?? '');
  }

  function followedByTill(t: Token): boolean {
    for (let i = t.past; i < t.past + 5; i++) {
      const w = words[i];
      if (!w || w.line !== words[t.first]?.line) return false;
      if (w.isWord && TILL_WORDS.has(w.low)) return true;
    }
    return false;
  }

  function tillInSentence(t: Token): boolean {
    const [from, to] = sentenceAround(page, t.first, t.past);
    return AT_THE_TILL.test(low.slice(from, to));
  }

  function dealFollows(t: Token): boolean {
    return dealsBetween(t.end, t.end + 25);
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

  function hasCue(first: number, past: number): boolean {
    for (let i = first; i < past && i < first + 40; i++) if (CODE_WORDS.has(words[i]?.low ?? '')) return true;
    return false;
  }

  function hasAnyCue(): boolean {
    return cues > 0 || AT_THE_TILL.test(low);
  }

  function cueNear(n: number): boolean {
    for (let k = Math.max(0, n - 8); k <= n + 8 && k < lines.length; k++) {
      const line = lines[k];
      if (line && (hasCue(line.first, line.past) || AT_THE_TILL.test(low.slice(line.at, line.end)))) return true;
    }
    return false;
  }
}

/** Between "code" and the code itself. */
const POINTING = new Set(['is', 'are', 'was', "it's", 'reads']);
const FOLLOWS_A_CODE = new Set([
  'at', 'for', 'to', 'on', 'when', 'and', 'or', 'online', 'in', 'before', 'by', 'until', 'till', 'today', 'now', 'if', 'with', 'during', 'this', 'valid',
  'expires', 'ends', 'gets', 'gives', 'copy', 'as', 'instore', 'in-store', 'which', 'while', 'tonight', 'plus', 'over', 'from', 'via', 'code', 'is', 'then',
]);
const QUOTING = new Set(['quote', 'quoting', 'enter', 'entering', 'apply', 'applying', 'use', 'using', 'mention', 'mentioning', 'redeem']);
/** Said about many things besides codes: "add S26 to your basket", "try PS5 games". */
const LOOSE = new Set(['with', 'via', 'add', 'adding', 'show', 'showing', 'try', 'say', 'pop', 'put', 'key', 'punch', 'plug', 'drop']);
const LINKING = new Set(['for', 'to', 'get', 'gets', 'you', 'gives', 'give', 'save', 'saves', 'takes', 'take', 'unlocks', 'unlock', '=', ':', '-', '–', '—', '→', '>', '|', 'an', 'a', 'your', 'receive', 'enjoy', 'claim', 'means', 'will', 'and', '(']);
const AT_THE_TILL = /\b(?:at|in|into|on|to) (?:the |your |our )?(?:online )?(?:checkout|check[- ]out|till|tills|basket|cart|counter|payment page)\b|\bcheckout\b/;

/** What other codes are for. */
const FOR_SOMETHING_ELSE =
  /\b(?:verif(?:y|ies|ication|ying)|authenticat\w+|sign(?:ing)?[- ]in|log(?:ging)?[- ]?in|reset(?:ting)?|password|passcode|two-factor|2-step|confirm (?:your|it's|that) (?:\w+ )?(?:you|email|account|identity|address|number|login|sign-in|device)|unlock your account|trusted device|check(?:ing)?[- ]in|collect your|pick(?:ing)? up|collection point|to join|join the (?:meeting|call|webinar|class|waiting)|dial|meeting|the door|the gate|front door|key ?safe|locker|wi-?fi|track(?:ing)? (?:your|it|the)|parcel|tax code|to print your|don't share (?:this|it|your) (?:code )?with anyone|never share|expires in \d+ min\w*|valid for \d+ min\w*|\d+ minutes)\b/;

const ABOUT_PAYING_LESS =
  /%|\b(?:checkout|check-out|till|basket|cart|discounts?|offers?|vouchers?|coupons?|promo|promotions?|sav(?:e|es|ing|ings)|free|treat|gift|gifts|rewards?|redeem|spend|half price|off|deals?|sale|perks?|next (?:order|purchase|visit|shop|booking|stay|box)|first (?:order|purchase|visit|shop|booking|stay|box))\b/;

function isAboutPaying(page: Page, deals: Deal[], t: Token): boolean {
  const from = Math.max(page.low.lastIndexOf('\n', Math.max(0, t.at - 160)), 0);
  const to = t.end + 160;
  return deals.some((d) => d.at < to && d.end > from) || ABOUT_PAYING_LESS.test(page.low.slice(from, t.at)) || ABOUT_PAYING_LESS.test(page.low.slice(t.end, to));
}

function readCue(page: Page, i: number): Cue | null {
  const { words, low } = page;
  const word = words[i];
  if (!word?.isWord) return null;
  const isSlip = SLIP_WORDS.has(word.low);
  if (!isSlip && !CODE_WORDS.has(word.low)) return null;
  const line = word.line;
  if (isSlip && words[i + 1]?.line === line && CODE_WORDS.has(words[i + 1]?.low ?? '')) return null; // "promo code": the next word speaks

  let last = i;
  const next = words[i + 1];
  if (next?.line === line) {
    if (/^(?:of|review|reviews|freeze|base|camp|club|editor|sample|snippet|compliance|reviewers?)$/.test(next.low) && !isSlip) return null;
    if (/^(?:number|numbers|no|nr|num|word)$/.test(next.low) && (words[i + 2]?.line === line || next.low.startsWith('number') || next.low === 'word')) {
      last = i + 1;
      if (words[last + 1]?.text === '.') last++;
    } else if (next.text === '(' && words[i + 2]?.low === 's' && words[i + 3]?.text === ')') last = i + 3;
  }

  const lineAt = page.lines[line]?.at ?? 0;
  const ahead = low.slice(Math.max(lineAt, word.at - 60), word.at).trimEnd();
  if (/\b(?:no|without|without a|without any|don't need|don't need a|don't need any|doesn't need a|not need a|not a|isn't a|needn't enter a|no need for a|no need to enter a|no need for)(?: \w+){0,2}$/.test(ahead) && !/\b(?:use|enter|quote|apply)\b[^.]*$/.test(ahead.slice(-14))) return null;

  const prev = i > 0 && word.gap !== '\n' && word.gap !== '\t' ? words[i - 1] : undefined;
  const kind = prev?.isWord ? prev.low : (prev?.text ?? '');
  const isGlued = !isSlip && word.low !== 'code' && word.low !== 'codes';
  const isPromoKind = isSlip || isGlued || PROMO_KINDS.has(kind) || PROMO_KINDS.has(kind.replace(/'s$/, ''));
  if (!isSlip && !isGlued && (OTHER_KINDS.has(kind) || OTHER_KINDS_IN_TWO.test(ahead)) && !/\b(?:early|vip|sale|priority|exclusive) access$/.test(ahead)) return null;
  // "gift card" pays, "membership card" doesn't
  if (kind === 'card' && !/\b(?:gift|e-gift|store|shopping|reward) card$/.test(ahead)) return null;

  const after = words[last + 1];
  const rest = low.slice(word.end, Math.min(page.lines[line]?.end ?? word.end, word.end + 80));
  return {
    first: i,
    last,
    promo: isPromoKind,
    known: isPromoKind || kind === '' || !prev?.isWord || PLAIN_KINDS.has(kind) || USE_WORDS.has(kind),
    told: USE_WORDS.has(kind) || /\b(?:use|using|enter|entering|apply|with|quote|type|add|mention|redeem)(?: (?:the|our|this|your|my|promo|discount|voucher|coupon|offer|special|exclusive|secret|unique))*$/.test(ahead),
    pointsOut: /\b(?:this|here's|here is|here are|these|copy|your)(?: [\w%-]+){0,4}$/.test(ahead) || /^ ?(?:[\w']+ ){0,3}(?:below|following|this|here|above)\b/.test(rest),
    atEnd: !after || after.line !== line || (!after.isWord && !hasWordAfter(words, last + 1, line)),
  };
}

const PLAIN_KINDS = new Set([
  'your', 'the', 'this', 'that', 'these', 'those', 'a', 'an', 'our', 'my', 'unique', 'personal', 'special', 'secret', 'following', 'new', 'and', 'or',
  'one', 'each', 'both', 'same', 'first', 'simple', 'handy', 'little', 'copy', 'get', 'grab', 'claim', 'reveal', 'is', 'are', 'whose', 'his', 'her', 'their', 'single-use', 'one-off',
]);

function hasWordAfter(words: Word[], from: number, line: number): boolean {
  for (let i = from; i < from + 12; i++) {
    if (words[i]?.line !== line) return false;
    if (words[i]?.isWord) return true;
  }
  return false;
}

/** From the start of the sentence a code is in to its end, never past the line it is on. */
function sentenceAround(page: Page, first: number, past: number): [from: number, to: number] {
  const { words, low, lines } = page;
  const line = lines[words[first]?.line ?? 0];
  if (!line) return [0, 0];
  let from = Math.max(line.at, (words[first]?.at ?? 0) - 260);
  let to = Math.min(line.end, (words[past - 1]?.end ?? 0) + 260);
  for (const m of low.slice(from, words[first]?.at).matchAll(/[.!?](?=\s)|[|•·]/g)) from = Math.max(from, line.at, from + 0) && m.index >= 0 ? startOf(from, m.index) : from;
  const stop = /[.!?](?=\s|$)|[|•·]/.exec(low.slice(words[past - 1]?.end ?? 0, to));
  if (stop) to = (words[past - 1]?.end ?? 0) + stop.index + 1;
  // Plain text emails break long lines anywhere, and headings leave the full stop out.
  if (!page.isHtml && line.end - line.at > 45) {
    if (!stop && !/[.!?:]$/.test(low.slice(line.at, line.end))) to = Math.min(low.length, line.end + 80);
    const lineBefore = lines[(words[first]?.line ?? 0) - 1];
    if (from === line.at && lineBefore && lineBefore.end - lineBefore.at > 45 && !/[.!?:]$/.test(low.slice(lineBefore.at, lineBefore.end))) from = Math.max(page.bodyAt, line.at - 80);
  }
  return [from, to];

  function startOf(base: number, index: number): number {
    return base + index + 1;
  }
}

/** SUMMER26 before "collection" is a season, not a code. */
function isSeason(t: Token, words: Word[]): boolean {
  if (t.shape !== 'mixed' && t.shape !== 'lower') return false;
  const next = words[t.past];
  return next?.gap === ' ' && /^(?:collection|collections|range|lookbook|edit|drop|trends|season|styles|catalogue|catalog|campaign|show|festival|conference|summit|expo|awards)$/.test(next.low);
}

/** Your own code for telling friends about a shop: it is for them to use, not for you. */
function isForFriends(page: Page, t: Token, from: number, to: number): boolean {
  const { low } = page;
  const near = low.slice(Math.max(page.bodyAt > t.at ? 0 : page.bodyAt, t.at - 220), t.end + 220);
  if (!FRIENDS.test(near)) return false;
  // "A friend has given you £10 off", "use code X to get £10 off your first order": for the reader
  if (/\b(?:has|have|'s) (?:given|sent|gifted|treated|invited|referred|bagged) you\b|\byou've been (?:referred|invited|gifted|sent)\b|\bsent you\b|\bfrom your friend\b|\bthanks to your friend\b/.test(near)) return false;
  const sentence = low.slice(from, to);
  const wide = low.slice(Math.max(0, t.at - 90), t.at);
  if (/\b(?:refer(?:ral|red|ring)?|invite|invitation|sharing|share your|share this|share it|their|they|friends?|mates?)\b/.test(sentence) && !/\bfriends?(?:,| &| and) family\b/.test(sentence) && !/\b(?:don't|do not|not|never) share\b/.test(sentence)) return true;
  return /\b(?:your|own|my)(?: [\w-]+){0,3} (?:code|link)(?: is| to share)?[\s:"'-]*$|\bshare (?:your|this|the)\b/.test(wide);
}

const FRIENDS =
  /\brefer(?:ral|red|ring)?(?: a| your)?(?: friends?| code| link| scheme| programme| program)?\b|\binvite (?:a |your |some )?(?:friends?|mates?)\b|\bshar(?:e|ing) (?:your|this|the|it|a)(?: [\w-]+){0,4} (?:with|to)\b|\byour (?:friends?|mates?)(?: will|'ll)? (?:get|gets|save|saves|receive|enjoy|can)\b|\bfriends (?:get|save|receive|will|can)\b|\bthey(?:'ll| will)? (?:get|save|receive|enjoy)\b|\bgive (?:£|\$|€|\d|them|a friend|your friends)[^.\n]{0,30}\bget\b|\b(?:when|every time|once|if) (?:they|a friend|your friend|someone)\b/;

function wordAt(words: Word[], at: number): number {
  let low = 0;
  let high = words.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((words[middle]?.end ?? 0) > at) high = middle;
    else low = middle + 1;
  }
  return low;
}

const CODE_IN_LINK =
  /[?&#/;](discount|discounts|discount[-_]?code|coupon|coupons|coupon[-_]?code|promo|promo[-_]?code|promotion[-_]?code|voucher|voucher[-_]?code|offer[-_]?code|apply[-_]?coupon|apply[-_]?discount|gift[-_]?code|redeem|code)[=/]([a-z0-9][a-z0-9_-]{2,30})(?=$|[&#/?;%])/gi;

/** https://shop.example/?discount=SAVE20 */
function codesInLinks(page: Page, found: Map<string, FoundCode>, dealsBetween: (from: number, to: number) => boolean): FoundCode[] {
  const codes = new Map<string, FoundCode>();
  let looked = 0;
  for (const link of page.links) {
    if (++looked > 400) break;
    if (!/disc|coup|prom|vouch|code|redeem/i.test(link.href)) continue;
    let href = link.href;
    // A link that goes through a counting service has the real one packed inside.
    for (let n = 0; n < 2 && /%(?:3d|2f|3f|26)/i.test(href); n++) href = href.replace(/%(3d|2f|3f|26|23)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))).replace(/%25/g, '%');
    for (const m of href.matchAll(CODE_IN_LINK)) {
      const name = (m[1] ?? '').toLowerCase();
      const code = m[2] ?? '';
      const low = code.toLowerCase();
      const known = found.get(low);
      if (known) {
        known.href ??= link.href;
        continue;
      }
      const shape = shapeOf(code);
      if (!shape || shape === 'digits' || codes.has(low) || NEVER_A_CODE.has(low) || code.length > 20) continue;
      const promoLike = /^[a-z]{3,}[-_]?\d{1,3}$/i.test(code) || shape === 'caps';
      const isVague = name === 'code' || name === 'promo' || name === 'redeem' || name === 'discounts' || name === 'coupons';
      const near = page.low.slice(Math.max(0, link.at - 200), link.at + link.text.length + 200);
      if (FOR_SOMETHING_ELSE.test(near)) continue;
      const sells = dealsBetween(link.at - 250, link.at + link.text.length + 250) || ABOUT_PAYING_LESS.test(near);
      if (isVague && (!sells || !promoLike || shape === 'word')) continue;
      if (shape === 'word' && (code !== low ? false : low.includes('-') || low.length > 14 || ORDINARY.has(low))) continue;
      codes.set(low, { code, at: link.at, end: link.at + link.text.length, sure: sells, href: link.href });
    }
  }
  return [...codes.values()];
}
