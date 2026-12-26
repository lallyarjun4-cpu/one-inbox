// From what a stranger sent to a page that is safe to show: clean, tidy, fold, write.

import { filesById } from './address.ts';
import { findEarlier, foldEarlier } from './earlier.ts';
import { framePage } from './frame.ts';
import { linkAddresses } from './links.ts';
import { lookOf, type Look } from './look.ts';
import { purify } from './purify.ts';
import { rewrite } from './rewrite.ts';
import { cutLong } from './shorten.ts';
import type { Theme } from './theme.ts';

export interface Order {
  html: string;
  attachments: readonly { contentId: string | null; url: string }[];
  pictures: boolean; // from the internet
  whole: boolean; // however long it is
  here: string; // this site's address
  theme: Theme;
  key: string;
}

export interface Prepared {
  key: string;
  page: string; // for the frame's srcdoc
  heldBack: number; // pictures from the internet that were not loaded
  cut: 'end' | 'earlier' | null; // too long to show in one go: which part is missing, if any
}

export function prepare({ html, attachments, pictures, whole, here, theme, key }: Order): Prepared {
  // Without a single tag, the ends of the lines are all the formatting there is.
  const { text, isCut } = cutLong(/<[a-z!/]/i.test(html) ? html : `<div>${html.replace(/\r\n?|\n/g, '<br>')}</div>`, whole);
  const clean = purify(text);
  if (!clean) throw new Error('This browser cannot clean an email');
  const { body } = clean;
  const email = rewrite(body, clean.sheets, { files: filesById(attachments, here), here, allowed: pictures });
  linkAddresses(body, here);
  if (isOnlyWords(body)) body.setAttribute('data-oi-text', '');

  const earlier = findEarlier(body, (element) => email.facts.get(element)?.lineAbove ?? false);
  const folded = earlier && foldEarlier(earlier);
  const look = lookOf(body, folded?.fold ?? null, email);
  // Older messages often look nothing like the answer: two plain lines above a shop's whole newsletter.
  if (folded && !look.design) setLook(folded.inside, lookOf(folded.inside, null, email));
  setLook(body, look);

  const heldBack = pictures ? 0 : email.shown.internet.size;
  const endsFolded = folded?.fold.contains([...body.querySelectorAll('*')].at(-1)!);
  const cut = isCut ? (endsFolded ? 'earlier' : 'end') : null;
  return { key, cut, heldBack, page: framePage({ body, css: email.css, lang: clean.lang, pictures, files: email.shown.files, theme, key }) };
}

/** Puts everything in `outside` into one box that fit.ts can make smaller. */
function setLook(outside: HTMLElement, { design, own }: Look): void {
  const part = outside.ownerDocument.createElement('div');
  part.dataset.oiPart = design ? 'design' : 'plain';
  outside.dataset.oiLook = own ? 'own' : 'plain';
  while (outside.firstChild) part.append(outside.firstChild);
  outside.append(part);
}

/** Sent without any formatting, so spaces and empty lines are all the formatting there is. */
function isOnlyWords(body: HTMLElement): boolean {
  if (body.querySelector(':not(div,br,a)')) return false;
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if ((walker.currentNode as Text).data.includes('\n')) return false;
  return true;
}
