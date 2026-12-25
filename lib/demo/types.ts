// The made-up mail behind /demo. It is also what the pretend Microsoft is filled with for tests.

export interface DemoPerson { name: string; address: string }

export interface DemoEmail {
  id: string; // short and unique across all mailboxes: 'northway-winter-sale'
  from: DemoPerson;
  to?: DemoPerson[]; // the mailbox itself when left out
  cc?: DemoPerson[];
  subject: string;
  html: string; // everything it needs is inside: no pictures, fonts or styles from the internet
  minutesAgo: number; // before the `now` given to demoMailboxes
  isRead: boolean;
  attachments?: { name: string; contentType: string; size: number }[];
}

export interface DemoMailbox {
  id: string;
  email: string; // always ends in .example
  personName: string;
  nickname: string | null;
  color: number; // 0 to 11
  emails: DemoEmail[]; // newest first
}
