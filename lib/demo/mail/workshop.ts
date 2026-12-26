import type { DemoMailbox } from '../types.ts';
import { daysAgo } from './dates.ts';
import { newestFirst, put } from './html.ts';
import { WORKSHOP } from './people.ts';
import * as shops from './shops.ts';
import { enquiry } from './work.ts';

export function workshop(now: Date): DemoMailbox {
  return {
    id: 'workshop', email: WORKSHOP.address, personName: WORKSHOP.name, nickname: 'Workshop', color: 2,
    emails: newestFirst([
      put(now, 'wing-chairs', 38, 'new', enquiry),
      put(now, 'webbing-trade-week', daysAgo(now, 1, '06:45'), 'new', shops.webbing),
      put(now, 'timber-invoice', daysAgo(now, 2, '14:22'), 'read', shops.invoice),
      // The same code as at home: one coupon, two mailboxes.
      put(now, 'kettle-beans-again', daysAgo(now, 3, '07:31'), 'read', shops.kettle),
      put(now, 'inkwell-cards', daysAgo(now, 5, '11:05'), 'read', shops.inkwell),
    ]),
  };
}
