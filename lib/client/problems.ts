// What went wrong on the way back from Discord or Microsoft, in words.

import type { SignInProblem } from '../types.ts';

const WORDS: Record<SignInProblem, string> = {
  cancelled: 'Nothing was changed. You can try again whenever you like.',
  expired: 'That took too long, or it finished in another browser. Please try again.',
  'not-member': 'This inbox is only for members of our Discord server. Join the server first, then log in again.',
  'somebody-else': 'That link was made for another Discord account than the one this browser is logged in to. If that account is yours too, switch to it at discord.com in this browser, then press Add email again.',
  taken: 'That mailbox is already connected to somebody else’s inbox here. They have to disconnect it first.',
  approval: 'That work or school account needs its IT department to say yes first. Personal Outlook, Hotmail and Live accounts work straight away.',
  'no-mailbox': 'That Microsoft account has no Outlook mailbox, so there is nothing to show. Try another account.',
  setup: 'The site’s own keys for Discord or Microsoft no longer work. Whoever runs this site has to renew them.',
  discord: 'Something went wrong at Discord. Please try again in a minute.',
  microsoft: 'Something went wrong at Microsoft. Please try again in a minute.',
};

export function readProblem(value: string | null | undefined): SignInProblem | null {
  return value && Object.hasOwn(WORDS, value) ? (value as SignInProblem) : null;
}

export function problemWords(problem: SignInProblem): string {
  return WORDS[problem];
}
