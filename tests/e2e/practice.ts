// The whole thing in a browser, with a pretend Discord and Microsoft and made-up mail:
//
//   node tests/e2e/practice.ts           next dev
//   node tests/e2e/practice.ts --built   next start, after npm run build
//
// It prints two addresses: the Discord channel with the bot's buttons in it, and the website.
// Press "Sam Rowe" wherever it asks who you are.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import { startFakeDiscord, type Interaction } from '../fake-discord/index.ts';
import { startFakeMicrosoft } from '../fake-microsoft/index.ts';
import { channelPage } from './channel.ts';
import { mailboxes } from './mail.ts';

const PORT = Number(process.env.PORT ?? 3210);
const SITE = `http://localhost:${PORT}`;

const microsoft = await startFakeMicrosoft({ redirectUris: [`${SITE}/api/auth/microsoft/callback`] });
for (const mailbox of mailboxes()) microsoft.addMailbox(mailbox);
const discord = await startFakeDiscord({ redirectUris: [`${SITE}/api/auth/discord/callback`] });
const sam = discord.addPerson({ username: 'samrowe', name: 'Sam Rowe' });
discord.addPerson({ username: 'robin', name: 'Robin Hale' });

const built = process.argv.includes('--built');
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', built ? 'start' : 'dev', '-p', String(PORT)], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    APP_URL: SITE,
    APP_SECRET: 'only-for-practice-0123456789-0123456789',
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'pglite:memory',
    MICROSOFT_CLIENT_ID: microsoft.clientId,
    MICROSOFT_CLIENT_SECRET: microsoft.clientSecret,
    MICROSOFT_LOGIN_BASE: microsoft.origin,
    MICROSOFT_GRAPH_BASE: microsoft.origin,
    DISCORD_BOT_TOKEN: discord.botToken,
    DISCORD_CLIENT_SECRET: discord.clientSecret,
    DISCORD_BASE: discord.origin,
  },
});

/** Hands the site what somebody pressed or typed, and shows the answer, like Discord does. */
async function pass(interaction: Interaction): Promise<void> {
  const answer = await fetch(`${SITE}/api/discord`, { method: 'POST', headers: interaction.headers, body: interaction.body });
  if (!answer.ok) throw new Error(`The site answered ${answer.status}`);
  discord.show(interaction, await answer.json());
}

const channel = createServer(async (request, response) => {
  if (request.method === 'POST') {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const form = new URLSearchParams(Buffer.concat(chunks).toString());
    const on = discord.channel.find((shown) => shown.id === form.get('id'));
    try {
      await pass(discord.press(sam, on!, form.get('label') ?? ''));
    } catch (error) {
      return void response.writeHead(500, { 'content-type': 'text/plain' }).end(String(error));
    }
    return void response.writeHead(303, { location: '/' }).end();
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(channelPage(discord, sam));
});

for (let tries = 0; !(await fetch(`${SITE}/privacy`).catch(() => null))?.ok; tries++) {
  if (tries > 120) throw new Error('The site did not start');
  await pause(500);
}
await pass(discord.command(discord.owner, 'setup'));
await new Promise<void>((resolve) => channel.listen(PORT + 1, '127.0.0.1', resolve));
console.log(`\nDiscord channel: http://localhost:${PORT + 1}\nWebsite:         ${SITE}\n`);

const stop = () => {
  next.kill();
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
next.on('exit', () => process.exit(1));
