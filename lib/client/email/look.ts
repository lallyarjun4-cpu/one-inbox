// Two questions about an email, or about the older messages in it: is it a design made for a certain width,
// and does it have colours of its own?

import type { Facts } from './facts.ts';
import type { Rewritten } from './rewrite.ts';

export interface Look {
  design: boolean; // made smaller as a whole when there is less room. Anything else simply wraps
  own: boolean; // stays on white paper. Anything else follows the theme
}

const WIDE = 480; // px. Wider than any phone
const MANY_TAGS_IN = 'img,hr,col,colgroup,body';

/** `without`: a piece inside it that is looked at on its own. */
export function lookOf(part: Element, without: Element | null, { facts, rules, match }: Rewritten): Look {
  const isIn = (element: Element) => part.contains(element) && !without?.contains(element);
  const about = (selector: string) => match(selector)?.some(isIn) ?? true;

  const answers = rules.some((rule) => /(?:min|max)-(?:device-)?width\s*:\s*[1-9]/.test(rule.sometimes ?? '') && about(rule.selector));
  const design = answers || isMostlyWide(part, without, wideParts());
  if (design) return { design, own: true };

  const isOwn = (element: Element, { colour }: Facts) => (colour === 'own' || (colour === 'link' && !isLink(element))) && isIn(element);
  for (const [element, known] of facts) if (isOwn(element, known)) return { design, own: true };
  const own = rules.some((rule) => rule.facts.colour && !/\(max-width:0\)/.test(rule.sometimes ?? '') && (match(rule.selector)?.some((element) => isOwn(element, rule.facts)) ?? true));
  return { design, own };

  function wideParts(): Set<Element> {
    const wide = new Set<Element>();
    const add = (element: Element) => {
      if (isIn(element) && !element.matches(MANY_TAGS_IN) && !isList(element)) wide.add(element);
    };
    for (const [element, { width }] of facts) if (width !== null && width >= WIDE) add(element);
    for (const { selector, sometimes, facts: known } of rules) if (!sometimes && (known.width ?? 0) >= WIDE) match(selector)?.forEach(add);
    return wide;
  }
}

/** Whether more than half of the words stand in something with a fixed width. */
function isMostlyWide(part: Element, without: Element | null, wide: Set<Element>): boolean {
  if (!wide.size) return false;
  const count = (element: Element) => letters(element) - (without && element.contains(without) ? letters(without) : 0);
  let inWide = 0;
  for (const element of wide) if (!hasParentIn(element, wide)) inWide += count(element);
  return inWide * 2 >= count(part);
}

const letters = (element: Element) => (element.textContent ?? '').replace(/\s+/g, '').length;

function hasParentIn(element: Element, group: ReadonlySet<Element>): boolean {
  for (let one = element.parentElement; one; one = one.parentElement) if (group.has(one)) return true;
  return false;
}

/** Rows of figures, as copied from a spreadsheet. A layout has fewer columns, and tables in its tables. */
function isList(element: Element): boolean {
  if (element.nodeName !== 'TABLE' || element.querySelector('table')) return false;
  const rows = [...(element as HTMLTableElement).rows];
  return rows.length >= 3 && rows.filter((row) => row.cells.length >= 3).length * 2 > rows.length;
}

const isLink = (element: Element) => element.closest('a') !== null || element.querySelector('a') !== null || /hyperlink/i.test(element.className);
