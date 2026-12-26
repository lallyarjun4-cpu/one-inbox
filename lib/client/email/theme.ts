// The site's colours, for emails that have none of their own. The frame can't see the site's CSS, so they
// are read here and handed over, again each time they change.

export interface Theme {
  sheet: string;
  ink: string;
  accent: string;
  side: string; // space at the edges
}

/** What the element `readTheme` looks at has to carry. */
export const themeProbe = {
  color: 'var(--ink, #111)',
  backgroundColor: 'var(--sheet, #fff)',
  outlineColor: 'var(--accent, #0b57d0)',
  scrollMarginLeft: 'var(--side, 16px)',
} as const;

/** Through a real element, which gives plain colours back whatever the variables are made of. */
export function readTheme(probe: Element): Theme {
  const style = getComputedStyle(probe);
  return { sheet: style.backgroundColor, ink: style.color, accent: style.outlineColor, side: style.scrollMarginLeft };
}

/** As the --names that the frame's styles use. */
export const themeCss = (theme: Theme): [name: string, value: string][] => [
  ['--sheet', theme.sheet],
  ['--ink', theme.ink],
  ['--accent', theme.accent],
  ['--side', theme.side],
];

/** Calls back whenever the theme may have changed. Returns how to stop. */
export function watchTheme(changed: () => void): () => void {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const marks = new MutationObserver(changed);
  dark.addEventListener('change', changed);
  for (const element of [document.documentElement, document.body]) marks.observe(element, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode'] });
  return () => {
    dark.removeEventListener('change', changed);
    marks.disconnect();
  };
}
