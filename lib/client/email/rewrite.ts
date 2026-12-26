// The second pass over an email, with our own rules for what DOMPurify left: which links work, which
// pictures load, what the styles may do. Every address in an email goes through address.ts in here.

import { safeLink, whereIsPicture } from './address.ts';
import { toneOf } from './colours.ts';
import { readSheet, readStyle, rulesIn, toPx, writeSheet, writeStyle, type Block } from './css.ts';
import { readCss } from './css-words.ts';
import { createMatcher, factsOf, NO_FACTS, type Facts, type Matcher, type SheetRule } from './facts.ts';
import { makeLink } from './links.ts';
import { createBoxMaker, settlePicture, type PictureRules, type Shown, type Size } from './pictures.ts';

export interface Rewritten {
  css: string; // the email's <style> tags
  rules: SheetRule[];
  facts: Map<Element, Facts>; // from style="..." and the old attributes
  match: Matcher;
  shown: Shown;
}

const MOST_CSS = 400_000; // characters. Real emails stay under 100,000
const MOST_RULES = 3000;

export function rewrite(body: HTMLElement, sheets: string[], pictures: PictureRules): Rewritten {
  const shown: Shown = { internet: new Set(), files: new Set() };
  /** Calls `found` when it is on the internet, whether it may be loaded or not. */
  const ask = (address: string, found: (url: string) => void): string | null => {
    const picture = whereIsPicture(address, pictures.files, pictures.here);
    if (picture.from === 'nowhere') return null;
    if (picture.from === 'internet') found(picture.url);
    else shown.files.add(picture.url);
    return picture.from === 'email' || pictures.allowed ? picture.url : null;
  };

  const behind: { url: string; selector: string }[] = [];
  let left = MOST_CSS;
  const everything = sheets.flatMap((sheet): Block[] => {
    const css = sheet.slice(0, left);
    left -= css.length;
    return readSheet(css, (address, selector) => ask(address, (url) => behind.push({ url, selector: selector! })));
  });
  const blocks = firstRules(everything, { left: MOST_RULES });
  const rules = rulesIn(blocks).map((rule) => ({ ...rule, facts: factsOf(rule.style) }));
  const match = createMatcher(body);

  // Emails say the same thing on every line, so each different style="..." is only read once.
  const read = new Map<string, { css: string; facts: Facts; internet: string[] }>();
  const readOnce = (css: string) => {
    let known = read.get(css);
    if (!known) {
      const internet: string[] = [];
      const style = readStyle(css, (address) => ask(address, (url) => internet.push(url)));
      known = { css: writeStyle(style), facts: factsOf(style), internet };
      read.set(css, known);
    }
    return known;
  };

  const facts = new Map<Element, Facts>();
  const images: Element[] = [];
  const links: Element[] = [];
  const backgrounds: { element: Element; url: string }[] = [];
  for (const element of [body, ...body.querySelectorAll('*')]) {
    const css = [oldColours(element), element.getAttribute('style')].filter(Boolean).join(';'); // the later one wins
    if (css) {
      const style = readOnce(css);
      element.setAttribute('style', style.css);
      facts.set(element, style.facts);
      for (const url of style.internet) backgrounds.push({ element, url });
    }
    const picture = element.getAttribute('background');
    if (picture !== null) {
      const url = ask(picture, (found) => backgrounds.push({ element, url: found }));
      if (url) element.setAttribute('background', url);
      else element.removeAttribute('background');
      if (url) addFacts(facts, element, { colour: 'own' });
    }
    const paper = element.getAttribute('bgcolor');
    if (paper !== null) {
      const tone = toneOf(paper);
      if (tone === 'none' || !paper.trim()) {
        element.removeAttribute('bgcolor');
      } else if (tone === 'paper') {
        // Has to give way in the dark theme like the ones in styles do, see frame.ts.
        element.removeAttribute('bgcolor');
        element.setAttribute('data-oi-paper', '');
      } else {
        addFacts(facts, element, { colour: 'own' });
      }
    }
    const width = element.getAttribute('width');
    if (width && /^\s*\d+(?:px)?\s*$/i.test(width)) addFacts(facts, element, { width: parseInt(width, 10) }, true);
    if (element.nodeName !== 'MAP') element.removeAttribute('name');
    if (element.nodeName === 'IMG') images.push(element);
    if (element.nodeName === 'A' || element.nodeName === 'AREA') links.push(element);
  }

  for (const link of links) settleLink(link, pictures.here);
  const hidden = whatIsHidden(body, facts, rules, match);
  const inHidden = (element: Element) => hidden.size > 0 && within(element, hidden);
  const box = createBoxMaker();
  for (const img of images) {
    const size = sizeOf(img, facts.get(img) ?? NO_FACTS);
    const speck = (size.width ?? 99) <= 2 && (size.height ?? 99) <= 2;
    settlePicture(img, speck || size.width === 0 || size.height === 0 || inHidden(img), size, pictures, shown, box);
  }
  for (const { element, url } of backgrounds) if (!inHidden(element)) shown.internet.add(url);
  for (const { url, selector } of behind) if (!shown.internet.has(url) && match(selector)?.length !== 0) shown.internet.add(url);

  return { css: writeSheet(blocks), rules, facts, match, shown };
}

