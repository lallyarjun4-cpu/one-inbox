import { afterEach, beforeEach, expect, test } from 'vitest';
import { ALEX, find, interfere, JO, leaveAlone, letters, NOON, SAM, syncAll } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

let world: World;
let alex: Browser;

beforeEach(async () => {
  world = await startWorld([
    {
      email: ALEX,
      name: 'Alex Morgan',
      emails: [
        ...letters(1),
        {
          from: JO, subject: 'Garden party', html: '<html><head><style>p{}</style></head><body class="x"><p>Will you come?</p></body></html>', receivedAt: new Date(NOON + 1000),
          to: [{ name: 'Alex Morgan', address: ALEX }, { name: 'Kim', address: 'kim@fairweather.example' }], cc: [{ name: 'Sam Rivers', address: SAM }],
        },
      ],
    },
    { email: SAM, name: 'Sam Rivers' },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await syncAll(alex);
});
afterEach(async () => {
  leaveAlone();
  await world.close();
});

const reply = async (body: object, person = alex) => person.post(`/api/messages/${(await find(alex, 'Garden party')).id}/reply`, body);
const drafts = () => world.microsoft.list(ALEX, 'drafts');

/** Answers requests to this path in another way. `after`: Outlook has done it, only its answer goes missing. */
function trip(path: RegExp, status: number, { after = false, code = 'ErrorInternalServerError' } = {}): void {
  interfere(async (url, init, answer) => {
    if (!path.test(`${init?.method ?? 'GET'} ${url}`)) return answer();
    if (after) await answer();
    if (status === 0) throw new TypeError('fetch failed');
    return Response.json({ error: { code, message: '' } }, { status });
  });
}

test('a reply goes to the sender, above the email it answers', async () => {
  expect(await reply({ text: '  Yes, gladly!\n\nI will bring <b>two</b> cakes & "tea".\r\nAlex\n' })).toMatchObject({ status: 200, body: { ok: true } });
  const [sent] = world.microsoft.sent(ALEX);
  expect(sent).toMatchObject({ from: ALEX, to: [JO.address], cc: [], subject: 'RE: Garden party' });
  expect(sent!.html).toContain('Yes, gladly!<br><br>I will bring &lt;b&gt;two&lt;/b&gt; cakes &amp; &quot;tea&quot;.<br>Alex</div>');
  expect(sent!.html.indexOf('Yes, gladly!')).toBeLessThan(sent!.html.indexOf('Will you come?'));
  expect(sent!.html.indexOf('<body')).toBeLessThan(sent!.html.indexOf('Yes, gladly!'));
  expect(drafts()).toEqual([]);
});

test('a reply to all goes to everybody but the person who writes it', async () => {
  await reply({ text: 'See you all there', all: true });
  expect(world.microsoft.sent(ALEX)).toMatchObject([{ to: [JO.address, 'kim@fairweather.example'], cc: [SAM] }]);
});

test('nothing is sent when there is nothing to say, or far too much', async () => {
  for (const text of ['', '  \n ', '\u200b\u00a0', undefined, 5, 'x'.repeat(100_001)]) {
    expect(await reply({ text })).toMatchObject({ status: 400, body: { error: { code: 'bad-request' } } });
  }
  expect(world.microsoft.requests.filter(({ path }) => /reply/i.test(path))).toEqual([]);
  expect((await reply({ text: 'x'.repeat(100_000) })).status).toBe(200);
});

test('when something fails, no draft is left behind and nothing is sent', async () => {
  trip(/^PATCH .*\/messages\//, 500);
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 502 });
  expect(drafts()).toEqual([]);
  trip(/\/send$/, 400, { code: 'ErrorInvalidRecipients' });
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 502, body: { error: { message: expect.stringContaining('not a real one') } } });
  expect(drafts()).toEqual([]);
  trip(/\/send$/, 502);
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 502, body: { error: { message: 'Outlook is not answering properly right now. Try again in a minute.' } } });
  expect(drafts()).toEqual([]);
  expect(world.microsoft.sent(ALEX)).toEqual([]);
});

test('when Outlook sends it but we never hear, it is not sent twice and not thrown away', async () => {
  for (const status of [0, 503, 504]) trip(/\/send$/, status, { after: true });
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 200, body: { ok: true } });
  expect(world.microsoft.sent(ALEX)).toHaveLength(1);
  expect(world.microsoft.list(ALEX, 'sentitems')).toHaveLength(1);

  // No word about the draft either. Better to say so than to guess.
  trip(/\/send$|isDraft/, 0, { after: true });
  expect(await reply({ text: 'Hello again' })).toMatchObject({ status: 502, body: { error: { message: expect.stringContaining('Look in Sent Items') } } });
  expect(world.microsoft.sent(ALEX)).toHaveLength(2);
  expect(world.microsoft.list(ALEX, 'sentitems')).toHaveLength(2);
});

test('a draft is only ever made once', async () => {
  trip(/createReply/, 504, { after: true });
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 502 });
  expect(drafts()).toHaveLength(1); // nobody told us its id, so this one stays
});

test('an email that is gone, or somebody else\'s, can\'t be answered', async () => {
  const sam = await world.member('sam');
  await sam.addMailbox(SAM);
  expect(await reply({ text: 'Hello' }, sam)).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  expect((await reply({ text: 'Hello' }, world.browser())).status).toBe(401);
  expect((await alex.post('/api/messages/nonsense/reply', { text: 'Hello' })).status).toBe(404);
  world.microsoft.erase(ALEX, world.microsoft.list(ALEX)[0]!.id);
  expect(await reply({ text: 'Hello' })).toMatchObject({ status: 404, body: { error: { message: 'This email is no longer in Outlook.' } } });
  expect(world.microsoft.sent(ALEX)).toEqual([]);
});
