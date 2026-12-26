// What a colour in an email is for. Nearly every personal email says "black on white" somewhere (Outlook
// writes it into each paragraph), and that must not keep it from turning light on dark in the dark theme.

export type Tone =
  | 'ink' // black or nearly: ordinary words
  | 'grey' // softer words
  | 'paper' // white or nearly
  | 'link' // the blue and purple that mail programs give links
  | 'none' // see-through, or the same as what is around it
  | 'own'; // somebody chose this

const NAMES: Record<string, Tone> = {
  black: 'ink', windowtext: 'ink', canvastext: 'ink', initial: 'ink',
  gray: 'grey', grey: 'grey', dimgray: 'grey', dimgrey: 'grey', darkgray: 'grey', darkgrey: 'grey', slategray: 'grey', graytext: 'grey',
  white: 'paper', window: 'paper', canvas: 'paper', snow: 'paper', ghostwhite: 'paper',
  blue: 'link', linktext: 'link', visitedtext: 'link', purple: 'link',
  transparent: 'none', inherit: 'none', unset: 'none', revert: 'none', currentcolor: 'none', none: 'none', auto: 'none',
};
// Office's newer link colour, and its two for links already opened.
const LINKS = new Set(['467886', '954f72', '96607d', '551a8b', '800080']);

export function toneOf(colour: string): Tone {
  const words = colour.trim().toLowerCase();
  const rgb = readRgb(words);
  if (!rgb) return NAMES[words] ?? 'own';
  const [red, green, blue] = rgb;
  const lightest = Math.max(red, green, blue);
  const darkest = Math.min(red, green, blue);
  if (lightest - darkest <= 12) return lightest <= 0x55 ? 'ink' : darkest >= 0xf5 ? 'paper' : 'grey';
  const isLink = (blue >= 0x99 && blue > red + 40 && blue > green + 20) || LINKS.has(rgb.map((one) => one.toString(16).padStart(2, '0')).join(''));
  return isLink ? 'link' : 'own';
}

function readRgb(colour: string): [number, number, number] | null {
  // Old HTML allows the # to be missing.
  const hex = /^#?([\da-f]{3,8})$/.exec(colour)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const each = hex.length < 6 ? [...hex].map((digit) => digit + digit) : hex.match(/../g)!;
    const [red, green, blue] = each.map((two) => parseInt(two, 16));
    return [red!, green!, blue!];
  }
  const inside = /^rgba?\(([^()]*)\)$/.exec(colour)?.[1];
  const numbers = inside?.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((one) => (one.endsWith('%') ? parseFloat(one) * 2.55 : parseFloat(one)));
  if (numbers?.length !== 3 || numbers.some((one) => !(one >= 0))) return null;
  return numbers.map((one) => Math.min(255, Math.round(one))) as [number, number, number];
}