function firstRules(blocks: Block[], room: { left: number }): Block[] {
  return blocks.flatMap((block): Block[] => {
    if (room.left <= 0) return [];
    if ('condition' in block) return [{ ...block, blocks: firstRules(block.blocks, room) }];
    room.left--;
    return [block];
  });
}

/** <font color> and <body text>, as CSS. */
function oldColours(element: Element): string {
  const colour = element.nodeName === 'BODY' ? element.getAttribute('text') : element.nodeName === 'FONT' ? element.getAttribute('color') : null;
  element.removeAttribute('text');
  element.removeAttribute('color');
  if (!colour) return '';
  return `color:${/^[\da-f]{3}(?:[\da-f]{3})?$/i.test(colour) ? `#${colour}` : colour.replace(/[;{}]/g, '')}`;
}

function addFacts(facts: Map<Element, Facts>, element: Element, more: Partial<Facts>, weaker = false): void {
  const known = facts.get(element);
  if (weaker && known?.width != null) return;
  facts.set(element, { ...(known ?? NO_FACTS), ...more });
}

function settleLink(link: Element, here: string): void {
  const href = safeLink(link.getAttribute('href') ?? '', here);
  if (href) {
    makeLink(link, href);
  } else if (link.nodeName === 'AREA') {
    link.remove();
  } else {
    // Just the words. It mustn't go on looking like something to press.
    const words = link.ownerDocument.createElement('span');
    while (link.firstChild) words.append(link.firstChild);
    link.replaceWith(words);
  }
}

function sizeOf(img: Element, facts: Facts): Size {
  const number = (name: string) => {
    const [part, more] = readCss(img.getAttribute(name)?.trim() ?? '');
    return part && !more && part.unit !== '%' && part.kind === 'number' ? (toPx([{ ...part, unit: part.unit || 'px' }]) ?? null) : null;
  };
  return { width: facts.width ?? number('width'), height: facts.height ?? number('height') };
}

/** Hidden on every screen. Shops hide the phone's version of a banner on computers, and the other way round. */
function whatIsHidden(body: HTMLElement, facts: Map<Element, Facts>, rules: SheetRule[], match: Matcher): Set<Element> {
  const hidden = new Set<Element>(body.querySelectorAll('[hidden]'));
  for (const [element, { hides }] of facts) if (hides) hidden.add(element);
  for (const rule of rules) if (rule.facts.hides && !rule.sometimes) for (const element of match(rule.selector) ?? []) hidden.add(element);
  if (hidden.size) for (const rule of rules) if (rule.facts.shows && rule.sometimes) for (const element of match(rule.selector) ?? []) hidden.delete(element);
  return hidden;
}

function within(element: Element, group: ReadonlySet<Element>): boolean {
  for (let one: Element | null = element; one; one = one.parentElement) if (group.has(one)) return true;
  return false;
}
