import { answerDiscord } from '@/lib/server/bot.ts';

export const maxDuration = 60; // the mailboxes can still be being checked after the answer has gone

/** What people press and type in Discord. Without `route`: this comes from Discord itself and not from a
 *  page of this site. Its signature is what counts. */
export const POST = answerDiscord;
