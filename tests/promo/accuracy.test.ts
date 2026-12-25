// The exam for the promo finder: made-up emails with the right answers written beside them.
//
//   npx vitest run tests/promo/accuracy.test.ts                 all of them
//   EXAM_SPLIT=a npx vitest run tests/promo/accuracy.test.ts    one half (a or b), so that the
//                                                               other half can stay unseen

import { describe, expect, it } from 'vitest';
import { readPromos } from '../../lib/promo/index.ts';
import { grade, half } from './samples/grade.ts';
import type { Grade, Miss } from './samples/grade.ts';
import { samples } from './samples/index.ts';
import type { Sample } from './samples/types.ts';

const split = process.env.EXAM_SPLIT || null;
if (split !== null && split !== 'a' && split !== 'b') throw new Error(`EXAM_SPLIT is "${split}". Use a or b, or leave it out.`);

const exam = split ? half(samples, split) : samples;
const marks = grade(exam, readPromos);

// Half the emails may only have half the mistakes, or both halves could pass and the whole fail.
const most = (mistakes: number) => (split ? Math.floor(mistakes / 2) : mistakes);
const limits = { sorted: 95, toPromos: most(2), missed: 5, invented: most(3), lastDays: 92 };

const wrongBox = marks.toPromos.length + marks.toInbox.length + marks.crashed.length;
const sorted = share(marks.total - wrongBox, marks.total);
const missed = share(marks.missed.length, marks.outOf.codes);
const lastDays = share(marks.outOf.lastDays - marks.lastDays.length, marks.outOf.lastDays);

// Not console.log: vitest can leave that out when every test passes, and the table is the point.
process.stdout.write(`\n${table(marks)}${misses(marks)}\n`);

describe('the promo finder', () => {
  it(`sorts at least ${limits.sorted}% of emails correctly`, () => expect(sorted).toBeGreaterThanOrEqual(limits.sorted));
  it(`sends at most ${limits.toPromos} inbox emails to Promos`, () => expect(marks.toPromos.length).toBeLessThanOrEqual(limits.toPromos));
  it(`misses at most ${limits.missed}% of codes`, () => expect(missed).toBeLessThanOrEqual(limits.missed));
  it(`invents at most ${limits.invented} codes`, () => expect(marks.invented.length).toBeLessThanOrEqual(limits.invented));
  it(`gets at least ${limits.lastDays}% of last days right`, () => expect(lastDays).toBeGreaterThanOrEqual(limits.lastDays));
  it('never crashes', () => expect(marks.crashed).toEqual([]));
});

describe('the exam itself', () => {
  it('uses every name once', () => expect(new Set(samples.map((sample) => sample.name)).size).toBe(samples.length));

  it('only has labels for what is really in the email', () => {
    const wrong = samples.flatMap((sample) => labelProblems(sample).map((problem) => `${sample.name}: ${problem}`));
    expect(wrong).toEqual([]);
  });
});

function labelProblems({ email, expect: label, traps = [] }: Sample): string[] {
  const html = email.html ?? '';
  // Read once with the tags (picture texts and links) and once without (codes split across tags).
  const printed = [email.subject, email.preview, email.text, html, html.replace(/<[^>]*>|&zwnj;|&shy;|&#8203;/g, '')]
    .join('\n')
    .replace(/\s+/g, '');
  const missing = [...label.codes, ...traps].filter((text) => !printed.includes(text.replace(/\s+/g, '')));
  const both = traps.filter((text) => label.codes.includes(text));
  const strays = [...Object.keys(label.headlines ?? {}), ...Object.keys(label.expiresOn ?? {})].filter((code) => !label.codes.includes(code));
  const tooEarly = Object.values(label.expiresOn ?? {}).filter((lastDay) => lastDay !== null && lastDay < email.receivedAt.slice(0, 10));
  return [
    ...missing.map((text) => `${text} is not in it`),
    ...both.map((text) => `${text} is both a code and a trap`),
    ...strays.map((code) => `${code} has a label but is not one of its codes`),
    ...tooEarly.map((lastDay) => `${lastDay} is before it arrived`),
  ];
}

/** Nothing to check counts as nothing right, so a finder that finds nothing can't score full marks. */
function share(part: number, whole: number): number {
  return whole ? (part / whole) * 100 : 0;
}

function table({ total, toPromos, toInbox, crashed, outOf, ms, ...wrong }: Grade): string {
  const promos = exam.filter((sample) => sample.expect.box === 'promos').length;
  const percent = (value: number) => `${value.toFixed(1)}%`;
  const wrongShare = (list: Miss[], whole: number) => percent(share(list.length, whole));
  const rows: string[][] = [
    ['Sorted correctly', `${total - wrongBox} of ${total}`, percent(sorted), `${limits.sorted}% or more`],
    ['Inbox emails sent to Promos', `${toPromos.length} of ${total - promos}`, '', `${limits.toPromos} at most`],
    ['Promos left in the inbox', `${toInbox.length} of ${promos}`, '', ''],
    ['Codes missed', `${wrong.missed.length} of ${outOf.codes}`, percent(missed), `${limits.missed}% at most`],
    ['Codes invented', `${wrong.invented.length}`, '', `${limits.invented} at most`],
    ['Wrong last days', `${wrong.lastDays.length} of ${outOf.lastDays}`, wrongShare(wrong.lastDays, outOf.lastDays), `${100 - limits.lastDays}% at most`],
    ['Wrong headlines', `${wrong.headlines.length} of ${outOf.headlines}`, wrongShare(wrong.headlines, outOf.headlines), ''],
    ['Wrong store names', `${wrong.stores.length} of ${outOf.stores}`, wrongShare(wrong.stores, outOf.stores), ''],
    ['Time per email', `${ms.average.toFixed(2)} ms`, '', ''],
    ['Slowest email', `${ms.slowest.toFixed(2)} ms`, '', ms.slowestName],
    ...(crashed.length ? [['Crashed', `${crashed.length} of ${total}`, '', '0 at most']] : []),
  ];
  const title = `Promo finder exam, ${split ? `half ${split}` : 'all'}: ${total} emails, ${promos} promos and ${total - promos} for the inbox`;
  return [title, '', ...rows.map(([what = '', count = '', part = '', limit = '']) => `  ${what.padEnd(30)}${count.padEnd(13)}${part.padEnd(9)}${limit}`.trimEnd())].join('\n');
}

function misses(marks: Grade): string {
  const lists: [string, Miss[]][] = [
    ['Inbox emails sent to Promos', marks.toPromos],
    ['Crashed', marks.crashed],
    ['Promos left in the inbox', marks.toInbox],
    ['Codes missed', marks.missed],
    ['Codes invented', marks.invented],
    ['Wrong last days', marks.lastDays],
    ['Wrong headlines', marks.headlines],
    ['Wrong store names', marks.stores],
  ];
  return lists
    .filter(([, list]) => list.length)
    .map(([title, list]) => `\n\n${title}\n${list.map(({ name, expected, got }) => `  ${name}\n    expected  ${expected}\n    came out  ${got}`).join('\n')}`)
    .join('');
}
