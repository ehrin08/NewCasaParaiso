// The 120 minute inactivity rules (decision 0003, section 4). Pure functions:
// the caller passes the time and the stored value.

export const IDLE_LIMIT_MS = 120 * 60_000;
export const WRITE_INTERVAL_MS = 15_000;
/** A stored time further ahead than this cannot be trusted. */
export const FUTURE_TOLERANCE_MS = 60_000;

function readTime(stored: string | null): number | null {
  if (!stored) return null;
  const time = Number(stored);
  return Number.isFinite(time) ? time : null;
}

/** A session with a missing, unreadable or future time counts as expired. */
export function isExpired(now: number, stored: string | null): boolean {
  const time = readTime(stored);
  if (time === null) return true;
  return now - time >= IDLE_LIMIT_MS || time - now > FUTURE_TOLERANCE_MS;
}

export function shouldWrite(now: number, stored: string | null): boolean {
  const time = readTime(stored);
  return time === null || now - time >= WRITE_INTERVAL_MS;
}
