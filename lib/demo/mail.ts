// The made-up mail in the demo: three mailboxes of one made-up person, and one more that arrives when
// somebody presses "Add a mailbox". Every date in it is worked out from `now`.

import { club } from './mail/club.ts';
import { everyday } from './mail/everyday.ts';
import { old } from './mail/old.ts';
import { workshop } from './mail/workshop.ts';
import type { DemoMailbox } from './types.ts';

export function demoMailboxes(now: Date): DemoMailbox[] {
  return [everyday(now), workshop(now), club(now)];
}

/** Added one at a time. */
export function spareMailboxes(now: Date): DemoMailbox[] {
  return [old(now)];
}
