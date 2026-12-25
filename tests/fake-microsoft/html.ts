// Turning an email's HTML into the plain text Outlook makes of it, and the other way round.

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·',
  pound: '£', euro: '€', cent: '¢', yen: '¥', times: '×', rarr: '→', zwnj: '\u200c', shy: '\u00ad',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (!name.startsWith('#')) return NAMED[name.toLowerCase()] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const attribute = (tag: string, name: string) => {
  const found = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return found ? decodeEntities(found[2] ?? found[3] ?? found[4] ?? '').trim() : '';
};

/** Lines end in CRLF, pictures become [their description] and links are followed by <their address>. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<img\b[^>]*>/gi, tag => (attribute(tag, 'alt') ? `[${escapeHtml(attribute(tag, 'alt'))}]` : ''))
    .replace(/(<a\b[^>]*>)(.*?)<\/a\s*>/gi, (_, tag: string, inside: string) => {
      const address = attribute(tag, 'href');
      const words = decodeEntities(inside.replace(/<[^>]+>/g, '')).trim();
      return /^https?:/i.test(address) && words !== address ? `${inside}&lt;${escapeHtml(address)}&gt;` : inside;
    })
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/(p|h[1-6]|ul|ol|table|blockquote)\s*>|<hr\b[^>]*>/gi, '\n\n')
    .replace(/<\/(div|tr|li|section|header|footer)\s*>/gi, '\n')
    .replace(/<\/t[dh]\s*>/gi, '\t')
    .replace(/<li\b[^>]*>/gi, '  * ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .split('\n').map(line => line.replace(/^ | +$/g, '').replace(/\t+$/, '')).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim()
    .replace(/\n/g, '\r\n');
}

const HEAD = '<head>\r\n<meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head>';

/** Outlook always answers with a whole page, even when the email was only a piece of one. */
export function wholePage(html: string): string {
  if (/<html\b/i.test(html)) return html;
  return /<body\b/i.test(html) ? `<html>${HEAD}${html}</html>` : `<html>${HEAD}<body>${html}</body></html>`;
}

export const textToHtml = (text: string) =>
  wholePage(`<div class="PlainText">${escapeHtml(text).replace(/\r?\n/g, '<br>\r\n')}</div>`);
