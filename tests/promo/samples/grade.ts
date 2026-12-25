// Marks a promo finder against the labels. Kept apart from the test so that the marking itself can
// be checked with a finder whose answers are known.

import type { EmailInput, PromoResult } from '../../../lib/promo/types.ts';
import type { Sample } from './types.ts';

export interface Miss {
  name: string; // of the sample
  expected: string;
  got: string;
}

export interface Grade {
  total: number;
  toPromos: Miss[]; // belongs in the inbox and was sent to Promos: the worst mistake
  toInbox: Miss[];
  crashed: Miss[];
  missed: Miss[]; // one for each code
  invented: Miss[]; // one for each code
  lastDays: Miss[];
  headlines: Miss[];
  stores: Miss[];
  outOf: { codes: number; lastDays: number; headlines: number; stores: number };
  ms: { average: number; slowest: number; slowestName: string };
}

export function grade(samples: Sample[], finder: (email: EmailInput) => PromoResult): Grade {
  const marks: Grade = {
    total: samples.length,
    toPromos: [],
    toInbox: [],
    crashed: [],
    missed: [],
    invented: [],
    lastDays: [],
    headlines: [],
    stores: [],
    outOf: { codes: 0, lastDays: 0, headlines: 0, stores: 0 },
    ms: { average: 0, slowest: 0, slowestName: '' },
  };
  let spent = 0;

  for (const { name, email, expect } of samples) {
    let result: PromoResult | null = null;
    const start = performance.now();
    try {
      result = finder(email);
    } catch (error) {
      marks.crashed.push({ name, expected: expect.box, got: String(error) });
    }
    const took = performance.now() - start;
    spent += took;
    if (took > marks.ms.slowest) marks.ms = { ...marks.ms, slowest: took, slowestName: name };

    if (result && result.box !== expect.box) {
      const list = expect.box === 'inbox' ? marks.toPromos : marks.toInbox;
      list.push({ name, expected: expect.box, got: result.why ? `${result.box}: ${result.why}` : result.box });
    }

    const found = (result?.offers ?? []).flatMap((offer) => (offer.code === null ? [] : [{ ...offer, code: offer.code }]));
    const wanted = expect.codes.join(', ') || 'no codes';
    const came = found.map((offer) => offer.code).join(', ') || 'no codes';

    // The same code twice would show up twice on the screen, so the second one counts as invented.
    found.forEach((offer, i) => {
      const twice = found.findIndex((other) => same(other.code, offer.code)) < i;
      if (twice || !expect.codes.some((code) => same(code, offer.code)))
        marks.invented.push({ name, expected: wanted, got: `${offer.code}${twice ? ' a second time' : ''} (${offer.headline})` });
    });

    for (const code of expect.codes) {
      marks.outOf.codes++;
      const offer = found.find((candidate) => same(candidate.code, code));
      if (!offer) {
        // Its last day and headline are not marked as well: one mistake counts once.
        marks.missed.push({ name, expected: code, got: result ? came : 'it crashed' });
        continue;
      }
      const lastDay = expect.expiresOn?.[code];
      if (lastDay !== undefined) {
        marks.outOf.lastDays++;
        if (offer.expiresOn !== lastDay)
          marks.lastDays.push({ name, expected: `${code} ${lastDay ?? 'no last day'}, arrived ${day(email.receivedAt)}`, got: offer.expiresOn ?? 'no last day' });
      }
      const mustSay = expect.headlines?.[code];
      if (mustSay) {
        marks.outOf.headlines++;
        if (offer.headline.length > 60 || !mustSay.every((part) => says(offer.headline, part)))
          marks.headlines.push({ name, expected: `${code} with ${mustSay.join(' and ')}, 60 characters at most`, got: offer.headline });
      }
    }

    if (expect.store && result) {
      marks.outOf.stores++;
      if (letters(result.store) !== letters(expect.store))
        marks.stores.push({ name, expected: expect.store, got: result.store });
    }
  }

  marks.ms.average = spent / Math.max(1, samples.length);
  return marks;
}

/** Half of the samples with every kind shared out evenly, so the other half can stay unseen. */
export function half(samples: Sample[], which: 'a' | 'b'): Sample[] {
  const kind = ({ email, expect, traps }: Sample) => `${expect.box} ${expect.codes.length > 0} ${!!traps} ${!!email.html}`;
  return samples
    .toSorted((one, other) => kind(one).localeCompare(kind(other)))
    .filter((_, i) => i % 2 === (which === 'a' ? 0 : 1));
}

/** Codes must match as printed, upper and lower case included. Spaces inside a long number do not matter. */
const same = (one: string, other: string) => one.replace(/\s+/g, '') === other.replace(/\s+/g, '');

const letters = (name: string) => name.toLowerCase().replaceAll('&', 'and').replace(/[^a-z0-9]/g, '');

/** Is the part in the headline? £5 is not in "£50 off", and £10.00 is the same as £10. */
function says(headline: string, part: string): boolean {
  const plain = (text: string) =>
    text.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/(\d)\.00\b/g, '$1').replace(/[\s-]+/g, ' ').replaceAll(' %', '%');
  const line = plain(headline);
  const word = plain(part);
  for (let at = line.indexOf(word); at >= 0; at = line.indexOf(word, at + 1)) {
    const before = line.slice(0, at);
    const after = line.slice(at + word.length);
    const cutsNumber = (/^\d/.test(word) && /\d[.,]?$/.test(before)) || (/\d$/.test(word) && /^[.,]?\d/.test(after));
    if (!cutsNumber) return true;
  }
  return false;
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
