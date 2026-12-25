// What somebody reads in Discord: its formatting worked out the way Discord does it, so that a test sees
// what a person sees. A backslash wins over everything, except inside `code`.

export interface Reading {
  text: string; // times as [2026-12-03T10:00]
  links: string[]; // what can be pressed in the text
  pings: string[]; // people and groups it mentions
}

const MARKS =
  /\\([^0-9A-Za-z\s])|(`+)([\s\S]+?)\2(?!`)|\[([^[\]\n]+)\]\(<?(https?:\/\/[^\s<>)]+)>?\)|<t:(\d+)(?::[tTdDfFR])?>|<(@[!&]?|#)(\d+)>|(@everyone|@here)|<?(https?:\/\/[^\s<>]+)>?|\*\*|__|~~|\|\||[*_]|^(?:#{1,3}|-#|>{1,3}|[-*]|\d+\.) /gm;

export function read(content = ''): Reading {
  const links: string[] = [];
  const pings: string[] = [];
  const text = content.replace(MARKS, (_, escaped, _ticks, code, label, url, time, mark, id, group, bare) => {
    if (escaped) return escaped;
    if (code) return code;
    if (time) return `[${new Date(Number(time) * 1000).toISOString().slice(0, 16)}]`;
    if (url || bare) links.push(url ?? bare);
    if (id || group) pings.push(id ? `${mark}${id}` : group);
    return label ?? bare ?? (id ? `${mark}${id}` : group) ?? '';
  });
  return { text, links, pings };
}
