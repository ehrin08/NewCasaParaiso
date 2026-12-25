import { useEffect } from 'react';

/**
 * The browser's own warning on reload or closing the tab, while `changed`. Moving inside
 * the app never asks (design 0004, section 10).
 */
export function useUnsavedWarning(changed: boolean) {
  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);
}
