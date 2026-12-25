import { useEffect, useRef } from 'react';

/** false once the screen is gone, for answers that arrive after it. */
export function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
