// What an email's CSS may do: reads it, keeps what css-allowed.ts knows, and writes it out again.

import { isFunction, isPictureFunction, isProperty, isSize, isUnit, PX, takesPicture, takesQuotes } from './css-allowed.ts';
import { readable, withOurColours } from './css-looks.ts';
import type { Tone } from './colours.ts';
import { readCss, writeCss, type Part } from './css-words.ts';

export interface Declaration {
  name: string;
  value: Part[];
  important: boolean;
  tone?: Tone; // of a colour for words or a background
}
export interface Rule {
  selector: string;
  style: Declaration[];
}
export interface Group {
  condition: string; // '@media (max-width:600px)'
  blocks: Block[];
}
export type Block = Rule | Group;

/** Answers with the address a picture may be loaded from, or null. `selector`: the rule that asks for it. */
export type AskPicture = (address: string, selector: string | null) => string | null;

const LONGEST = 400_000; // characters of CSS. Real emails stay under 100,000
const TALLEST = 10_000; // px. A box taller than this only pushes everything under it out of reach

const PAIRS: Partial<Record<Part['kind'], Part['kind']>> = { '(': ')', '[': ']', '{': '}', function: ')' };
const NONE: Part = { kind: 'word', text: 'none' };
const isGap = (part: Part | undefined) => part?.kind === 'space' || part?.kind === 'comment';

export function readSheet(css: string, picture: AskPicture): Block[] {
  const parts = readCss(css.slice(0, LONGEST));
  return readBlocks(parts, 0, parts.length, picture, 0);
}

/** What stands in a style="..." */
export function readStyle(css: string, picture: AskPicture): Declaration[] {
  const parts = readCss(css.slice(0, LONGEST));
  return readDeclarations(parts, 0, parts.length, (address) => picture(address, null));
}

export const writeStyle = (style: Declaration[]): string =>
  style.map(({ name, value, important }) => `${name}:${writeCss(value)}${important ? '!important' : ''}`).join(';');

export const writeSheet = (blocks: Block[]): string =>
  blocks.map((block) => ('condition' in block ? `${block.condition}{${writeSheet(block.blocks)}}` : `${block.selector}{${writeStyle(block.style)}}`)).join('\n');

/** Every rule, and the last of the conditions it is under. */
export function rulesIn(blocks: Block[], sometimes: string | null = null): (Rule & { sometimes: string | null })[] {
  return blocks.flatMap((block) => ('condition' in block ? rulesIn(block.blocks, block.condition) : [{ ...block, sometimes }]));
}

/** How many px this is, when it says so itself. */
export function toPx(value: Part[]): number | null {
  const [part, more] = value.filter((one) => !isGap(one));
  if (part?.kind !== 'number' || more) return null;
  const each = part.unit === '' ? (Number(part.text) === 0 ? 1 : undefined) : PX[part.unit!];
  return each === undefined ? null : Number(part.text) * each;
}

/** Where the bracket at `open` is closed. Brackets inside it have to be closed first, as in browsers. */
function closing(parts: Part[], open: number, end: number): number {
  const waiting: Part['kind'][] = [];
  for (let i = open; i < end; i++) {
    const pair = PAIRS[parts[i]!.kind];
    if (pair) waiting.push(pair);
    else if (parts[i]!.kind === waiting.at(-1) && waiting.length === 1) return i;
    else if (parts[i]!.kind === waiting.at(-1)) waiting.pop();
  }
  return end;
}

/** The next of these signs that is not inside brackets. */
function find(parts: Part[], from: number, end: number, ...kinds: Part['kind'][]): number {
  let i = from;
  while (i < end && !kinds.includes(parts[i]!.kind)) i = PAIRS[parts[i]!.kind] ? closing(parts, i, end) + 1 : i + 1;
  return Math.min(i, end);
}

