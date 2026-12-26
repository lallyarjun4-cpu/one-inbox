// Kelderby Paddlers, a canoe club with a boathouse, a kettle and a goose.

import type { DemoMailbox } from '../types.ts';
import { daysAgo, next, plus, short, SUN } from './dates.ts';
import { newestFirst, put, table, td, tr, typed, type Write } from './html.ts';
import { PADDLERS, STEPH } from './people.ts';
import { paddle } from './shops.ts';

const rota: Write = (sent) => {
  const first = next(sent, SUN, 2);
  const rows = [
    ['', 'Safety boat', 'Kettle', 'Goose'],
    [short(first), 'Winston', 'Hilary', 'Alex'],
    [short(plus(first, 7)), 'Alex', 'Barry', 'Steph'],
    [short(plus(first, 14)), 'Hilary', 'Tomasz (new!)', 'Winston'],
    [short(plus(first, 21)), 'Steph', 'Alex', 'Hilary'],
  ];
  const cell = 'border:1px solid #bfbfbf;padding:6px 10px;font-family:Aptos,Calibri,sans-serif;font-size:11pt;text-align:left';
  return {
    from: STEPH, to: [PADDLERS], subject: 'Rota for the next four Sundays, please check your name',
    html: typed(`
Hi all

Rota's below. If you can't do yours, swap with somebody and THEN tell me, in that order please.`) + '<br>' +
      table('border-collapse:collapse;max-width:440px', rows.map((cells, i) => tr(cells.map((words, j) => td(`${cell}${i === 0 || j === 0 ? ';font-weight:bold' : ''}`, words)).join(''))).join('')) + '<br>' +
      typed(`
Goose duty means standing between the goose and the children until everybody is on the water. Take the big paddle. Barry is excused after last time.

Steph`),
  };
};

export function club(now: Date): DemoMailbox {
  return {
    id: 'club', email: 'alex@kelderbypaddlers.example', personName: 'Alex Morgan', nickname: 'Canoe club', color: 3,
    emails: newestFirst([
      put(now, 'club-rota', 297, 'new', rota),
      put(now, 'paddle-dry-bags', daysAgo(now, 2, '18:30'), 'new', paddle),
    ]),
  };
}
