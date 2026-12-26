// Mail programs copy the older messages under a new one. This finds where that copy begins, so that it can
// be folded away. When in doubt nothing is folded: better a long email than half of one.

const BOXES =
  '.gmail_quote_container,.gmail_quote,.gmail_extra,blockquote[type="cite" i],.yahoo_quoted,.protonmail_quote,.tutanota_quote,.zmail_extra,' +
  '#mail-editor-reference-message-container';
// From here on, everything is older.
const HEADS = '[id$="divRplyFwdMsg"],.ms-outlook-mobile-reference-message';

const SEEN = /[^\s\u00AD\u034F\u200B-\u200F\u2060-\u2064\uFE0F\uFEFF]/;
const LABEL = /^\s*[^\s:][^:]{0,24}:\s*$/;
const WROTE = /\b(?:wrote|writes|schrieb|a écrit|escribió|escreveu|ha scritto|schreef|skrev|napisał(?:\(a\))?)\b[^:]{0,80}:\s*$/i;
const FORWARDED = /forwarded message|weitergeleitete nachricht|message transféré|mensaje reenviado|messaggio inoltrato/i;
const ORIGINAL = /^\s*-{2,}\s*(?:original message|original appointment|ursprüngliche nachricht|message d'origine|mensaje original|messaggio originale|oorspronkelijk bericht)\s*-{2,}\s*$/i;

/** The older messages, as neighbours in the page, or null when there are none to fold. */
export function findEarlier(body: HTMLElement, hasLineAbove: (element: Element) => boolean): ChildNode[] | null {
  // A reply to a reply has several. The one that starts first holds all the others.
  const marked = [inBox(body), underHead(body, hasLineAbove)].filter((nodes) => nodes !== null);
  if (marked.length === 2 && marked[1]![0]!.compareDocumentPosition(marked[0]![0]!) & Node.DOCUMENT_POSITION_FOLLOWING) marked.reverse();
  const nodes = marked[0] ?? inLines(body);
  if (!nodes?.length || isForwarded(nodes)) return null;
  // An email that is nothing but a quote would look empty.
  return isSeenOutside(body, nodes) ? nodes : null;
}

/** Puts them behind a button that works without any script. */
export function foldEarlier(nodes: ChildNode[]): { fold: HTMLElement; inside: HTMLElement } {
  const page = nodes[0]!.ownerDocument!;
  const fold = page.createElement('details');
  fold.dataset.oiEarlier = '';
  const button = fold.appendChild(page.createElement('summary'));
  const [show, hide] = ['Show earlier messages', 'Hide earlier messages'].map((words) => {
    const label = button.appendChild(page.createElement('span'));
    label.textContent = words;
    return label;
  });
  show!.dataset.oiWhen = 'closed';
  hide!.dataset.oiWhen = 'open';
  const inside = fold.appendChild(page.createElement('div'));
  nodes[0]!.before(fold);
  for (const node of nodes) inside.append(node);
  return { fold, inside };
}

function inBox(body: HTMLElement): ChildNode[] | null {
  const boxes = [...body.querySelectorAll(BOXES)].filter((box) => !box.parentElement!.closest(BOXES));
  if (!boxes.length) return null;
  // An answer between two quotes needs both of them.
  if (boxes.length > 1 && !boxes.every((box, i) => i === 0 || box.previousElementSibling === boxes[i - 1])) return null;
  const above: ChildNode[] = [];
  for (let node = boxes[0]!.previousSibling; node && above.length < 6; node = node.previousSibling) {
    const words = node.textContent ?? '';
    if (words.length > 300) break;
    if (SEEN.test(words)) {
      if (WROTE.test(words) || FORWARDED.test(words)) return [node, ...above, ...boxes];
      break;
    }
    above.unshift(node);
  }
  return boxes;
}

/** Outlook and Word don't put a box around it. They draw a line, write who sent it and when, and go on. */
function underHead(body: HTMLElement, hasLineAbove: (element: Element) => boolean): ChildNode[] | null {
  for (const mark of body.querySelectorAll(`${HEADS},b,strong`)) {
    const head = mark.matches(HEADS) ? mark : blockOfLabels(mark, hasLineAbove);
    if (!head) continue;
    let start: ChildNode = head;
    while (start.parentElement && start.parentElement !== body && !isSeenBefore(start)) start = start.parentElement;
    for (let node = start.previousSibling; node && !isSeen(node); node = node.previousSibling) if (node.nodeName === 'HR') start = node;
    return from(start);
  }
  return null;
}

/** "From: … Sent: … To: … Subject: …" under a line, whatever the language. */
function blockOfLabels(first: Element, hasLineAbove: (element: Element) => boolean): Element | null {
  if (!LABEL.test(first.textContent ?? '')) return null;
  const block = first.closest('p,div,td');
  if (!block || isSeenBefore(first, block)) return null;
  const labels = [...block.querySelectorAll('b,strong')].slice(0, 12).filter((one) => LABEL.test(one.textContent ?? ''));
  if (labels.length < 3 || !(block.textContent ?? '').includes('@')) return null;
  for (let one: Element = block; ; one = one.parentElement!) {
    if (hasLineAbove(one)) return one;
    let above = one.previousSibling;
    while (above && above.nodeName !== 'HR' && !isSeen(above)) above = above.previousSibling;
    if (above) return above.nodeName === 'HR' ? one : null;
    if (!one.parentElement || one.nodeName === 'BODY') return null;
  }
}

interface Line {
  nodes: ChildNode[];
  words: string;
}

/** Emails without any formatting: lines that start with > or stand under "Original message". */
function inLines(body: HTMLElement): ChildNode[] | null {
  let holder: Element = body;
  while (holder.childElementCount === 1 && holder.firstElementChild!.nodeName !== 'BR' && [...holder.childNodes].every((node) => node.nodeType === 1 || !isSeen(node))) {
    holder = holder.firstElementChild!;
  }
  const lines: Line[] = [{ nodes: [], words: '' }];
  for (const node of holder.childNodes) {
    const line = lines.at(-1)!;
    line.nodes.push(node);
    if (node.nodeName === 'BR') lines.push({ nodes: [], words: '' });
    else line.words += node.textContent;
  }
  if (lines.length < 3) return null;
  const nodes = (start: number, end: number) => lines.slice(start, end).flatMap((line) => line.nodes);

  const head = lines.findIndex((line, i) => ORIGINAL.test(line.words) || (/^\s*(?:_{10,}|-{10,})?\s*$/.test(line.words) && isHeadOfLines(lines, i + 1)));
  const quoted = lines.findIndex((line) => /^\s*>/.test(line.words));
  if (head >= 0 && (quoted < 0 || head < quoted)) return nodes(head, lines.length);
  if (quoted < 0) return null;

  let end = quoted;
  for (let i = quoted; i < lines.length; i++) {
    if (/^\s*>/.test(lines[i]!.words)) end = i + 1;
    else if (SEEN.test(lines[i]!.words)) break;
  }
  if (lines.slice(end).some((line) => /^\s*>/.test(line.words))) return null; // answered in between
  // "On Tuesday, Priya wrote:" often runs over two lines.
  let start = quoted;
  while (start > 0 && !SEEN.test(lines[start - 1]!.words)) start--;
  if (start > 0 && WROTE.test(lines[start - 1]!.words)) start -= /^\s*(?:on|am|le|el|il|op|den)\b/i.test(lines[start - 1]!.words) || start < 2 || !SEEN.test(lines[start - 2]!.words) ? 1 : 2;
  else if (start > 0 && FORWARDED.test(lines[start - 1]!.words)) start--;
  else start = quoted;
  return nodes(start, end);
}

/** "From: …" with at least two more of its kind right under it, one of them a date or a subject. */
function isHeadOfLines(lines: Line[], at: number): boolean {
  if (!/^\s*\*?(?:from|von|de|da|van|fra|från)\*?\s?:\s?\S/i.test(lines[at]?.words ?? '')) return false;
  const next = lines.slice(at + 1, at + 6).map((line) => line.words);
  return next.filter((words) => /^\s*\*?[\p{L}]{1,12}\*?\s?:\s?\S/u.test(words)).length >= 2;
}

function isForwarded(nodes: ChildNode[]): boolean {
  let words = '';
  for (const node of nodes) if ((words += node.textContent).length > 400) break;
  if (FORWARDED.test(words.slice(0, 400))) return true;
  let above = nodes[0]!.previousSibling;
  while (above && !isSeen(above)) above = above.previousSibling;
  return FORWARDED.test((above?.textContent ?? '').slice(-100));
}

const isSeen = (node: Node) => SEEN.test(node.textContent ?? '') || node.nodeName === 'IMG' || (node.nodeType === 1 && (node as Element).querySelector('img') !== null);

function isSeenBefore(node: Node, within: Node | null = node.parentNode): boolean {
  for (let one: Node | null = node; one && one !== within; one = one.parentNode) {
    for (let before = one.previousSibling; before; before = before.previousSibling) if (isSeen(before)) return true;
  }
  return false;
}

function isSeenOutside(body: Element, nodes: ChildNode[]): boolean {
  const first = nodes[0]!;
  if (isSeenBefore(first, body)) return true;
  for (let one: Node = nodes.at(-1)!; one !== body; one = one.parentNode!) {
    for (let after = one.nextSibling; after; after = after.nextSibling) if (isSeen(after)) return true;
  }
  return false;
}

function from(start: ChildNode): ChildNode[] {
  const nodes = [start];
  for (let next = start.nextSibling; next; next = next.nextSibling) nodes.push(next);
  return nodes;
}