function trim(parts: Part[]): Part[] {
  let from = 0;
  let end = parts.length;
  while (isGap(parts[from])) from++;
  while (end > from && isGap(parts[end - 1])) end--;
  return parts.slice(from, end);
}

function readBlocks(parts: Part[], from: number, end: number, picture: AskPicture, depth: number): Block[] {
  const blocks: Block[] = [];
  for (let at = from; at < end; ) {
    const first = parts[at]!;
    if (isGap(first)) {
      at++;
      continue;
    }
    const isAt = first.kind === 'at';
    const open = isAt ? find(parts, at, end, '{', ';') : find(parts, at, end, '{');
    // @import and its like end here. So does a file that stops half way.
    if (parts[open]?.kind !== '{') {
      at = open + 1;
      continue;
    }
    const close = closing(parts, open, end);
    const head = trim(parts.slice(isAt ? at + 1 : at, open));
    if (isAt) {
      const condition = depth < 4 ? readCondition(first.text.toLowerCase(), head) : null;
      const inside = condition ? readBlocks(parts, open + 1, close, picture, depth + 1) : [];
      if (condition && inside.length) blocks.push({ condition, blocks: inside });
    } else {
      const selector = readSelector(head);
      const style = selector ? readDeclarations(parts, open + 1, close, (address) => picture(address, selector)) : [];
      if (selector && style.length) blocks.push({ selector, style });
    }
    at = close + 1;
  }
  return blocks;
}

function readSelector(head: Part[]): string | null {
  const fine = head.every(({ kind, text, unit }) => {
    if (kind === 'sign') return '.>+~*|=^$'.includes(text);
    if (kind === 'number') return unit === '' || /^n(-\d*)?$/.test(unit!);
    // :has() can keep a phone busy for minutes.
    if (kind === 'function') return text.toLowerCase() !== 'has';
    return !['bad', 'at', 'url', ';', '{', '}'].includes(kind);
  });
  return fine && head.length ? writeCss(head) : null;
}

/** Only @media and @supports. The rest loads things, or moves them. */
function readCondition(name: string, head: Part[]): string | null {
  if (name !== 'media' && name !== 'supports') return null;
  if (head.some(({ kind }) => ['bad', 'url', 'string', 'at', '{', '}'].includes(kind))) return null;
  return `@${name} ${writeCss(name === 'media' ? head.map(sameEverywhere) : head)}`
    .replaceAll('/**/', ' ')
    .replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, '(max-width:0)')
    .replace(/\(\s*prefers-color-scheme\b[^()]*\)/gi, '(min-width:0)')
    .replace(/\(\s*orientation\s*:\s*portrait\s*\)/gi, '(max-device-aspect-ratio:1/1)')
    .replace(/\(\s*orientation\s*:\s*landscape\s*\)/gi, '(min-device-aspect-ratio:1/1)');
}

/** Questions about height are about the screen. Asked about the frame, which grows with the email, the
 *  answer would change the email, which changes the frame, and so on. Emails also stay in their light
 *  colours: they sit on white paper, and half of them get their own dark version wrong. */
function sameEverywhere(part: Part): Part {
  if (part.kind !== 'word') return part;
  return { ...part, text: part.text.replace(/^(min-|max-)?(height|aspect-ratio)$/i, '$1device-$2') };
}

