import { useEffect, useState } from 'react';
import { copyText } from '../../lib/client/copy.ts';
import { useStore } from '../context.tsx';
import { Icon } from './Icon.tsx';

/** A promo code you press to copy. */
export function CopyCode({ code, className = 'copy-code' }: { code: string; className?: string }) {
  const store = useStore();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className={className}
      data-copied={copied || undefined}
      onClick={async () => {
        if (await copyText(code)) setCopied(true);
        else store.toast(`Your browser didn’t allow copying. The code is ${code}`, { bad: true });
      }}
    >
      <span className="visually-hidden">Copy the code </span>
      <span className="copy-code-text">{code}</span>
      <span className="copy-code-state" role="status">
        <Icon name={copied ? 'check' : 'copy'} size={18} />
        {copied ? 'Copied' : 'Copy'}
      </span>
    </button>
  );
}
