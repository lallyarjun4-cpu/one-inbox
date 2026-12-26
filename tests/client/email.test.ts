// The parts of the email viewer that need no browser. Everything else is in tests/e2e/email-body.spec.ts.

import { describe, expect, it } from 'vitest';
import { filesById, safeLink, whereIsPicture } from '../../lib/client/email/address.ts';
import { toneOf } from '../../lib/client/email/colours.ts';
import { readSheet, readStyle, writeSheet, writeStyle } from '../../lib/client/email/css.ts';
import { framePolicy } from '../../lib/client/email/frame.ts';
import { findAddresses } from '../../lib/client/email/links.ts';
import { drawBox } from '../../lib/client/email/pictures.ts';
import { cutLong } from '../../lib/client/email/shorten.ts';

const here = 'https://inbox.example/';

describe('addresses', () => {
  it.each(['https://shop.example/a', 'http://shop.example/', 'mailto:priya@mail.example', 'tel:+441632960148'])('lets %s through', (address) => {
    expect(safeLink(address, here)).toBe(address);
  });
  it.each([
    'javascript:alert(1)', 'java\nscript:alert(1)', '\u0001JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'blob:https://inbox.example/1', 'file:///etc/passwd',
    'intent://x', 'page.html', '#top', '', '/api/logout', 'https://inbox.example/api/logout', 'http://INBOX.example:8080/', 'https://inbox.example./', '//inbox.example/x', 'https://a@inbox.example/',
  ])('refuses %j', (address) => {
    expect(safeLink(address, here)).toBeNull();
  });
  it('is not fooled by this site’s name in front of another', () => {
    expect(new URL(safeLink('https://inbox.example@evil.example/', here)!).hostname).toBe('evil.example');
  });
  it('finds pictures in the email whatever way they are written, and only on this site', () => {
    const files = filesById([{ contentId: '<Logo@Shop>', url: '/api/messages/1/attachments/2' }, { contentId: 'evil', url: 'https://evil.example/x' }], here);
    for (const address of ['cid:logo%40shop', 'CID:<LOGO@shop>']) expect(whereIsPicture(address, files, here)).toEqual({ from: 'email', url: 'https://inbox.example/api/messages/1/attachments/2' });
    for (const address of ['cid:evil', 'cid:other', '/api/logout', 'https://inbox.example/api/logout', 'data:image/svg+xml,<svg>', 'data:text/html,x']) expect(whereIsPicture(address, files, here)).toEqual({ from: 'nowhere' });
    expect(whereIsPicture('http://img.example/a', files, here)).toEqual({ from: 'internet', url: 'https://img.example/a' });
  });
});

describe('css', () => {
  const none = () => null;
  const sheet = (css: string) => writeSheet(readSheet(css, none));
  const style = (css: string) => writeStyle(readStyle(css, none));
  it.each([
    '\\75\\72\\6c(https://evil.example/)', 'u\\72 l("https://evil.example/")', 'URL( https://evil.example/ )', 'image-set("https://evil.example/" 1x)', '-webkit-cross-fade(url(https://evil.example/),red,1%)',
    'src("https://evil.example/")', 'var(--x)', 'attr(title type(<url>))', 'expression(alert(1))', 'unheard-of("https://evil.example/")',
  ])('loads nothing for %s', (value) => {
    expect(style(`background:${value}`)).toMatch(/^(?:background:none(?:\/\*\*\/)?)?$/);
  });
  it('leaves out whole rules that load or move', () => {
    expect(sheet('@import url(https://e.example/a.css);@font-face{src:url(https://e.example/f)}@keyframes a{}@layer a{b{color:red}}i{color:red}')).toBe('i{color:red}');
    expect(style('position:fixed;behavior:url(#x);-moz-binding:url(x);transition:all 1s;touch-action:none;--x:1;filter:blur(9px)')).toBe('');
  });
  it('can’t end the <style> it is written into', () => {
    for (const css of ['p{content:"</style><img onerror=x>"}', 'a[b="</style>"]{color:red}', '</style><script>{color:red}', 'p{font-family:"<!--"}']) expect(sheet(css)).not.toMatch(/<[/!a-z]/i);
  });
  it('keeps what shops need', () => {
    expect(sheet('<!-- @media only screen and (max-width:600px){.w{width:100%!important}} -->')).toBe('@media only screen and (max-width:600px){.w{width:100%!important}}');
    expect(style('margin:0 auto;mso-table-lspace:0pt;padding:10px 20px;border-radius:4px')).toBe('margin:0 auto;padding:10px 20px;border-radius:4px');
    expect(style('font:700 12px/18px Arial')).toContain('max(12px,var(--smallest))');
  });
  it('does not grow with the frame', () => {
    expect(style('height:100vh')).toBe('height:800px');
    expect(sheet('@media (min-height:500px){a{color:red}}')).toContain('min-device-height');
  });
});

describe('the rest', () => {
  it('knows black, white and link blue from chosen colours', () => {
    expect(['#000', 'windowtext', 'rgb(33, 33, 33)', '#666', 'white', '#0563C1', 'transparent', '#8b0000', '#fffbe6'].map(toneOf)).toEqual(['ink', 'ink', 'ink', 'grey', 'paper', 'link', 'none', 'own', 'own']);
  });
  it('finds addresses between words, without the full stop', () => {
    const text = 'See https://shop.example/sale (or not), www.pub.example or priya@mail.example. https://inbox.example/api/logout';
    expect(findAddresses(text, here).map(({ start, end }) => text.slice(start, end))).toEqual(['https://shop.example/sale', 'www.pub.example', 'priya@mail.example']);
  });
  it('only allows pictures from where the email’s own ones are, until told otherwise', () => {
    const files = ['https://inbox.example/api/messages/1/attachments/2'];
    expect(framePolicy(false, files)).toBe("default-src 'none'; img-src data: https://inbox.example/api/messages/1/attachments/; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
    expect(framePolicy(true, [])).toContain('img-src data: https:;');
    expect(framePolicy(false, ['https://inbox.example/a;script-src *,/x']).split(';')).toHaveLength(5);
  });
  it('writes a picture’s words as words', () => {
    expect(decodeURIComponent(drawBox('</div><script>x</script>\uD800"', { width: 200, height: 90 }))).not.toMatch(/<script|<\/div><script/);
  });
  it('cuts very long emails, but not for the pictures written out in them', () => {
    expect(cutLong('<p>x</p>'.repeat(20_000), false).isCut).toBe(true);
    expect(cutLong(`<img src="data:image/png;base64,${'A'.repeat(3_000_000)}">`, false).isCut).toBe(false);
    expect(cutLong('x'.repeat(2_000_000), true).text).toHaveLength(1_000_000);
  });
});
