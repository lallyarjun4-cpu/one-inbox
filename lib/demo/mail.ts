// Placeholder until the real sample mail lands.
import type { DemoMailbox } from './types.ts';

export function demoMailboxes(now: Date): DemoMailbox[] {
  void now;
  return [
    {
      id: 'home', email: 'alex@outlook.example', personName: 'Alex Morgan', nickname: null, color: 0,
      emails: [
        { id: 'one', from: { name: 'Sam Okafor', address: 'sam@mail.example' }, subject: 'Saturday', html: '<p>Still on for Saturday?</p>', minutesAgo: 12, isRead: false },
        { id: 'two', from: { name: 'Northway Outdoor', address: 'news@northway-outdoor.example' }, subject: '20% off everything', html: '<p>Use code <b>NORTH20</b> for 20% off. Ends Sunday.</p><p>Unsubscribe</p>', minutesAgo: 90, isRead: false },
      ],
    },
  ];
}
