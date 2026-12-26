// Turns an email into plain lines of text and collects its links.
//
// Codes often sit alone in a table cell, a button, a dashed box or a picture's alt text, so what
// matters here is that words never run together and that nothing readable gets lost.

import { Parser } from 'htmlparser2';

export interface EmailLink {
  href: string;
  text: string; // what the person sees on it. For a picture, its alt text
  at: number; // where it sits in the text
}

export interface EmailText {
  text: string; // one line per paragraph, row or <br>, with a tab between cells side by side
  links: EmailLink[];
  boxes: number[]; // where the words in a coupon box start: shops draw a dashed line around a code
}

// Emails are written by strangers, so there is a limit to how much of one we read. A long marketing
// email has 4,000 tags and 10,000 characters of text.
const MAX_HTML = 5_000_000;
const MAX_TAGS = 60_000;
const MAX_ATTRIBUTES = 200_000;
const MAX_PIECES = 200_000; // of text: every &nbsp; is one
const MAX_TEXT = 120_000;
const MAX_LINKS = 1_500;
const MAX_HREF = 4_000;
// The parser slows down with the square of the depth. Real emails nest 100 deep at the very most.
const MAX_DEPTH = 250;

const UNREADABLE = new Set([
  'style', 'script', 'title', 'template', 'xml', 'svg', 'math', 'noframes', 'object', 'audio', 'video', 'datalist', 'select',
]);
const HEAD_ONLY = new Set(['meta', 'link', 'base', 'basefont', 'bgsound', 'noscript', ...UNREADABLE]);
const VOID = new Set([
  'area', 'base', 'basefont', 'br', 'col', 'command', 'embed', 'frame', 'hr', 'img', 'input', 'isindex',
  'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);
const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'center', 'dd', 'details', 'dir', 'div', 'dl',
  'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'html', 'legend', 'li', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody',
  'textarea', 'tfoot', 'thead', 'tr', 'ul',
]);
const CELLS = new Set(['td', 'th']);

// Zero-width characters, soft hyphens, blank fillers and the other invisible characters that senders
// pad the preview line with. The last ones turn a digit into a keycap emoji: 2 0 % OFF.
const INVISIBLE =
  /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\u20e3]/g;
// Letters dressed up as bold, circled or wide ones, which senders use for attention in subjects.
const DRESSED_UP = /[\u{1d400}-\u{1d7ff}\u{1f130}-\u{1f149}\uff01-\uff5e\u24b6-\u24e9]+/gu;
const DASHED = /\bborder[a-z-]*\s*:[^;]*\bdash/i;
const COUPON_CLASS = /(?:^|[\s_-])(?:coupon|voucher|promo|discount)[-_]?(?:code|box)?(?:$|[\s_-])/i;
const NOT_PLAIN = /[^\t\n\r\x20-\x7e]/;

/** Drops what can't be seen and turns dressed-up letters into ordinary ones. */
export function tidy(raw: string): string {
  if (!NOT_PLAIN.test(raw)) return raw;
  return raw
    .replace(INVISIBLE, '')
    .replace(DRESSED_UP, (letters) => letters.normalize('NFKC'))
    .replace(/[\u2010\u2011]/g, '-');
}

/** The readable text of an email's HTML, with its links. Never throws, whatever the HTML is like. */
export function emailText(html: string): EmailText {
  const writer = new Writer();
  let rest = cut(String(html ?? ''));
  while (rest && !writer.full) rest = readSome(rest, writer);
  return writer.finish();
}

/** Counting tags first keeps the time bounded even when there are a million of them. */
function cut(html: string): string {
  let end = 0;
  for (let tags = 0; tags < MAX_TAGS; tags++) {
    end = html.indexOf('<', end) + 1;
    if (end === 0) return html.slice(0, MAX_HTML);
  }
  return html.slice(0, Math.min(end - 1, MAX_HTML));
}

type Kind = 'inline' | 'block' | 'cell' | 'link';

