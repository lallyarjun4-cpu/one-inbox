// Turns the web and email addresses that stand between ordinary words into links.

import { safeLink } from './address.ts';

export interface Found {
  start: number;
  end: number;
  href: string;
}

// Lengths are limited all over this file. A stranger could otherwise send one long row of letters or
// brackets that takes minutes to look through.
const ADDRESS = /(?:https?:\/\/|\bwww\.)[^\s<>"“”«»]{1,2000}|(?<![\w.+-])[\w.+-]{1,64}@[a-z\d-]{1,63}(?:\.[a-z\d-]{1,63}){1,6}/gi;

export function findAddresses(text: string, here: string): Found[] {
  if (!/@|:\/\/|www\./i.test(text)) return [];
  const found: Found[] = [];
  for (const match of text.matchAll(ADDRESS)) {
    const words = withoutEnd(match[0]);
    const isMail = !/^(?:https?:|www\.)/i.test(words);
    const href = safeLink(isMail ? `mailto:${words}` : words, here);
    if (href && /[^.]\.[^.]|localhost/.test(words)) found.push({ start: match.index, end: match.index + words.length, href });
  }
  return found;
}

/** "See https://shop.example/sale (or not)." The full stop and the bracket belong to the sentence. */
function withoutEnd(words: string): string {
  let spare = words.split(')').length - words.split('(').length; // brackets that close nothing in here
  let end = words.length;
  while (end > 0 && '.,;:!?\'’"*_)]}|…'.includes(words[end - 1]!)) {
    if (words[end - 1] === ')' && spare-- <= 0) break;
    end--;
  }
  return words.slice(0, end);
}

export function linkAddresses(body: HTMLElement, here: string): void {
  const page = body.ownerDocument;
  const walker = page.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (/@|:\/\/|www\./i.test(text.data) && !text.parentElement?.closest('a')) texts.push(text);
  }
  for (const text of texts) {
    const pieces: (string | Element)[] = [];
    let done = 0;
    for (const { start, end, href } of findAddresses(text.data, here)) {
      const link = page.createElement('a');
      makeLink(link, href);
      link.dataset.oiFound = '';
      link.textContent = text.data.slice(start, end);
      pieces.push(text.data.slice(done, start), link);
      done = end;
    }
    if (pieces.length) text.replaceWith(...pieces, text.data.slice(done));
  }
}

/** A new tab that can't reach back into this one and isn't told where the person came from. */
export function makeLink(link: Element, href: string): void {
  link.setAttribute('href', href);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  link.setAttribute('title', href);
}
