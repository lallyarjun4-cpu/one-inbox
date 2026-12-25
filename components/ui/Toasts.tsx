import { useEffect } from 'react';
import type { Toast } from '../../lib/client/store.ts';
import { useAppState, useStore } from '../context.tsx';
import { Icon } from './Icon.tsx';

/** Short messages at the bottom of the screen: what was done, with a way to take it back. */
export function Toasts() {
  const toasts = useAppState((state) => state.toasts);
  return (
    <div className="toasts" role="status">
      {toasts.map((toast) => (
        <Item key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function Item({ toast }: { toast: Toast }) {
  const { dismiss } = useStore();
  useEffect(() => {
    const seconds = toast.bad || toast.buttons.length ? 9 : 4;
    const timer = setTimeout(() => dismiss(toast.id), seconds * 1000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  return (
    <div className={toast.bad ? 'toast bad' : 'toast'}>
      {toast.bad && <Icon name="warning" size={20} />}
      <p>{toast.text}</p>
      {toast.buttons.map((button) => (
        <button
          key={button.label}
          type="button"
          onClick={() => {
            dismiss(toast.id);
            button.run();
          }}
        >
          {button.label}
        </button>
      ))}
      {toast.bad && (
        <button type="button" aria-label="Close" onClick={() => dismiss(toast.id)}>
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
