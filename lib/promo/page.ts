// The email in the form the rest of the finder works with: one string of text with the subject on
// the first line, the same text in lower case, its words, its lines and its links.

import { emailText, plainText, tidy } from './text.ts';
import type { EmailLink, EmailText } from './text.ts';
import type { EmailInput } from './types.ts';

export interface Word {
  text: string; // exactly as printed
  low: string; // lower case with straight quotes
  at: number;
  end: number;
  line: number;
  gap: string; // what is between it and the word before: a space, tab, line break or nothing
  isWord: boolean; // false for a single punctuation mark, symbol or emoji
}

/** A line of text or a table cell. Every line has at least one letter or digit in it. */
export interface Line {
  at: number;
  end: number;
  first: number; // its words are words[first] up to, not including, words[past]
  past: number;
  row: number; // cells side by side have the same row
}

export interface Page {
  subject: string;
  text: string; // every gap between words is a single space, tab (next cell) or line break
  low: string; // as long as text, lower case, with straight quotes and plain dashes
  bodyAt: number; // where the subject ends and the body starts
  words: Word[];
  lines: Line[];
  links: EmailLink[];
  boxes: Set<number>; // where the words in a coupon box start
  isHtml: boolean;
}

const MAX_WORDS = 40_000;

export function readPage(email: EmailInput): Page {
  const subject = oneLine(email.subject).slice(0, 1_000);
  const body = readBody(email);
  const text = `${subject}\n${body.text}`;
  const bodyAt = subject.length + 1;
  const links = body.links.map((link) => ({ ...link, at: link.at + bodyAt }));
  const boxes = new Set(body.boxes.map((at) => at + bodyAt));
  return { subject, text, low: lowerCase(text), bodyAt, links, boxes, isHtml: !!email.html, ...split(text) };
}

function readBody(email: EmailInput): EmailText {
  let body = email.html ? emailText(email.html) : plainText(email.text ?? '');
  // An email can be one big picture without any words. Its plain text version still has them.
  if (email.html && email.text && !/[\p{L}\p{N}]/u.test(body.text)) {
    const plain = plainText(email.text);
    body = { text: plain.text, links: [...body.links, ...plain.links], boxes: [] };
  }
  const preview = oneLine(email.preview).slice(0, 1_000);
  if (preview === '' || squash(body.text.slice(0, 4_000)).includes(squash(preview).slice(0, 40))) return body;
  // The preview is usually the first line of the email. When it isn't, it can say something new.
  const by = preview.length + 1;
  return { text: `${preview}\n${body.text}`, links: body.links.map((link) => ({ ...link, at: link.at + by })), boxes: body.boxes.map((at) => at + by) };
}

function oneLine(raw: string | undefined): string {
  return tidy(String(raw ?? '').slice(0, 5_000)).replace(/\s+/g, ' ').trim();
}

function squash(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Lower case, straight quotes, plain dashes, and always the same length as before. */
export function lowerCase(text: string): string {
  let low = text.toLowerCase();
  if (low.length !== text.length) {
    // A few letters, such as the Turkish capital I with a dot, become two.
    low = text.replace(/[^\u0000-\u007f]/g, (c) => (c.toLowerCase().length === 1 ? c.toLowerCase() : c)).replace(/[A-Z]+/g, (c) => c.toLowerCase());
  }
  return low.replace(/[\u2018\u2019\u201b\u02bc\u0060\u00b4]/g, "'").replace(/[\u201c\u201d\u201e\u00ab\u00bb]/g, '"').replace(/[\u2012-\u2015\u2212]/g, '-');
}

function split(text: string): { words: Word[]; lines: Line[] } {
  const words: Word[] = [];
  const lines: Line[] = [];
  let line: Line = { at: 0, end: 0, first: 0, past: 0, row: 0 };
  let row = 0;
  let hasWord = false;
  let end = 0;

  // Words can have hyphens and apostrophes inside. Everything else is a mark of its own.
  for (const found of text.matchAll(/[\p{L}\p{N}]+(?:[-_'’][\p{L}\p{N}]+)*|[^\s]/gu)) {
    const at = found.index;
    const gap = text.slice(end, at).slice(0, 1);
    if (gap === '\n' || gap === '\t') {
      if (gap === '\n') row++;
      if (hasWord) {
        lines.push(line);
        line = { at, end: at, first: words.length, past: words.length, row };
        hasWord = false;
      } else {
        // Nothing but marks so far, such as a row of dashes or an arrow: part of the next line.
        line.row = row;
      }
    }
    const word = found[0];
    const isWord = /^[\p{L}\p{N}]/u.test(word);
    if (isWord) hasWord = true;
    end = at + word.length;
    if (line.past === line.first) line.at = at;
    words.push({ text: word, low: lowerCase(word), at, end, line: lines.length, gap, isWord });
    line.end = end;
    line.past = words.length;
    if (words.length >= MAX_WORDS) break;
  }
  if (line.past > line.first) lines.push(line);
  return { words, lines };
}
