// A page that shows the pretend Discord channel, with buttons that work.

import type { FakeDiscord, FakePerson, Shown } from '../fake-discord/index.ts';
import type { Message } from '../fake-discord/message.ts';

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

/** The words of a message as Discord draws them: bold, code, links, times and escapes. */
function draw(content = ''): string {
  const MARKS = /\\([^0-9A-Za-z\s])|`([^`]+)`|\*\*|\[([^[\]\n]+)\]\(<?(https?:\/\/[^\s<>)]+)>?\)|<t:(\d+):([RD])>|<@(\d+)>|\n/g;
  let bold = false;
  let out = '';
  let from = 0;
  for (const mark of content.matchAll(MARKS)) {
    const [all, escaped, code, label, url, time, style] = mark;
    out += escape(content.slice(from, mark.index));
    from = mark.index + all.length;
    if (escaped) out += escape(escaped);
    else if (code) out += `<code>${escape(code)}</code>`;
    else if (label) out += `<a href="${escape(url!)}">${escape(label)}</a>`;
    else if (time) out += `<time>${when(Number(time) * 1000, style!)}</time>`;
    else if (all === '\n') out += '<br>';
    else if (all === '**') out += (bold = !bold) ? '<b>' : '</b>';
    else out += '<b>@somebody</b>';
  }
  return out + escape(content.slice(from));
}

function when(at: number, style: string): string {
  if (style === 'D') return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(at);
  const hours = Math.round((Date.now() - at) / 3_600_000);
  const [number, unit] = hours < 24 ? [hours, 'hour'] : [Math.round(hours / 24), 'day'];
  return number ? `${number} ${unit}${number === 1 ? '' : 's'} ago` : 'a few minutes ago';
}

function controls(message: Message, id: string): string {
  return (message.components ?? [])
    .map((row) => {
      const parts = row.components.map((part) => {
        if (part.options) {
          const options = part.options.map((option) => `<option ${option.default ? 'selected' : ''}>${escape(option.label)}</option>`);
          return `<select name="label" onchange="this.form.submit()">${options.join('')}</select>`;
        }
        if (part.url) return `<a class="button" href="${escape(part.url)}">${escape(part.label ?? '')} ↗</a>`;
        return `<button name="label" value="${escape(part.label ?? '')}" class="${part.style === 1 ? 'main' : ''}" ${part.disabled ? 'disabled' : ''}>${escape(part.label ?? '')}</button>`;
      });
      return `<form method="post"><input type="hidden" name="id" value="${id}">${parts.join('')}</form>`;
    })
    .join('');
}

/** What `person` sees in the channel. */
export function channelPage(discord: FakeDiscord, person: FakePerson): string {
  const seen = discord.channel.filter((shown) => !shown.onlyFor || shown.onlyFor === person);
  const message = ({ id, message, onlyFor, thinking }: Shown) => `<article ${onlyFor ? 'class="private"' : ''}>
<div class="who">1</div><div><p class="name">One Inbox <span>APP</span></p>
<div class="text">${thinking ? '<i>One Inbox is thinking...</i>' : draw(message.content)}</div>${controls(message, id)}
${onlyFor ? '<p class="only">Only you can see this</p>' : ''}</div></article>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pretend Discord channel</title>${seen.some((shown) => shown.thinking) ? '<meta http-equiv="refresh" content="1">' : ''}
<style>
body{margin:0;background:#1f2024;color:#dcdee2;font:16px/1.38 system-ui,sans-serif}
header{padding:14px 16px;border-bottom:1px solid #111;font-weight:600}
article{display:grid;grid-template-columns:40px 1fr;gap:14px;padding:12px 16px}
.private{background:#2a2b3c;box-shadow:inset 2px 0 #5865f2}
.who{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#2a5fd6;color:#fff;font-weight:700}
p{margin:0}.name{font-weight:600;color:#fff}.name span{margin-left:4px;padding:0 5px;border-radius:4px;background:#5865f2;font-size:11px}
code{padding:1px 5px;border-radius:4px;background:#111214;font:14px ui-monospace,Menlo,monospace}
a{color:#57a5ff}time{padding:0 3px;border-radius:3px;background:#3a3c43}
form{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
button,.button,select{min-height:34px;padding:0 14px;border:0;border-radius:8px;background:#3e4048;color:#fff;font:600 14px/34px system-ui;text-decoration:none}
.main{background:#5865f2}button:disabled{opacity:.45}select{width:min(100%,360px);background:#111214;font-weight:400}
.only{margin-top:6px;color:#9a9ca5;font-size:12px}
</style><header># promo-codes</header>${seen.map(message).join('\n')}<script>scrollTo(0,1e9)</script></html>`;
}
