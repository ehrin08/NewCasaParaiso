// Supabase allows bursts of 30 sign-ins and 30 link checks per 5 minutes from one address.
// Tests and trials reuse sessions to stay under that, and wait if they still reach it.
import { setTimeout as wait } from 'node:timers/promises';

export async function patiently<T extends { error: { code?: string; status?: number } | null }>(
  call: () => Promise<T>,
  tries = 6,
  pauseMs = 15_000,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    const result = await call();
    const limited =
      result.error?.code === 'over_request_rate_limit' ||
      (result.error?.status === 429 && !result.error.code);
    if (!limited || attempt >= tries) return result;
    await wait(pauseMs);
  }
}
