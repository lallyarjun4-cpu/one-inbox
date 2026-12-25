import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Me, MessageDetail } from '../../lib/types.ts';
import { sendAttachment } from '../../lib/server/attachments.ts';
import { ALEX, find, interfere, JO, leaveAlone, NOON, SAM, syncAll } from './message-samples.ts';
import { startWorld, type Browser, type World } from './world.ts';

const BIG = randomBytes(6_000_000);
const file = (name: string, contentType = 'application/pdf', content: Uint8Array | string = 'content') => ({ name, contentType, content });

let world: World;
let alex: Browser;
let sam: Browser;
let files: MessageDetail['attachments'];

beforeAll(async () => {
  world = await startWorld([
    {
      email: ALEX,
      name: 'Alex Morgan',
      emails: [
        {
          from: JO, subject: 'Files', html: '<p>Here you are</p>', receivedAt: new Date(NOON),
          attachments: [
            file('Bill.pdf'), file('sun.png', 'image/png'), file('photo.jpg', 'IMAGE/JPG; name="photo.jpg"'), file('drawing.svg', 'image/svg+xml', '<svg onload="alert(1)"/>'),
            file('page.html', 'text/html', '<script>alert(1)</script>'), file('big.zip', 'application/zip', BIG),
            file('..\\..\\etc/pass"wd\r\nSet-Cookie: a=b;.txt'), file('Überraschung für 日本 \'100%\' (1)*.pdf'), file('\u202Efdp.exe'), file('   '), file(`${'long '.repeat(80)}.docx`),
            file('odd', 'nonsense'),
          ],
        },
      ],
    },
    { email: SAM, name: 'Sam Rivers' },
  ]);
  alex = await world.member('alex');
  await alex.addMailbox(ALEX);
  await syncAll(alex);
  sam = await world.member('sam');
  await sam.addMailbox(SAM);
  files = await open();
});
afterEach(leaveAlone);
afterAll(() => world.close());

const open = async () => (await alex.get<MessageDetail>(`/api/messages/${(await find(alex, 'Files')).id}`)).body.attachments;
const urlOf = (name: string) => files.find((one) => one.name === name)!.url;
const calls = () => world.microsoft.requests.length;

test('names are safe to save under, whatever the sender called them', () => {
  const names = files.map(({ name }) => name);
  expect(names.slice(0, 6)).toEqual(['Bill.pdf', 'sun.png', 'photo.jpg', 'drawing.svg', 'page.html', 'big.zip']);
  expect(names[6]).toBe('_.._etc_pass_wd Set-Cookie_ a=b;.txt');
  expect(names[7]).toBe("Überraschung für 日本 '100%' (1)_.pdf");
  expect(names[8]).toBe('fdp.exe'); // it was made to look like exe.pdf
  expect(names[9]).toBe('File');
  expect(names[10]).toMatch(/^long long .*\.docx$/);
  expect(names[10]!.length).toBeLessThanOrEqual(150);
  expect(files.map(({ contentType }) => contentType).slice(1, 4)).toEqual(['image/png', 'image/jpeg', 'image/svg+xml']);
  expect(files[11]!.contentType).toBe('application/octet-stream');
});

test('only plain pictures may show in the browser, everything else is a download', async () => {
  const headers = async (name: string) => (await alex.send('GET', urlOf(name))).headers;
  for (const name of ['sun.png', 'photo.jpg']) {
    expect((await headers(name)).get('content-type')).toMatch(/^image\/(png|jpeg)$/);
    expect((await headers(name)).get('content-disposition')).toMatch(/^inline;/);
  }
  for (const { name, url } of files.filter(({ contentType }) => !/png|jpeg/.test(contentType) && contentType !== 'application/zip')) {
    const response = await alex.send('GET', url);
    expect(response.status, name).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="[ -~]*"; filename\*=UTF-8''[\w%.!~-]+$/);
  }
  for (const { url } of files.slice(0, 5)) {
    const response = await alex.send('GET', url);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect([...response.headers.keys()].sort()).toEqual(['cache-control', 'content-disposition', 'content-length', 'content-security-policy', 'content-type', 'cross-origin-resource-policy', 'x-content-type-options']);
  }
  expect((await headers("Überraschung für 日本 '100%' (1)_.pdf")).get('content-disposition')).toBe(
    `attachment; filename="_berraschung f_r __ '100_' (1)_.pdf"; filename*=UTF-8''%C3%9Cberraschung%20f%C3%BCr%20%E6%97%A5%E6%9C%AC%20%27100%25%27%20%281%29_.pdf`,
  );
});

