// What the rest of the viewer wants to know about a piece of an email's CSS.

import { toPx, type Declaration, type Rule } from './css.ts';
import { writeCss } from './css-words.ts';

export interface Facts {
  hides: boolean; // nobody can see what it is on
  shows: boolean; // makes something visible again, on some screens
  colour: 'own' | 'link' | null; // 'link': the usual blue, which says nothing on a link and a lot on other words
  lineAbove: boolean;
  width: number | null; // px, when it is fixed or has a limit
  height: number | null;
}

export const NO_FACTS: Facts = { hides: false, shows: false, colour: null, lineAbove: false, width: null, height: null };

export function factsOf(style: Declaration[]): Facts {
  const last = new Map(style.map((one) => [one.name, one]));
  const words = (name: string) => writeCss(last.get(name)?.value ?? []).trim().toLowerCase();
  const px = (name: string) => toPx(last.get(name)?.value ?? []);
  const nothing = (name: string) => px(name) === 0;
  const squeezed = /hidden|clip/.test(words('overflow') + words('overflow-y') + words('overflow-x')) && ['height', 'max-height', 'width', 'max-width'].some(nothing);
  const tones = style.map((one) => one.tone);
  return {
    hides: words('display') === 'none' || /hidden|collapse/.test(words('visibility')) || /^0(?:\.0*)?%?$/.test(words('opacity')) || squeezed,
    shows: (last.has('display') && words('display') !== 'none') || words('visibility') === 'visible',
    colour: tones.includes('own') ? 'own' : tones.includes('link') ? 'link' : null,
    lineAbove: ['border-top', 'border-width', 'border-top-width'].some((name) => /[1-9]/.test(words(name))),
    width: px('width') ?? px('max-width') ?? px('min-width'),
    height: px('height') ?? px('max-height'),
  };
}

export interface SheetRule extends Rule {
  sometimes: string | null; // '@media (max-width:600px)', when it only counts on some screens
  facts: Facts;
}

// Nobody is pointing at anything yet, and the browser never says which part of a word is meant.
const PASSING = /::?(?:hover|visited|active|link|any-link|focus(?:-within|-visible)?|target|before|after|first-line|first-letter|selection|marker|placeholder|-(?:webkit|moz|ms)-[a-z-]+)\b/gi;

export type Matcher = (selector: string) => readonly Element[] | null;

const MOST_LOOKUPS = 600; // Real emails need fewer than 100. A hostile one could ask for minutes of work

/** Finds what a rule is about, `body` included. Null: this email has asked for too much already. */
export function createMatcher(body: HTMLElement): Matcher {
  const known = new Map<string, readonly Element[]>();
  return (selector) => {
    const plain = selector.replace(PASSING, '').trim() || '*';
    let found = known.get(plain);
    if (!found) {
      if (known.size >= MOST_LOOKUPS) return null;
      try {
        const inside = [...body.querySelectorAll(plain)];
        found = body.matches(plain) ? [body, ...inside] : inside;
      } catch {
        found = []; // the browser won't use a rule it can't read either
      }
      known.set(plain, found);
    }
    return found;
  };
}
