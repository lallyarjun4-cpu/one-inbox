// Keeps an email the right size: no wider than the space there is, and its frame exactly as tall as the
// email. All of it happens from out here, because nothing may run inside the frame.
//
// A design that is too wide is made smaller with `transform`, not `zoom`. zoom lays the words out again at
// their new size, and Safari and Chrome then refuse to go under their smallest font, so words spill out of
// their boxes. transform only paints the finished layout smaller, the same everywhere.

import { themeCss, type Theme } from './theme.ts';

const NARROW = 560; // px. A phone, or a narrow column
const SMALLEST = 11; // px on the screen. Small print grows to this
const LEAST = 0.45; // smaller than this helps nobody: the email then slides sideways inside its frame

export interface Fitting {
  stop(): void;
  again(): void;
}

export function keepFitted(frame: HTMLIFrameElement, page: Document, readTheme: () => Theme): Fitting {
  const root = page.documentElement;
  const fitted = new WeakSet<Element>();
  let width = 0;
  let turns: number[] = [];
  let asked = 0;

  const update = (room = root.clientWidth) => {
    if (!room || !page.body) return;
    const turned = room !== width;
    if (turned) {
      for (const [name, value] of themeCss(readTheme())) root.style.setProperty(name, value);
      if (isFlickering(room)) frame.style.maxWidth = `${Math.min(room, width)}px`;
      width = room;
    }
    for (const part of page.querySelectorAll<HTMLElement>('[data-oi-part]')) {
      sizes.observe(part);
      if (part.closest('details:not([open])')) continue; // until somebody opens it
      if (turned || !fitted.has(part) || part.scrollWidth > part.clientWidth + 1) fit(part);
      else closeGap(part);
      fitted.add(part);
    }
    const height = `${Math.ceil(root.getBoundingClientRect().height)}px`;
    if (frame.style.height !== height) frame.style.height = height;
  };

  /** A scroll bar comes, the email gets narrower and so shorter, the scroll bar goes, and so on for ever. */
  const isFlickering = (room: number) => {
    const now = performance.now();
    turns = [...turns.filter((time) => now - time < 1000), now];
    return width > 0 && Math.abs(room - width) < 30 && turns.length > 5;
  };

  // One frame later: changing sizes while the browser reports sizes makes it complain.
  const again = () => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      update();
    });
  };
  const sizes = new ResizeObserver(again);

  const onWindow = () => {
    frame.style.maxWidth = '';
    again();
  };
  // Paper is wider than a phone, and there is no time to wait for a frame.
  const onPrint = () => {
    frame.style.width = '718px';
    update();
  };
  const afterPrint = () => {
    frame.style.width = '';
    update();
  };

  // The frame never scrolls: it is as tall as the email, and scrolling belongs to the page around it.
  root.style.setProperty('overflow', 'hidden', 'important');
  sizes.observe(root);
  window.addEventListener('resize', onWindow);
  window.addEventListener('beforeprint', onPrint);
  window.addEventListener('afterprint', afterPrint);
  update();

  return {
    again,
    stop() {
      cancelAnimationFrame(asked);
      sizes.disconnect();
      window.removeEventListener('resize', onWindow);
      window.removeEventListener('beforeprint', onPrint);
      window.removeEventListener('afterprint', afterPrint);
    },
  };
}

function fit(part: HTMLElement): void {
  part.removeAttribute('style');
  delete part.dataset.oiScale;
  slideSideways(part, false);
  const room = part.clientWidth;
  if (part.dataset.oiPart === 'design') {
    shrink(part, room);
    return;
  }
  for (const table of part.querySelectorAll('[data-oi-wide]')) table.removeAttribute('data-oi-wide');
  if (part.scrollWidth <= room + 1) return;
  // A letter keeps the size of its words. A table that is too wide for the screen slides by itself.
  for (const table of part.querySelectorAll<HTMLElement>('table')) {
    if (!table.parentElement!.closest('table') && table.offsetWidth > table.parentElement!.clientWidth) table.setAttribute('data-oi-wide', '');
  }
  if (part.scrollWidth > room + 1) shrink(part, room);
}

function shrink(part: HTMLElement, room: number): void {
  const smallest = (size: number) => part.style.setProperty('--smallest', `${size}px`);
  smallest(room < NARROW ? SMALLEST : 0);
  let wide = room;
  // Small print gets bigger when the rest gets smaller, and may need more room again. Twice is enough.
  for (let round = 0; round < 3 && part.scrollWidth > wide + 1; round++) {
    wide = part.scrollWidth;
    part.style.width = `${wide}px`;
    smallest(SMALLEST / Math.max(room / wide, LEAST));
  }
  if (wide === room) return;
  const scale = Math.max(room / wide, LEAST);
  // Hebrew and Arabic emails hang from their right edge.
  const isFromRight = getComputedStyle(part.parentElement!).direction === 'rtl';
  part.style.transformOrigin = isFromRight ? '100% 0' : '0 0';
  part.style.transform = `scale(${scale})`;
  part.dataset.oiScale = String(scale);
  slideSideways(part, room / wide < LEAST);
  closeGap(part);
}

/** What is painted smaller still takes up its old height. */
function closeGap(part: HTMLElement): void {
  if (!part.style.transform) return;
  const gap = `${Math.floor(part.offsetHeight * (Number(part.dataset.oiScale) - 1))}px`;
  if (part.style.marginBottom !== gap) part.style.marginBottom = gap;
}

function slideSideways(part: HTMLElement, needed: boolean): void {
  part.parentElement!.style.setProperty('overflow', needed ? 'auto hidden' : 'hidden', 'important');
}
