import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Me } from '../../lib/types.ts';
import { graph, idInPath, OutlookProblem, type Outlook } from '../../lib/server/graph.ts';
import { ALEX, interfere, leaveAlone, letters, SAM } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;
let outlook: Outlook;
let other: Server | null = null;

beforeEach(async () => {
  world = await startWorld([{ email: ALEX, name: 'Alex Morgan', emails: letters(30) }, { email: SAM, name: 'Sam Rivers', emails: letters(2) }]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  outlook = graph((await alex.get<Me>('/api/me?today=2026-11-20')).body.accounts[0]!.id);
  world.microsoft.requests.length = 0;
});
afterEach(async () => {
  leaveAlone();
  vi.restoreAllMocks();
  other?.close();
  other = null;
  await world.close();
});

const INBOX = '/me/mailFolders/inbox?$select=totalItemCount';
const ids = () => world.microsoft.list(ALEX).map(({ id }) => id);
const one = (id: string) => ({ method: 'GET' as const, path: `/me/messages/${idInPath(id)}?$select=id,subject` });
const statuses = () => world.microsoft.requests.filter(({ path }) => path.startsWith('/v1.0')).map(({ status }) => status);

test('a token that has just run out is renewed once', async () => {
  world.microsoft.expireAccessTokens(ALEX);
  expect(await outlook.call(INBOX)).toMatchObject({ totalItemCount: 30 });
  expect(statuses()).toEqual([401, 200]);
});

test('a token that is refused even when new ends in a question to the person, not in a loop', async () => {
  let asked = 0;
  interfere(async (url, _, answer) => (url.includes('/v1.0/') ? (asked++, Response.json({ error: { code: 'InvalidAuthenticationToken' } }, { status: 401 })) : answer()));
  await expect(outlook.call(INBOX)).rejects.toMatchObject({ code: 'reconnect', message: 'Microsoft wants you to sign in to this mailbox again.' });
  expect(asked).toBe(2);
});

test('never more than four at once, whoever asks', async () => {
  world.microsoft.setDelay(30);
  const answers = await Promise.all([
    ...Array.from({ length: 9 }, () => outlook.call(INBOX)),
    outlook.batch(ids().slice(0, 12).map(one)),
    ...Array.from({ length: 5 }, () => outlook.call(INBOX)),
    outlook.batch(ids().slice(12, 14).map(one)),
  ]);
  expect(answers).toHaveLength(16);
  expect(statuses().every((status) => status === 200)).toBe(true);
  expect(world.microsoft.busiest(ALEX)).toBe(4);
});

test('when Outlook asks for a pause, everything for that mailbox waits', async () => {
  world.microsoft.fail(ALEX, { times: 1, status: 429, retryAfter: 1 });
  const started = Date.now();
  const first = outlook.call(INBOX);
  await vi.waitFor(() => expect(statuses()).toEqual([429]));
  await Promise.all([first, outlook.call(INBOX), outlook.call(INBOX)]);
  expect(Date.now() - started).toBeGreaterThanOrEqual(990);
  expect(statuses()).toEqual([429, 200, 200, 200]);
});

test('a pause that is too long is not waited for, and nobody asks again meanwhile', async () => {
  world.microsoft.fail(ALEX, { times: 1, status: 503, retryAfter: 300 });
  const problem = await outlook.call(INBOX).catch((error) => error);
  expect(problem).toBeInstanceOf(OutlookProblem);
  expect(problem).toMatchObject({ code: 'busy', status: 503, wait: 300_000, message: 'Outlook asked us to slow down. Try again in a minute.' });
  await expect(outlook.call(INBOX)).rejects.toMatchObject({ code: 'busy' });
  await expect(outlook.batch([one(ids()[0]!)])).rejects.toMatchObject({ code: 'busy' });
  expect(statuses()).toEqual([503]);
});

test('waiting for a turn ends too', async () => {
  world.microsoft.setDelay(700);
  const busy = Array.from({ length: 4 }, () => outlook.call(INBOX));
  const started = Date.now();
  await expect(outlook.call(INBOX, { until: Date.now() + 100 })).rejects.toMatchObject({ code: 'microsoft', status: 0 });
  expect(Date.now() - started).toBeLessThan(500);
  await Promise.all(busy);
  world.microsoft.setDelay(0);
  expect(await outlook.call(INBOX)).toMatchObject({ totalItemCount: 30 });
});

test('an answer that takes too long is given up', async () => {
  world.microsoft.setDelay(3000);
  const started = Date.now();
  await expect(outlook.call(INBOX, { until: Date.now() + 300 })).rejects.toMatchObject({ code: 'microsoft', message: 'Outlook could not be reached. Try again in a minute.' });
  expect(Date.now() - started).toBeLessThan(1500);
});

test('a hiccup is tried once more, but not for what must not happen twice', async () => {
  world.microsoft.fail(ALEX, { times: 1, status: 502 });
  expect(await outlook.call(INBOX)).toMatchObject({ totalItemCount: 30 });
  world.microsoft.fail(ALEX, { times: 1, status: 502 });
  await expect(outlook.call(INBOX, { once: true })).rejects.toMatchObject({ status: 502 });
  world.microsoft.fail(ALEX, { times: 1, status: 503, retryAfter: 1 });
  await expect(outlook.call(INBOX, { once: true })).rejects.toMatchObject({ status: 503 });
  // "Too many" means nothing was done, so there it is safe.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  world.microsoft.fail(ALEX, { times: 1, status: 429, retryAfter: 1 });
  expect(await outlook.call(INBOX, { once: true })).toMatchObject({ totalItemCount: 30 });
  expect(statuses()).toEqual([502, 200, 502, 503, 429, 200]);
});

test('a batch gives every answer to the right question, and only asks again for what failed', async () => {
  const wanted = ids().slice(0, 6);
  const missing = wanted[2]!.replace(/.{6}$/, 'AAAAA=');
  world.microsoft.fail(ALEX, { times: 2, status: 429, retryAfter: 1 });
  const answers = await outlook.batch([wanted[0]!, wanted[1]!, missing, wanted[3]!, wanted[4]!].map(one));
  expect(answers.map(({ value }) => value?.subject)).toEqual(['Letter 1', 'Letter 2', undefined, 'Letter 4', 'Letter 5']);
  expect(answers[2]!.problem).toMatchObject({ code: 'not-found', status: 404 });
  expect(world.microsoft.requests.filter(({ path }) => path.startsWith('/v1.0/me/messages'))).toHaveLength(7);
  expect(world.microsoft.requests.filter(({ path }) => path.endsWith('$batch'))).toHaveLength(2);
});

test('a batch renews its token too, and does not forget what went through', async () => {
  world.microsoft.expireAccessTokens(ALEX);
  expect((await outlook.batch([one(ids()[0]!)]))[0]).toMatchObject({ value: { subject: 'Letter 1' }, problem: null });

  // Only one of the two goes through, and then Outlook can't be reached at all.
  let batches = 0;
  interfere(async (url, init, answer) => {
    if (!url.endsWith('$batch')) return answer();
    if (++batches > 1) throw new TypeError('fetch failed');
    const [first, second] = JSON.parse(String(init!.body)).requests;
    return Response.json({ responses: [{ id: second.id, status: 500, body: {} }, { id: first.id, status: 200, body: { subject: 'Letter 1' } }] });
  });
  const [first, second] = await outlook.batch(ids().slice(0, 2).map(one));
  expect(first).toMatchObject({ value: { subject: 'Letter 1' }, problem: null });
  expect(second).toMatchObject({ problem: { status: 500 } });
});

test('one that a batch leaves out is asked for again', async () => {
  let batches = 0;
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!url.endsWith('$batch') || batches++) return response;
    const { responses } = await response.json();
    return Response.json({ responses: responses.slice(1) });
  });
  const answers = await outlook.batch(ids().slice(0, 3).map(one));
  expect(answers.map(({ value }) => value?.subject)).toEqual(['Letter 1', 'Letter 2', 'Letter 3']);
});

