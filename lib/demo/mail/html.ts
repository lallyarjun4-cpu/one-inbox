// The parts the sample emails are built from. Tables and inline styles, because that is what real
// email is made of: mail apps ignore almost everything else. Nothing is loaded from the internet, so
// every picture is drawn with coloured blocks.

import type { DemoEmail, DemoPerson } from '../types.ts';
import { clock, full } from './dates.ts';

export type Content = Omit<DemoEmail, 'id' | 'minutesAgo' | 'isRead'>;
/** Writes an email. `sent` is when it arrived, `now` is when the demo was opened. */
export type Write = (sent: Date, now: Date) => Content;

/** One email in a mailbox. */
export const put = (now: Date, id: string, minutesAgo: number, state: 'new' | 'read', write: Write): DemoEmail => ({
  id, ...write(new Date(now.getTime() - minutesAgo * 60_000), now), minutesAgo, isRead: state === 'read',
});

export const newestFirst = (emails: DemoEmail[]) => emails.sort((a, b) => a.minutesAgo - b.minutesAgo);

export const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif";
export const SERIF = "Georgia,'Times New Roman',serif";
export const BOOK = "'Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
export const GILL = "'Gill Sans','Gill Sans MT',Calibri,'Trebuchet MS',sans-serif";
export const ROUND = "'Avenir Next',Avenir,'Segoe UI',Helvetica,Arial,sans-serif";
export const MONO = "'Courier New',Courier,monospace";

const BARE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

export const table = (style: string, rows: string) => `<table ${BARE} width="100%" style="${style}">${rows}</table>`;
/** A table only as wide as what is in it, in the middle. */
export const snug = (style: string, rows: string) => `<table ${BARE} align="center" style="margin:0 auto;${style}">${rows}</table>`;
export const tr = (cells: string) => `<tr>${cells}</tr>`;
export const td = (style: string, inside = '') => `<td style="${style}">${inside}</td>`;
export const row = (style: string, inside = '') => tr(td(style, inside));
export const p = (words: string, style = '') => `<p style="margin:0 0 16px;${style}">${words}</p>`;
export const big = (words: string, size: number, style = '') => `<h1 style="margin:0 0 14px;font-size:${size}px;line-height:1.12;${style}">${words}</h1>`;
export const a = (to: string, words: string, ink: string) => `<a href="${to}" style="color:${ink}">${words}</a>`;
/** An empty shape. Everything drawn is made of these. */
export const block = (width: number, height: number, style: string) => `<div style="width:${width}px;height:${height}px;${style}"></div>`;

/** The whole email: a coloured page and one column down the middle that shrinks to fit a phone.
 *  `first` is the hidden line that an inbox shows after the subject. */
export const sheet = (look: { page: string; paper: string; ink: string; font: string; first: string; width?: number }, rows: string) =>
  `<div style="display:none;max-height:0;overflow:hidden">${look.first}</div>` +
  `<table ${BARE} width="100%" style="background:${look.page}"><tr><td align="center" style="padding:20px 10px">` +
  `<table ${BARE} width="100%" style="max-width:${look.width ?? 600}px;background:${look.paper};color:${look.ink};font-family:${look.font};font-size:16px;line-height:1.55;text-align:left">` +
  `${rows}</table></td></tr></table>`;

export const button = (to: string, label: string, back: string, ink: string, style = '', middle = true) =>
  `<table ${BARE} ${middle ? 'align="center" style="margin:0 auto"' : ''}><tr><td style="background:${back};${style}">` +
  `<a href="${to}" style="display:inline-block;padding:14px 28px;color:${ink};font-weight:bold;text-decoration:none">${label}</a></td></tr></table>`;

/** A row of coloured blocks, each with an equal share of the width. */
export const strip = (colours: string[], height: number) =>
  table('table-layout:fixed', tr(colours.map((c) => td(`height:${height}px;background:${c}`)).join('')));

/** Repeats a list, for checks, stripes and bulbs. */
export const times = <T>(count: number, list: T[]): T[] => Array.from({ length: count }, () => list).flat();

/** What on the left, how much or when on the right, as on a receipt. */
export const facts = (rows: [string, string][], line = '#dddddd', style = '') =>
  table(style, rows.map(([what, value]) => tr(
    td(`padding:9px 14px 9px 0;border-top:1px solid ${line};vertical-align:top`, what) +
    td(`padding:9px 0;border-top:1px solid ${line};vertical-align:top;text-align:right`, value))).join(''));

/** The bottom of every shop's email: why it came, who from, and how to stop it. */
export const smallPrint = (site: string, ink: string, style: string, why: string, who: string, stop = 'Unsubscribe', other = 'Email preferences') =>
  row(`padding:24px 28px;font-size:12px;line-height:1.65;color:${ink};${style}`,
    `${why}<br>${who}<br>${a(`${site}/unsubscribe`, stop, ink)} &nbsp;|&nbsp; ${a(`${site}/preferences`, other, ink)}`);

/** Letters from organisations: a name at the top, what they have to say, small print. */
export const notice = (look: { name: string; colour: string; first: string; head?: 'bar' | 'line' | 'card'; font?: string; page?: string }, inside: string, foot: string) => {
  const head = {
    bar: `background:${look.colour};color:#ffffff;padding:18px 28px;font-size:19px;font-weight:bold`,
    line: `color:${look.colour};padding:22px 0 14px;margin:0 28px;font-size:21px;font-weight:bold;border-bottom:2px solid ${look.colour}`,
    card: `border-top:6px solid ${look.colour};padding:22px 28px 0;font-size:17px;font-weight:bold;color:${look.colour}`,
  }[look.head ?? 'bar'];
  const plainHead = look.head === 'line' ? row('padding:0 28px', `<div style="${head.replace('margin:0 28px;', '')}">${look.name}</div>`) : row(head, look.name);
  return sheet({ page: look.page ?? '#f2f3f5', paper: '#ffffff', ink: '#24292f', font: look.font ?? SANS, first: look.first, width: 580 },
    plainHead + row('padding:24px 28px 12px', inside) +
    row('padding:14px 28px 24px;font-size:12px;line-height:1.6;color:#6b7280', foot));
};

const TYPED = 'font-family:Aptos,Calibri,Helvetica,sans-serif;font-size:12pt;color:#000000';
const escape = (words: string) => words.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Something a person typed, the way Outlook sends it: a div for every line, an empty one between paragraphs. */
export const typed = (words: string, style = TYPED) =>
  words.trim().split('\n').map((line) => `<div style="${style}">${escape(line.trim()) || '<br>'}</div>`).join('');

/** The earlier email under a reply. */
export const quoted = (from: DemoPerson, to: string, sent: Date, subject: string, words: string) =>
  '<br><hr style="display:inline-block;width:98%">' +
  `<div style="font-family:Calibri,sans-serif;font-size:11pt;color:#000000"><b>From:</b> ${from.name} &lt;${from.address}&gt;<br>` +
  `<b>Sent:</b> ${full(sent)} ${clock(sent)}<br><b>To:</b> ${to}<br><b>Subject:</b> ${escape(subject)}</div><br>${typed(words)}`;

/** £14, £8.75 */
export const money = (amount: number) => `£${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