/** Reads until the end, or until the tags are nested too deep: then the rest is read afresh. */
function readSome(html: string, writer: Writer): string {
  const open: Kind[] = [];
  let unread = '';
  let skipping = 0; // the depth of the tag whose contents are being skipped
  let inHead = false;
  let preformatted = 0;
  let attributes = 0;
  let pieces = 0;
  let tag = '';
  let alt = '';
  let href = '';

  const parser: Parser = new Parser({
    onopentagname(name) {
      tag = name;
      alt = '';
      if (name === 'head') inHead = true;
      // A head that is never closed must not swallow the whole email.
      else if (inHead && !HEAD_ONLY.has(name)) inHead = false;

      if (VOID.has(name)) {
        if (name === 'br' || name === 'hr') writer.boundary('\n', open.length + 1);
        if (name === 'area') href = '';
        return;
      }
      if (open.length >= MAX_DEPTH) {
        unread = html.slice(parser.startIndex);
        parser.pause();
        return;
      }
      const kind: Kind = name === 'a' ? 'link' : CELLS.has(name) ? 'cell' : BLOCKS.has(name) ? 'block' : 'inline';
      open.push(kind);
      if (!skipping && UNREADABLE.has(name)) skipping = open.length;
      if (name === 'pre') preformatted++;
      if (kind === 'block') writer.boundary('\n', open.length);
      else if (kind === 'cell') writer.boundary('\t', open.length);
      else if (kind === 'link' || name === 'button') writer.edge();
      else if (name === 'sup') writer.footnote();
      if (kind === 'link' && !skipping) writer.openLink();
    },
    onattribute(name, value) {
      if (++attributes > MAX_ATTRIBUTES) parser.pause();
      if (name === 'href') {
        if (tag === 'a' && !skipping) writer.linkTo(value);
        else if (tag === 'area') href = value;
      } else if (name === 'alt' && (tag === 'img' || tag === 'area' || tag === 'input')) {
        alt = value;
      } else if (name === 'value' && tag === 'input') {
        // Some shops show the code in a text box, ready to copy.
        alt ||= value;
      } else if (name === 'type' && tag === 'input' && value === 'hidden') {
        tag = '';
        alt = '';
      } else if (name === 'style' && open.length > 0 && !VOID.has(tag) && /display\s*:\s*(?:block|flex|grid|table|list-item)/i.test(value)) {
        if (open.at(-1) === 'inline') open[open.length - 1] = 'block';
        writer.boundary('\n', open.length);
      }
      if (!skipping && ((name === 'style' && DASHED.test(value)) || (name === 'class' && COUPON_CLASS.test(value)))) writer.couponBox();
    },
    onclosetag(name) {
      if (VOID.has(name)) {
        if (skipping || inHead) return;
        if (name === 'area' && href) writer.addLink(href, alt);
        else if (alt && alt.length < 2_000) writer.picture(alt);
        alt = '';
        href = '';
        return;
      }
      const depth = open.length;
      const kind = open.pop();
      if (name === 'pre') preformatted--;
      if (kind === 'link') writer.closeLink();
      if (kind === 'block' || (kind === 'link' && name !== 'a')) writer.boundary('\n', depth);
      else if (kind === 'cell') writer.boundary('\t', depth);
      else if (kind === 'link' || name === 'button') writer.edge();
      if (name === 'head') inHead = false;
      if (skipping === depth) skipping = 0;
    },
    ontext(data) {
      if (skipping || inHead) return;
      if (preformatted > 0 && data.includes('\n')) {
        for (const [i, line] of data.slice(0, MAX_TEXT * 2).split('\n').entries()) {
          if (i > 0) writer.boundary('\n', 0);
          writer.write(line);
        }
      } else {
        writer.write(data);
      }
      if (writer.full || ++pieces > MAX_PIECES) parser.pause();
    },
  });

  parser.write(html);
  // Whatever is still held back at the end, such as an unfinished last word, comes out here.
  if (!unread && !writer.full && attributes <= MAX_ATTRIBUTES && pieces <= MAX_PIECES) parser.end();
  writer.startAgain();
  return unread;
}

/** Puts the pieces of text together, deciding what goes between them. */
class Writer {
  private pieces: string[] = [];
  private links: EmailLink[] = [];
  private boxes: number[] = [];
  private inBox = false; // the next words are the first in a coupon box
  private length = 0;
  private last = ''; // the last character written

  // What has to go before the next piece. Of all the tags closed and opened in between, the
  // outermost one decides: two cells side by side get a tab, however many paragraphs are inside them.
  private gap: '\n' | '\t' | '' = '';
  private gapDepth = Infinity;
  private space = false;
  private wordEdge = false;
  private mayBeFootnote = false;

  private link: { href: string; at: number; pieces: string[] } | null = null;

  get full(): boolean {
    return this.length >= MAX_TEXT;
  }

  boundary(gap: '\n' | '\t', depth: number): void {
    if (depth < this.gapDepth || (depth === this.gapDepth && gap === '\n')) {
      this.gap = gap;
      this.gapDepth = depth;
    }
  }

  /** The start or end of a link or button: "SAVE20" next to a "Copy" button is two words. */
  edge(): void {
    this.wordEdge = true;
  }

  /** A little raised number after a word is a footnote mark, not part of the word. */
  footnote(): void {
    this.mayBeFootnote = true;
  }

  couponBox(): void {
    this.inBox = true;
  }

