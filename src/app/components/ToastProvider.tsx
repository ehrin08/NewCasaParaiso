import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext } from './toastContext.ts';

const SHOWN_MS = 6000;

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const left = useRef(SHOWN_MS);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => close.current(), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - started;
    };
  }, [paused]);

  return (
    <div
      className="toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <p>{message}</p>
      <button type="button" aria-label="Close message" onClick={onClose}>
        Close
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const count = useRef(0);
  const show = useCallback((message: string) => setToast({ id: ++count.current, message }), []);

  return (
    <ToastContext value={show}>
      {children}
      {/* Always on the page, so that a new message is announced. */}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && <Toast key={toast.id} message={toast.message} onClose={() => setToast(null)} />}
      </div>
    </ToastContext>
  );
}
