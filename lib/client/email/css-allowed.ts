// Everything an email's CSS may be built from. What is not on these lists is left out, so a new way to load
// or move something that browsers learn next year does nothing here until somebody adds it.

const words = (list: string) => new Set(list.split(/\s+/).filter(Boolean));

// Left out on purpose: movement (animation, transition), scrolling, selecting, zooming, the mouse pointer,
// blurs over the whole page, and --names, which can put a value together where the checks don't see it.
const PROPERTIES = new RegExp(
  `^(?:-webkit-|-moz-)?(?:${[
    'color|opacity|visibility|display|float|clear|position|top|right|bottom|left|z-index|order|content|quotes|direction|unicode-bidi|writing-mode',
    '(?:min-|max-)?(?:width|height|block-size|inline-size)|aspect-ratio|box-(?:sizing|shadow|decoration-break|align|flex|orient|pack|direction)',
    '(?:margin|padding)(?:-[a-z-]+)?|(?:border|outline|background|mask|font|list-style|flex|grid|overflow|object|counter)(?:-[a-z-]+)?',
    'line-height|line-break|line-clamp|letter-spacing|word-(?:break|spacing|wrap)|white-space(?:-collapse)?|hyphens|tab-size|vertical-align',
    'text-(?:align|align-last|decoration|decoration-[a-z-]+|indent|transform|overflow|shadow|rendering|justify|underline-[a-z]+|wrap|wrap-[a-z]+|fill-color|stroke|stroke-[a-z]+)',
    'table-layout|caption-side|empty-cells|(?:justify|align|place)-(?:content|items|self)|(?:row-|column-)?gap|columns|column-(?:count|width|fill|span|rule|rule-[a-z]+)',
    '(?:page-)?break-(?:before|after|inside)|orphans|widows|transform(?:-origin)?|rotate|scale|translate|mix-blend-mode|clip|clip-path|(?:osx-)?font-smoothing',
  ].join('|')})$`,
);
const NOT_THESE = /overflow-anchor|overflow-clip-margin/;

const FUNCTIONS = words(`
  rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix calc min max clamp counter counters rect inset circle ellipse polygon
  linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient
  -webkit-linear-gradient -webkit-radial-gradient -webkit-gradient from to color-stop rotate scale scalex scaley
  translate translatex translatey skew skewx skewy matrix repeat minmax fit-content`);

export const isProperty = (name: string) => PROPERTIES.test(name) && !NOT_THESE.test(name);
export const isFunction = (name: string) => FUNCTIONS.has(name);
/** Other ways to ask for a picture. Emails that use one nearly always give a plain url() as well. */
export const isPictureFunction = (name: string) => /^(?:-webkit-|-moz-)?(?:image-set|cross-fade|image|element|paint|src|canvas)$/.test(name);
export const takesPicture = (name: string) => /^(?:-webkit-|-moz-)?(?:background|background-image|list-style|list-style-image|border-image|border-image-source|content)$/.test(name);
export const takesQuotes = (name: string) => /^(?:content|quotes|font|font-family|list-style|list-style-type|grid|grid-template|grid-template-areas)$/.test(name);
/** Can make something bigger, or push it away. */
export const isSize = (name: string) =>
  /^(?:min-)?(?:width|height|block-size|inline-size)$|^(?:padding|margin|border|font|line-height|letter-|word-|text-indent|top|right|bottom|left|gap|row-gap|column-gap|grid|flex)/.test(name) &&
  !name.includes('radius');

/** One of each, in px. The ones that depend on the font are close enough for deciding things by. */
export const PX: Readonly<Record<string, number>> = { px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 37.8, mm: 3.78, q: 0.945, em: 16, rem: 16, ex: 8, ch: 8 };
const OTHER_UNITS = words('% vw deg rad grad turn fr x dpi dpcm dppx');
export const isUnit = (unit: string) => unit === '' || unit in PX || OTHER_UNITS.has(unit);
