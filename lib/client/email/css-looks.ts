// Two small changes to an email's own styles, so that everybody can read it: words don't get too small on a
// phone, and plain black-on-white follows the theme. fit.ts and frame.ts set the --names used here.

import { toneOf, type Tone } from './colours.ts';
import { PX } from './css-allowed.ts';
import { writeCss, type Part } from './css-words.ts';

const NAMED_SIZES: Record<string, string> = {
  'xx-small': '9px', 'x-small': '10px', small: '13px', medium: '16px', large: '18px', 'x-large': '24px', 'xx-large': '32px', smaller: '.83em', larger: '1.2em',
};
const WORDS = 'var(--smallest)';
const LINES = 'calc(var(--smallest)*1.25)';

const isGap = (part: Part | undefined) => part?.kind === 'space' || part?.kind === 'comment';
const raw = (text: string): Part => ({ kind: 'raw', text });

/** A design made for a computer is made smaller to fit a phone. --smallest is how small words may get there. */
export function readable(name: string, value: Part[]): Part[] {
  if (name === 'font-size') return atLeast(value, WORDS);
  if (name === 'line-height') return value.length === 1 ? [lineHeight(value[0]!)] : value;
  if (name !== 'font') return value;
  // font: italic 700 12px/18px Arial. The size is the first length, the height of a line may follow it.
  const size = value.findIndex((part) => isLength(part) || (part.kind === 'word' && part.text.toLowerCase() in NAMED_SIZES));
  if (size < 0) return value;
  const next = value.findIndex((part, i) => i > size && !isGap(part));
  const slash = value[next]?.kind === 'sign' && value[next].text === '/' ? next : -1;
  const line = slash < 0 ? -1 : value.findIndex((part, i) => i > slash && !isGap(part));
  return value.flatMap((part, i) => (i === size ? atLeast([part], WORDS) : i === line ? lineHeight(part) : part));
}

/** 150% is handed down as the px it comes to, and then the lines of a big heading lie on top of each other.
 *  1.5 is handed down as it is. */
function lineHeight(part: Part): Part {
  if (part.kind === 'number' && part.unit === '%') return { ...part, text: String(Number(part.text) / 100), unit: '' };
  return isFixed(part) ? atLeast([part], LINES)[0]! : part;
}

const isLength = (part: Part) => part.kind === 'number' && (part.unit! in PX || part.unit === '%');
/** Not in proportion to the words themselves. */
const isFixed = (part: Part | undefined) => part?.kind === 'number' && part.unit! in PX && !/^(?:em|ex|ch)$/.test(part.unit!);

function atLeast(value: Part[], least: string): Part[] {
  const [part] = value;
  if (value.length === 1 && part!.kind === 'word') {
    const size = NAMED_SIZES[part!.text.toLowerCase()];
    return size ? [raw(`max(${size},${least})`)] : value;
  }
  // Nothing under 6px is meant to be read. It is how emails make gaps.
  if (value.length === 1 && Number(part!.text) * (part!.unit === '%' ? 0.16 : (PX[part!.unit!] ?? 0)) < 6) return value;
  return [raw(`max(${writeCss(value)},${least})`)];
}

/** Black, grey, white and link blue give way to --plain-... wherever that is set: in emails without colours
 *  of their own. Everywhere else the browser takes what comes after the comma, the email's own colour. */
export function withOurColours(name: string, value: Part[]): { value: Part[]; tone?: Tone } {
  if (/^(?:color|(?:-webkit-)?text-fill-color)$/.test(name)) {
    const colour = writeCss(value);
    const tone = toneOf(colour);
    const ours = tone === 'ink' || tone === 'grey' || tone === 'link';
    return { tone, value: ours ? [raw(`var(--plain-${tone},${colour})`)] : value };
  }
  if (/^background(?:-color|-image)?$/.test(name)) return behind(value);
  if (/^border(?:-(?:top|right|bottom|left|color))*$/.test(name)) {
    return { value: value.map((part) => (isColour(part) && toneOf(writeCss([part])) === 'ink' ? raw(`var(--plain-ink,${writeCss([part])})`) : part)) };
  }
  return { value };
}

const isColour = (part: Part) => part.kind === 'hash' || part.kind === 'word';
const PLACING = /^(?:none|(?:no-)?repeat(?:-[xy])?|round|space|center|top|right|bottom|left|scroll|fixed|local|cover|contain|auto|(?:border|padding|content)-box|text)$/i;

function behind(value: Part[]): { value: Part[]; tone: Tone } {
  // Whole colours first: rgb(255, 255, 255) is several parts.
  const start = value.findIndex((part) => part.kind === 'hash' || part.kind === 'function' || (part.kind === 'word' && !PLACING.test(part.text)));
  if (value.some((part) => part.kind === 'url')) return { value, tone: 'own' };
  if (start < 0) return { value, tone: 'none' };
  const stop = value[start]!.kind === 'function' ? value.findIndex((part, i) => i > start && part.kind === ')') + 1 || value.length : start + 1;
  const colour = writeCss(value.slice(start, stop));
  const tone = toneOf(colour);
  if (tone !== 'paper') return { value, tone: tone === 'none' ? 'none' : 'own' };
  return { tone, value: [...value.slice(0, start), raw(`var(--plain-paper,${colour})`), ...value.slice(stop)] };
}
