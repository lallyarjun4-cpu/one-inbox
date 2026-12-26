import type { DemoMailbox } from '../types.ts';
import { daysAgo } from './dates.ts';
import { newestFirst, put } from './html.ts';
import { ALEX } from './people.ts';
import * as shops from './shops.ts';

/** The old address that only shops still write to. It arrives when somebody presses "Add a mailbox". */
export function old(now: Date): DemoMailbox {
  return {
    id: 'old', email: 'alexm@hotmail.example', personName: ALEX.name, nickname: null, color: 1,
    emails: newestFirst([
      put(now, 'loaf-on-us', 95, 'new', shops.loaf),
      put(now, 'pinecone-code', daysAgo(now, 1, '10:00'), 'new', shops.toys),
      put(now, 'lantern-mondays', daysAgo(now, 3, '17:00'), 'read', shops.lantern),
      put(now, 'kettle-beans-old', daysAgo(now, 3, '07:33'), 'read', shops.kettle),
    ]),
  };
}
