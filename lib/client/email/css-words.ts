// Reads CSS into its smallest parts the way browsers do (the CSS Syntax standard), and writes it back in
// one plain spelling. Hostile CSS hides behind odd spellings: u\72l(...) is url(...), comments fit
// anywhere, quotes are left open. After a trip through here only one spelling is left, so the rules in
// css.ts can't be fooled by it, and the browser can't read the result differently from us.

export type Kind =
  | 'word' | 'function' | 'at' | 'hash' | 'string' | 'url' | 'number' | 'space' | 'comment' | 'sign' | 'bad' | 'raw'
  | ':' | ';' | ',' | '(' | ')' | '[' | ']' | '{' | '}';

export interface Part {
  kind: Kind;
  text: string; // the name, what is between the quotes, the address, the digits or the sign
  unit?: string; // of a number, in lower case: 'px', '%', or nothing
}

const PUNCTUATION = ':;,()[]{}';
const NUMBER = /[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?/iy;

const isSpace = (c: number) => c === 32 || c === 10 || c === 9;
const isDigit = (c: number) => c >= 48 && c <= 57;
const isHex = (c: number) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const startsWord = (c: number) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 95 || c >= 128;
const inWord = (c: number) => startsWord(c) || isDigit(c) || c === 45;

export function readCss(css: string): Part[] {
  const source = css.replace(/\r\n?|\f/g, '\n').replaceAll('\0', '\uFFFD');
  const end = source.length;
  const parts: Part[] = [];
  let at = 0;

  const code = (i: number) => (i < end ? source.charCodeAt(i) : -1);
  const isEscape = (i: number) => code(i) === 92 && code(i + 1) !== 10;
  const wordAt = (i: number) => {
    const c = code(i);
    if (c === 45) return startsWord(code(i + 1)) || code(i + 1) === 45 || isEscape(i + 1);
    return startsWord(c) || isEscape(i);
  };
  const numberAt = (i: number) => {
    const j = code(i) === 43 || code(i) === 45 ? i + 1 : i;
    return isDigit(code(j)) || (code(j) === 46 && isDigit(code(j + 1)));
  };

  /** After the backslash: up to six digits of a character's number, or simply the next character. */
  const readEscape = (): string => {
    if (at >= end) return '\uFFFD';
    let digits = at;
    while (digits < at + 6 && isHex(code(digits))) digits++;
    if (digits === at) {
      const char = String.fromCodePoint(source.codePointAt(at)!);
      at += char.length;
      return char;
    }
    const number = parseInt(source.slice(at, digits), 16);
    at = isSpace(code(digits)) ? digits + 1 : digits;
    const impossible = number === 0 || number > 0x10ffff || (number >= 0xd800 && number <= 0xdfff);
    return impossible ? '\uFFFD' : String.fromCodePoint(number);
  };

  const readWord = (): string => {
    let word = '';
    for (;;) {
      const from = at;
      while (inWord(code(at))) at++;
      word += source.slice(from, at);
      if (!isEscape(at)) return word;
      at++;
      word += readEscape();
    }
  };

  const readString = (): Part => {
    const quote = code(at++);
    let text = '';
    for (let from = at; ; ) {
      const c = code(at);
      if (c === quote || c === -1) {
        text += source.slice(from, at);
        at++;
        return { kind: 'string', text };
      }
      if (c === 10) return { kind: 'bad', text: '' }; // a line break ends it: browsers throw such a rule away
      if (c !== 92) {
        at++;
        continue;
      }
      text += source.slice(from, at++);
      if (code(at) === 10) at++;
      else if (at < end) text += readEscape();
      from = at;
    }
  };

  /** Inside url( without quotes, where a space, a quote or a bracket spoils it. */
  const readAddress = (): Part => {
    while (isSpace(code(at))) at++;
    let text = '';
    for (;;) {
      const c = code(at);
      if (c === 41 || c === -1) {
        at++;
        return { kind: 'url', text };
      }
      if (isSpace(c)) {
        while (isSpace(code(at))) at++;
        if (code(at) !== 41 && at < end) break;
      } else if (c === 34 || c === 39 || c === 40 || c < 32 || c === 127 || (c === 92 && !isEscape(at))) {
        break;
      } else if (c === 92) {
        at++;
        text += readEscape();
      } else {
        const from = at++;
        while (inWord(code(at)) || code(at) === 47) at++; // most of an address at once: they can be very long
        text += source.slice(from, at);
      }
    }
    while (at < end && code(at) !== 41) at += isEscape(at) ? 2 : 1;
    at++;
    return { kind: 'bad', text: '' };
  };

  const readWordLike = (): Part => {
    const text = readWord();
    if (code(at) !== 40) return { kind: 'word', text };
    at++;
    if (text.toLowerCase() !== 'url') return { kind: 'function', text };
    let next = at;
    while (isSpace(code(next))) next++;
    // With quotes it is an ordinary function with a string in it.
    return code(next) === 34 || code(next) === 39 ? { kind: 'function', text: 'url' } : readAddress();
  };

  while (at < end) {
    const c = code(at);
    const char = source[at]!;
    if (isSpace(c)) {
      while (isSpace(code(at))) at++;
      parts.push({ kind: 'space', text: ' ' });
    } else if (c === 47 && code(at + 1) === 42) {
      const close = source.indexOf('*/', at + 2);
      at = close < 0 ? end : close + 2;
      parts.push({ kind: 'comment', text: '' });
    } else if (source.startsWith('<!--', at) || source.startsWith('-->', at)) {
      // Word wraps its styles in these. Browsers skip them.
      at += c === 60 ? 4 : 3;
      parts.push({ kind: 'comment', text: '' });
    } else if (c === 34 || c === 39) {
      parts.push(readString());
    } else if (numberAt(at)) {
      NUMBER.lastIndex = at;
      const text = NUMBER.exec(source)![0];
      at += text.length;
      const unit = wordAt(at) ? readWord().toLowerCase() : code(at) === 37 ? (at++, '%') : '';
      parts.push({ kind: 'number', text, unit });
    } else if (c === 35 && (inWord(code(at + 1)) || isEscape(at + 1))) {
      at++;
      parts.push({ kind: 'hash', text: readWord() });
    } else if (c === 64 && wordAt(at + 1)) {
      at++;
      parts.push({ kind: 'at', text: readWord() });
    } else if (wordAt(at)) {
      parts.push(readWordLike());
    } else {
      at++;
      if (PUNCTUATION.includes(char)) parts.push({ kind: char as Kind, text: char });
      else parts.push(c === 92 ? { kind: 'bad', text: '' } : { kind: 'sign', text: char });
    }
  }
  return parts;
}

const byNumber = (char: string) => `\\${char.codePointAt(0)!.toString(16)} `;

/** Letters, digits, - and _ as they are, anything else by its number. */
function writeWord(word: string): string {
  if (/^-?[a-z_][\w-]*$/i.test(word)) return word;
  return [...word]
    .map((char, i) => {
      const plain = /[a-z_]/i.test(char) || (/[\d-]/.test(char) && i > (word[0] === '-' ? 1 : 0)) || (char === '-' && i === 0 && word.length > 1);
      return plain ? char : byNumber(char);
    })
    .join('');
}

/** 1 followed by the unit e3 must not turn into the number 1e3. */
const writeUnit = (unit: string) => (unit === '%' ? unit : /^e[\d-]/.test(unit) ? byNumber('e') + writeWord(unit.slice(1)) : unit && writeWord(unit));

/** `<` and `>` too: this ends up inside a <style>, where `</style` would end it. */
const writeString = (text: string) => `"${text.replace(/[\u0000-\u001F\u007F"\\<>]/g, byNumber)}"`;

export function writeCss(parts: Part[]): string {
  let css = '';
  for (const [i, { kind, text, unit }] of parts.entries()) {
    if (kind === 'word') css += writeWord(text);
    else if (kind === 'function') css += `${writeWord(text)}(`;
    else if (kind === 'number') css += text + writeUnit(unit ?? '');
    else if (kind === 'hash') css += `#${text.replace(/[^\w-]/gu, byNumber)}`;
    else if (kind === 'string') css += writeString(text);
    else if (kind === 'url') css += `url(${writeString(text)})`;
    else if (kind === 'at') css += `@${writeWord(text)}`;
    else if (kind === 'comment') css += '/**/'; // keeps two words apart
    else if (kind === 'sign' && text === '<') css += parts[i + 1]?.text === '=' ? '<' : '< '; // never </ or <!
    else if (kind !== 'bad') css += text;
  }
  return css;
}