test('the key to the mailbox only ever goes to Microsoft', async () => {
  const visits: string[] = [];
  other = createServer((request, response) => {
    visits.push(String(request.headers.authorization));
    response.end('{}');
  });
  await new Promise<void>((resolve) => other!.listen(0, '127.0.0.1', resolve));
  const elsewhere = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
  for (const link of [`${elsewhere}/v1.0/me/messages`, 'https://graph.microsoft.com.elsewhere.example/v1.0/me', `${world.microsoft.origin}@elsewhere.example/v1.0/me`, `${world.microsoft.origin}/beta/me`, 'nonsense']) {
    await expect(outlook.call(link)).rejects.toMatchObject({ status: 410 });
  }
  // Sent on to somewhere else by Microsoft's own address: not followed either.
  interfere((url, init) => {
    const target = new URL(url).pathname.startsWith('/v1.0') ? 'redirect' : 'other';
    return target === 'redirect' ? redirecting(init!, elsewhere) : Promise.resolve(Response.json({}));
  });
  await expect(outlook.call(INBOX, { until: Date.now() + 500 })).rejects.toMatchObject({ status: 0 });
  expect(visits).toEqual([]);
});

/** The real fetch, against a server that sends everybody on to `to`. */
async function redirecting(init: RequestInit, to: string): Promise<Response> {
  const server = createServer((_, response) => response.writeHead(302, { location: `${to}/v1.0/stolen` }).end());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  leaveAlone();
  try {
    return await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, init);
  } finally {
    server.close();
  }
}

test('whatever goes wrong, neither the log nor the message says what is in an email', async () => {
  const logged = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
  const secret = 'The garden is doing well';
  const problems: unknown[] = [];
  const answers = [
    () => new Response(`{"subject":"${secret}`, { status: 200 }),
    () => new Response(`<html>${secret}</html>`, { status: 200 }),
    () => new Response(secret, { status: 500 }),
    () => Response.json({ error: { code: 'ErrorInternalServerError', message: secret, innerError: { code: 'Deeper', message: secret } } }, { status: 500 }),
    () => Response.json({ error: { code: 'ErrorAccessDenied', message: secret } }, { status: 403 }),
    () => Response.json({ error: secret }, { status: 400 }),
    () => Response.json([secret], { status: 404 }),
    () => { throw new Error(secret); },
  ];
  for (const answer of answers) {
    interfere(async (url, _, real) => (url.includes('/v1.0/') ? answer() : real()));
    problems.push(await outlook.call(INBOX, { until: Date.now() + 200 }).catch((error) => error));
  }
  expect(problems.map((problem) => (problem as OutlookProblem).status)).toEqual([0, 0, 500, 500, 403, 400, 404, 0]);
  const seen = JSON.stringify([problems.map((problem) => [String(problem), (problem as Error).stack, problem]), logged.map((spy) => spy.mock.calls)]);
  expect(seen).not.toContain('garden');
  expect(seen).not.toMatch(/Bearer|EwB4/);
});