test('a big file arrives whole, while it is still coming in', async () => {
  const response = await alex.send('GET', urlOf('big.zip'));
  expect(response.headers.get('content-length')).toBe(String(BIG.length));
  expect(Buffer.from(await response.arrayBuffer()).equals(BIG)).toBe(true);
});

test('downloads nobody waits for any more make room for others', async () => {
  for (let index = 0; index < 6; index++) {
    const response = await alex.send('GET', urlOf('big.zip'));
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
  }
  expect((await alex.send('GET', urlOf('Bill.pdf'))).status).toBe(200);
  await vi.waitFor(() => expect(world.microsoft.busiest(ALEX)).toBeLessThanOrEqual(4));
});

test('an attached email is saved as one, and a link to a cloud is no file', async () => {
  interfere(async (url, _, answer) => {
    const response = await answer();
    if (!/attachments/.test(url) || url.endsWith('$value')) return response;
    const change = (one: any, index: number) => {
      if (index === 0) return { ...one, '@odata.type': '#microsoft.graph.itemAttachment', name: 'Re: Your order?', contentType: null, contentId: undefined };
      if (index === 1) return { ...one, '@odata.type': 'microsoft.graph.referenceAttachment' };
      return one;
    };
    const body = await response.json();
    return Response.json(body.value ? { ...body, value: body.value.map(change) } : change(body, body.name === 'Bill.pdf' ? 0 : 9));
  });
  const [email, second] = await open();
  expect(email).toMatchObject({ name: 'Re_ Your order_.eml', contentType: 'message/rfc822' });
  expect(second!.name).toBe('photo.jpg');
  const response = await alex.send('GET', email!.url);
  expect(response.headers.get('content-type')).toBe('application/octet-stream');
  expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="Re_ Your order_\.eml"/);
});

test('a file whose kind makes no sense is a download like any other', async () => {
  const odd = files.find(({ name }) => name === 'odd')!;
  for (const contentType of ['image/png\r\nset-cookie: a=b', 'image/png, text/html', 'text/html;image/png', '', null, 'IMAGE/SVG+XML']) {
    interfere(async (url, _, answer) => {
      const response = await answer();
      return url.includes('/attachments/') && url.includes('$select') ? Response.json({ ...(await response.json()), contentType }) : response;
    });
    const response = await alex.send('GET', odd.url);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(await response.text()).toBe('content');
  }
});

test('if Outlook does not like the short question, the long one is asked', async () => {
  interfere(async (url, _, answer) =>
    url.includes('fileAttachment') ? Response.json({ error: { code: 'BadRequest' } }, { status: 400 }) : answer(),
  );
  expect(await open()).toEqual(files);
});

test('files that are not there, or not mine, are not found', async () => {
  const { url } = files[0]!;
  const id = /messages\/([^/]+)/.exec(url)![1]!;
  const missing = files[0]!.id.replace(/^AAk/, 'AAx');
  for (const attachment of [missing, 'x', 'a%2F..%2F..%2Fme', '%00', 'x'.repeat(2000)]) {
    expect(await alex.get(`/api/messages/${id}/attachments/${attachment}`)).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  }
  const before = calls();
  // A browser works these out before it asks, so they are tried on the code itself. Outlook never hears of them.
  const { user } = (await alex.get<Me>('/api/me?today=2026-11-20')).body;
  for (const attachment of ['..', '.', '', '../../me', 'a?b', 'a#b', 'a b']) {
    await expect(sendAttachment(user.id, id, attachment)).rejects.toMatchObject({ code: 'not-found' });
  }
  expect(await sam.get(url)).toMatchObject({ status: 404, body: { error: { code: 'not-found' } } });
  expect(await world.browser().get(url)).toMatchObject({ status: 401 });
  expect(calls()).toBe(before);
});