  write(raw: string): void {
    const data = tidy(raw.length > MAX_TEXT * 4 ? raw.slice(0, MAX_TEXT * 4) : raw).replace(/\s+/g, ' ');
    if (data === '') return;
    if (data === ' ') {
      this.space = true;
      return;
    }
    let piece = data.trim().slice(0, MAX_TEXT - this.length);
    if (piece === '') return;
    if (data.startsWith(' ')) this.space = true;

    let before: string = this.gap || (this.space ? ' ' : '');
    if (before === '' && this.wordEdge && isWordCharacter(this.last) && isWordCharacter(piece)) before = ' ';
    if (before === '' && this.mayBeFootnote && /^[\d*†‡]/.test(piece) && isWordCharacter(this.last)) before = ' ';
    if (this.length === 0) before = '';

    if (this.inBox && this.boxes.length < MAX_LINKS) this.boxes.push(this.length + before.length);
    this.inBox = false;

    if (this.link) {
      if (this.link.at < 0) this.link.at = this.length + before.length;
      else this.link.pieces.push(before);
      this.link.pieces.push(piece);
    }
    this.pieces.push(before, piece);
    this.length += before.length + piece.length;
    this.last = piece.at(-1) ?? '';
    this.gap = '';
    this.gapDepth = Infinity;
    this.wordEdge = false;
    this.mayBeFootnote = false;
    this.space = data.endsWith(' ');
  }

  /** The words of a picture stand on their own, next to whatever is around it. */
  picture(alt: string): void {
    this.apart();
    this.write(alt);
    this.apart();
  }

  private apart(): void {
    if (this.gap === '') this.gap = '\t';
  }

  openLink(): void {
    this.closeLink();
    this.link = { href: '', at: -1, pieces: [] };
  }

  linkTo(href: string): void {
    if (this.link && this.link.href === '') this.link.href = href;
  }

  closeLink(): void {
    if (this.link) this.addLink(this.link.href, this.link.pieces.join(''), this.link.at);
    this.link = null;
  }

  addLink(rawHref: string, text: string, at = -1): void {
    const href = rawHref.trim();
    if (!href || href.length > MAX_HREF || this.links.length >= MAX_LINKS) return;
    this.links.push({
      href: tidy(href).replace(/\s+/g, ''),
      text: tidy(text).replace(/\s+/g, ' ').trim(),
      at: at < 0 ? this.length : at,
    });
  }

  startAgain(): void {
    this.closeLink();
    this.boundary('\n', 0);
  }

  finish(): EmailText {
    return { text: this.pieces.join(''), links: this.links, boxes: this.boxes };
  }
}

function isWordCharacter(text: string): boolean {
  return /^[\p{L}\p{N}]/u.test(text);
}

/** The same for an email that was sent as plain text: web addresses are taken out and become links. */
export function plainText(raw: string): EmailText {
  const lines: string[] = [];
  const links: EmailLink[] = [];
  let length = 0;
  let caption = ''; // the last words that no link has used yet

  const rawLines = tidy(String(raw ?? '').slice(0, MAX_TEXT * 2)).split(/\r\n|\r|\n/);
  const width = wrapWidth(rawLines);
  let lengthBefore = 0; // of the line before this one as it was sent, 0 for an empty one

  for (const rawLine of rawLines) {
    if (length >= MAX_TEXT) break;
    const isMore = lengthBefore > 0 && lines.length > 0 && continuesLine(rawLine, lengthBefore, width);
    lengthBefore = rawLine.trim().length;
    let line = '';
    let from = 0;
    const tidied = rawLine.replace(/^(?:\s*>)+/, '').replace(/[^\S\t]+/g, ' ');
    for (const found of tidied.matchAll(/<?\bhttps?:\/\/[^\s<>"')\]]+>?/gi)) {
      const words = tidied.slice(from, found.index);
      line += words;
      from = found.index + found[0].length;
      const text = words.replace(/[\s:([<|>-]+$/, '').replace(/^[\s)\]>|•*-]+/, '').trim() || caption;
      const href = found[0].replace(/^<|[>.,;:!?]+$/g, '');
      if (links.length < MAX_LINKS && href.length <= MAX_HREF) links.push({ href, text, at: length + line.trimEnd().length });
      caption = '';
    }
    line = (line + tidied.slice(from)).trim().slice(0, MAX_TEXT - length);
    if (line === '') continue;
    if (from === 0) caption = line;
    if (isMore) lines.push(`${lines.pop()} ${line}`);
    else lines.push(line);
    length += line.length + 1;
  }
  return { text: lines.join('\n'), links, boxes: [] };
}

/** Many mail programs break lines after 60 to 80 characters. How wide such a text is, or 0 for any other. */
function wrapWidth(lines: string[]): number {
  let widest = 0;
  for (const line of lines) {
    if (line.includes('://')) continue;
    if (line.length > 100) return 0;
    widest = Math.max(widest, line.trimEnd().length);
  }
  return widest >= 50 ? widest : 0;
}

/** Whether a line only starts here because its first word didn't fit on the line before. */
function continuesLine(line: string, lengthBefore: number, width: number): boolean {
  if (width === 0 || /^\s*(?:[-*•>|+=_#]|\d+[.)] |$)/.test(line)) return false;
  const firstWord = /^\s*(\S*)/.exec(line)?.[1] ?? '';
  return lengthBefore + 1 + firstWord.length > width;
}
