import type { DemoMailbox } from '../types.ts';
import { daysAgo } from './dates.ts';
import { callum, kit, mum } from './friends.ts';
import { newestFirst, put } from './html.ts';
import { ALEX } from './people.ts';
import * as shops from './shops.ts';

export function everyday(now: Date): DemoMailbox {
  return {
    id: 'home', email: ALEX.address, personName: ALEX.name, nickname: 'Home', color: 0,
    emails: newestFirst([
      put(now, 'callum-saturday', 6, 'new', callum),
      put(now, 'slab-two-for-one', 52, 'new', shops.pizza),
      put(now, 'mum-sunday', 203, 'new', mum),
      put(now, 'northway-everything', 260, 'new', shops.northway),
      put(now, 'tidewater-last-day', 320, 'new', shops.tidewater),
      put(now, 'tidewater-order', daysAgo(now, 1, '16:40'), 'read', shops.order),
      put(now, 'dentist', daysAgo(now, 2, '10:15'), 'read', shops.dentist),
      put(now, 'kettle-beans', daysAgo(now, 3, '07:30'), 'read', shops.kettle),
      put(now, 'kit-shoes', daysAgo(now, 4, '21:57'), 'read', kit),
      put(now, 'fern-windowsill', daysAgo(now, 6, '12:10'), 'read', shops.fern),
      put(now, 'harbour-canvas', daysAgo(now, 9, '09:00'), 'read', shops.harbourNew),
      put(now, 'harbour-boots', daysAgo(now, 24, '09:00'), 'read', shops.harbourOld),
    ]),
  };
}
