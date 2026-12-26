// Answering an email. Outlook makes the draft, with the right people, subject and the quoted email in it.
// We put the person's words on top and send it.

import { setTimeout as pause } from 'node:timers/promises';
import { graph, idInPath, OutlookProblem, type Outlook } from './graph.ts';
import { Problem } from './http.ts';
import { escapeHtml, ownMessage } from './messages.ts';
import { storable } from './text.ts';

const LONGEST = 100_000;

export function readReply(body: Record<string, unknown>): { text: string; all: boolean } {
  const { text, all } = body;
  if (typeof text !== 'string') throw new Problem('bad-request', 'That request could not be read.');
  // Spaces and characters nobody can see don't make an answer.
  if (!/[^\s\p{Cf}\p{Cc}]/u.test(text)) throw new Problem('bad-request', 'Write something first.');
  if (text.length > LONGEST) throw new Problem('bad-request', `That is too long to send from here. ${LONGEST.toLocaleString('en-GB')} characters is the most.`);
  return { text: storable(text), all: all === true };
}

interface Draft {
  id: string;
  body?: { contentType?: string; content?: string };
}

export async function reply(userId: string, messageId: string, { text, all }: { text: string; all: boolean }): Promise<void> {
  const row = await ownMessage(userId, messageId);
  if (row.kind === 'own') throw new Problem('bad-request', 'This address can only receive emails, not send them.');
  const outlook = graph(row.account_id);
  // `once`: if we never hear back, a second try could leave a second draft, or send a second answer.
  const draft = await outlook.call<Draft>(`/me/messages/${idInPath(row.outlook_id)}/${all ? 'createReplyAll' : 'createReply'}`, {
    method: 'POST',
    once: true,
  });
  if (!draft?.id) throw new OutlookProblem(502);
  const path = `/me/messages/${idInPath(draft.id)}`;
  try {
    await outlook.call(path, { method: 'PATCH', body: { body: onTop(text, draft) }, prefer: 'return=minimal' });
  } catch (error) {
    await throwAway(outlook, path);
    throw error;
  }
  try {
    await outlook.call(`${path}/send`, { method: 'POST', once: true });
  } catch (error) {
    if (isUnclear(error) && (await wasSent(outlook, path))) return;
    await throwAway(outlook, path);
    throw error instanceof OutlookProblem ? inWords(error) : error;
  }
}

/** The person's words above the email they are answering. */
function onTop(text: string, draft: Draft): { contentType: string; content: string } {
  const quoted = draft.body?.content ?? '';
  const lines = text.replace(/\r\n?/g, '\n').trim();
  if (draft.body?.contentType?.toLowerCase() === 'text') {
    return { contentType: 'text', content: `${lines}\n\n${quoted}` };
  }
  // Two spaces in a row would become one in HTML.
  const words = escapeHtml(lines).replaceAll('  ', ' &nbsp;').replaceAll('\n', '<br>');
  const answer = `<div style="font-family:Aptos,Calibri,Arial,sans-serif;font-size:12pt">${words}</div><br>`;
  const start = /<body\b[^>]*>/i.exec(quoted);
  if (!start) return { contentType: 'html', content: answer + quoted };
  const end = start.index + start[0].length;
  return { contentType: 'html', content: quoted.slice(0, end) + answer + quoted.slice(end) };
}

const isUnclear = (error: unknown) => error instanceof OutlookProblem && (error.status === 0 || error.status >= 500);

/** Outlook didn't say whether it went out. A sent email is no longer a draft. */
async function wasSent(outlook: Outlook, path: string): Promise<boolean> {
  await pause(1000);
  const email = await outlook.call<{ isDraft?: boolean }>(`${path}?$select=isDraft`).catch(() => null);
  if (email) return email.isDraft === false;
  // Still no word. Trying to throw it away could throw away the only copy of something that was sent.
  throw new Problem('microsoft', 'Outlook did not say whether your reply was sent. Look in Sent Items before you send it again.');
}

async function throwAway(outlook: Outlook, path: string): Promise<void> {
  // If this fails too, the draft stays in Drafts. That is no reason to hide what went wrong before it.
  await outlook.call(path, { method: 'DELETE' }).catch(() => undefined);
}

function inWords(error: OutlookProblem): Problem {
  const named = (word: RegExp) => error.reasons.some((reason) => word.test(reason));
  if (named(/recipient/i)) return new Problem('microsoft', 'Outlook could not send this, because the address to reply to is not a real one.');
  if (named(/quota|limit/i)) return new Problem('microsoft', 'Outlook is not sending more emails from this mailbox today. Try again tomorrow.');
  if (named(/SendAsDenied|MessageSubmissionBlocked|Suspend/i)) return new Problem('microsoft', 'Microsoft has stopped this mailbox from sending. Sign in at outlook.com to see why.');
  return error;
}
