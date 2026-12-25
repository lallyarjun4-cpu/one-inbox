// Starts the pretend Microsoft on its own, filled with the demo mailboxes:
//   node tests/fake-microsoft/cli.ts --port 4400
// Tests in a browser can use the handle from types.ts through POST /__control, for example
//   { "do": "deliver", "args": ["alex@outlook.example", { ... }] }   which answers   { "result": "AAkA..." }
import { parseArgs } from 'node:util';
import { demoMailboxes } from '../../lib/demo/mail.ts';
import { REDIRECT_URI, startFakeMicrosoft } from './index.ts';
import type { FakeMailbox } from './types.ts';

const { values } = parseArgs({ options: { port: { type: 'string', default: '4400' } } });
const microsoft = await startFakeMicrosoft({ port: Number(values.port), redirectUris: [REDIRECT_URI, REDIRECT_URI.replace('localhost', '127.0.0.1')], control: true });

const now = new Date();
for (const { email, personName, emails } of demoMailboxes(now)) {
  const mailbox: FakeMailbox = {
    email, name: personName,
    kind: /@(outlook|hotmail|live|msn)\./i.test(email) ? 'personal' : 'work',
    emails: emails.map(({ from, to, cc, subject, html, minutesAgo, isRead, attachments }) => ({
      from, to, cc, subject, html, isRead, receivedAt: new Date(now.getTime() - minutesAgo * 60_000),
      // The demo only says how big a file is, so this makes one of that size.
      attachments: attachments?.map(({ name, contentType, size }) => ({ name, contentType, content: 'Made up. '.repeat(Math.ceil(size / 9)).slice(0, size) })),
    })),
  };
  microsoft.addMailbox(mailbox);
  console.log(`${email} (${mailbox.kind}, ${emails.length} emails)`);
}

console.log(`
MICROSOFT_LOGIN_BASE=${microsoft.origin}
MICROSOFT_GRAPH_BASE=${microsoft.origin}
MICROSOFT_CLIENT_ID=${microsoft.clientId}
MICROSOFT_CLIENT_SECRET=${microsoft.clientSecret}

Sends people back to ${REDIRECT_URI} (any port).`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void microsoft.close().then(() => process.exit(0)); });
