import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

/**
 * Runs as the page is left by a full load, and draws the result at once: the browser
 * may keep the page as it then is, and show it again on Back.
 */
export function useOnPageHide(clear: () => void) {
  const latest = useRef(clear);
  useEffect(() => {
    latest.current = clear;
  });
  useEffect(() => {
    const hide = () => flushSync(() => latest.current());
    window.addEventListener('pagehide', hide);
    return () => window.removeEventListener('pagehide', hide);
  }, []);
}