function readDeclarations(parts: Part[], from: number, end: number, picture: (address: string) => string | null): Declaration[] {
  const style: Declaration[] = [];
  let parked = false; // put far outside the screen
  let lifted = false; // taken out of the text, to lie on top of something
  let moving = false;
  for (let at = from; at < end; ) {
    const stop = find(parts, at, end, ';');
    const words = trim(parts.slice(at, stop));
    at = stop + 1;
    const colon = words.findIndex((part, i) => i > 0 && !isGap(part));
    if (words[0]?.kind !== 'word' || words[colon]?.kind !== ':') continue;
    const name = words[0].text.toLowerCase();
    const { value, important } = readImportant(trim(words.slice(colon + 1)));
    if (/^(?:-webkit-|-moz-)?(?:animation|transition)/.test(name)) moving = true;
    if (!isProperty(name) || !value.length) continue;
    if (name === 'position') {
      // Lying on top of other things, or following the screen, only works against the reader.
      const kept = value.length === 1 && value[0]!.kind === 'word' && /^(?:static|relative)$/i.test(value[0]!.text);
      if (!kept) lifted = true;
      if (!kept) continue;
    }
    if (/^(?:left|top|right|bottom)$/.test(name) && (toPx(value) ?? 0) <= -500) parked = true;
    const cleaned = readValue(name, value, picture);
    if (cleaned) style.push({ name, important, ...withOurColours(name, readable(name, cleaned)) });
  }
  if (lifted && parked) style.push({ name: 'display', value: [NONE], important: true });
  // An email that starts out invisible and fades in would stay invisible.
  return moving ? style.filter(({ name }) => !/^(?:opacity|visibility|(?:-webkit-)?transform)$/.test(name)) : style;
}

function readImportant(value: Part[]): { value: Part[]; important: boolean } {
  const last = value.at(-1);
  const sign = value.findLastIndex((part) => part.kind === 'sign' && part.text === '!');
  const important = last?.kind === 'word' && last.text.toLowerCase() === 'important' && sign >= 0 && trim(value.slice(sign + 1)).length === 1;
  return important ? { value: trim(value.slice(0, sign)), important } : { value, important: false };
}

function readValue(name: string, value: Part[], picture: (address: string) => string | null): Part[] | null {
  const out: Part[] = [];
  const show = (address: string) => {
    const allowed = takesPicture(name) ? picture(address) : null;
    out.push(allowed === null ? NONE : { kind: 'url', text: allowed });
  };
  let open = 0;
  for (let i = 0; i < value.length; i++) {
    const part = value[i]!;
    const { kind, text } = part;
    if (kind === 'url') {
      show(text);
    } else if (kind === 'function') {
      const called = text.toLowerCase();
      const isPicture = isPictureFunction(called);
      if (!isPicture && called !== 'url' && !isFunction(called)) return null;
      if (isPicture || called === 'url') {
        const close = closing(value, i, value.length);
        if (isPicture) out.push(NONE);
        else show(value.slice(i, close).find((one) => one.kind === 'string')?.text ?? '');
        i = close;
      } else {
        out.push({ kind, text: called });
        open++;
      }
    } else if (kind === 'number') {
      const number = readNumber(name, part);
      if (!number) return null;
      out.push(number);
    } else if (kind === 'string' ? !takesQuotes(name) : kind === 'sign' ? !'/+-*'.includes(text) : false) {
      return null;
    } else if (kind === '(') {
      out.push(part);
      open++;
    } else if (kind === ')') {
      if (open-- === 0) return null;
      out.push(part);
    } else if (['word', 'hash', 'string', 'space', 'comment', 'sign', ','].includes(kind)) {
      out.push(part);
    } else {
      return null;
    }
  }
  for (; open > 0; open--) out.push({ kind: ')', text: ')' });
  return out;
}

function readNumber(name: string, part: Part): Part | null {
  const unit = part.unit!;
  const amount = Number(part.text);
  // The frame is as tall as the email. A box as tall as the frame would make both grow for ever, so
  // these are counted on a screen 800px high.
  if (/^(?:[sld]?vh|vmax)$/.test(unit)) return readNumber(name, { kind: 'number', text: String(Math.round(amount * 8)), unit: 'px' });
  if (unit === 'vmin') return readNumber(name, { ...part, unit: 'vw' });
  if (!isUnit(unit)) return null;
  const tooBig = Math.abs(amount) * (PX[unit] ?? (unit === '%' || unit === 'vw' ? TALLEST / 1000 : 0)) > TALLEST;
  return tooBig && isSize(name) ? null : part;
}
