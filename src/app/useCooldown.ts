import { useEffect, useState } from 'react';
import { cooldownUntil, type EmailAction, startCooldown } from './carried.ts';
import { secondsLeft } from './screens.ts';

/**
 * The wait before an email can be asked for again, which goes on while the screen is
 * away. `seconds` is 0 when not waiting.
 */
export function useCooldown(action: EmailAction) {
  const [until, setUntil] = useState(() => cooldownUntil(action));
  const [now, setNow] = useState(() => Date.now());
  const seconds = secondsLeft(until, now);

  useEffect(() => {
    if (!seconds) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [seconds]);

  return {
    seconds,
    start() {
      setNow(Date.now());
      setUntil(startCooldown(action, Date.now()));
    },
  };
}
