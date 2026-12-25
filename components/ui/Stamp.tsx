import type { CSSProperties } from 'react';

interface StampProps {
  color: number; // the mailbox's colour, 0 to 11
  name?: string; // whose first letter to print. Left out: a blank stamp
  size?: 'small' | 'large';
}

/** Decoration: always next to the words it stands for. */
export function Stamp({ color, name, size }: StampProps) {
  const style = { '--stamp': `var(--mailbox-${((color % 12) + 12) % 12})` } as CSSProperties;
  return (
    <span className={size ? `stamp ${size}` : 'stamp'} style={style} aria-hidden="true">
      {size === 'small' ? null : letter(name)}
    </span>
  );
}

function letter(name = ''): string {
  const first = name.match(/[\p{L}\p{N}]/u)?.[0];
  return first ? first.toLocaleUpperCase() : '@';
}
