// Tells your own code for telling friends about a shop ("give £10, get £10") from a code you can
// use yourself. Theirs is not collected: it does nothing at your own checkout.

import { lineNumber } from './around.ts';
import type { Page } from './page.ts';
import type { Token } from './token.ts';

const FRIENDS =
  /\brefer(?:ral|red|ring)?(?: a| your)?(?: friends?| code| link| scheme| programme| program)?\b|\binvite (?:a |your |some )?(?:friends?|mates?)\b|\bshar(?:e|ing) (?:your|this|the|it|a)(?: [\w-]+){0,4} (?:with|to)\b|\byour (?:friends?|mates?)(?: will|'ll)? (?:get|gets|save|saves|receive|enjoy|can)\b|\bfriends (?:get|save|receive|will|can)\b|\bthey(?:'ll| will)? (?:get|save|receive|enjoy)\b|\bgive (?:£|\$|€|\d|them|a friend|your friends)[^.\n]{0,30}\bget\b|\b(?:when|every time|once|if) (?:they|a friend|your friend|someone)\b/;
const TO_SHARE =
  /\b(?:refer(?:ral|red|ring)?|invite|invitation|sharing|share (?:your|this|it|the)|(?:your|a|more|any) (?:friends?|mates?)|(?:friends?|mates?) (?:get|gets|will|can|who|save|saves))\b/;
const NOT_TO_SHARE = /\bfriends?(?:,| &| and) family\b|\b(?:don't|do not|not|never) share\b|\bour friends\b/;
/** "Emma has given you £10 off": for the reader after all */
const FROM_A_FRIEND =
  /\b(?:has|have|'s) (?:given|sent|gifted|treated|invited|referred|bagged) you\b|\byou've been (?:referred|invited|gifted|sent)\b|\bsent you\b|\bfrom your friend\b|\bthanks to your friend\b|\bbring a friend\b/;

/** `from` and `to`: the sentence the code is in. */
export function isForFriends(page: Page, t: Token, from: number, to: number, hasDeal: boolean): boolean {
  const { low, lines } = page;
  const sentence = low.slice(from, to);
  if (FROM_A_FRIEND.test(sentence)) return false;
  if (FRIENDS.test(sentence) || (TO_SHARE.test(sentence) && !NOT_TO_SHARE.test(sentence))) return true;
  // "10% off your next order with THANKS10" is for the reader, whatever the next line is about.
  if (hasDeal && !/\bget (?:£|\$|€)/.test(sentence)) return false;
  const n = lineNumber(page, t);
  const start = Math.max(lines[Math.max(0, n - 3)]?.at ?? 0, t.at - 220);
  const end = Math.min(lines[Math.min(lines.length - 1, n + 2)]?.end ?? t.end, t.end + 160);
  const near = low.slice(start, end);
  if (!FRIENDS.test(near) || FROM_A_FRIEND.test(near)) return false;
  const before = low.slice(Math.max(0, t.at - 90), t.at);
  return /\b(?:your|own|my)(?: [\w-]+){0,3} (?:code|link)(?: is| to share)?[\s:"'-]*$|\bshare (?:your|this|the)\b/.test(before);
}
