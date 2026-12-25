import { describe, expect, test } from 'vitest';
import { patiently } from '../../../scripts/lib/rate-limit.ts';
import { takeRunLock } from '../../../scripts/lib/run-lock.ts';
import { fakeDb } from './fake-db.ts';

describe('Supabase limits', () => {
  const answers = (...errors: ({ code?: string; status?: number } | null)[]) => {
    let calls = 0;
    return {
      call: async () => ({ error: errors[Math.min(calls++, errors.length - 1)] }),
      calls: () => calls,
    };
  };

  test.each([
    ['the request limit', { code: 'over_request_rate_limit', status: 429 }],
    ['a 429 without a code', { status: 429 }],
  ])('waits and repeats after %s', async (_name, limited) => {
    const fake = answers(limited, null);
    expect((await patiently(fake.call, 3, 0)).error).toBeNull();
    expect(fake.calls()).toBe(2);
  });

  test.each([
    ['a refusal', { code: 'invalid_credentials', status: 400 }],
    ['the email limit', { code: 'over_email_send_rate_limit', status: 429 }],
  ])('returns %s at once', async (_name, error) => {
    const fake = answers(error);
    expect((await patiently(fake.call, 3, 0)).error).toEqual(error);
    expect(fake.calls()).toBe(1);
  });

  test('gives up and returns the limit', async () => {
    const fake = answers({ status: 429 });
    expect((await patiently(fake.call, 3, 0)).error).toEqual({ status: 429 });
    expect(fake.calls()).toBe(3);
  });
});

describe('the run lock', () => {
  test('is taken when another run lets go', async () => {
    let asked = 0;
    const db = fakeDb(() => [{ locked: ++asked === 2 }]);
    await takeRunLock(db, 3, 0);
    expect(db.statements).toHaveLength(2);
    expect(db.statements[0].text).toContain('pg_try_advisory_lock');
  });

  test('refuses while another run keeps it', async () => {
    const db = fakeDb(() => [{ locked: false }]);
    await expect(takeRunLock(db, 3, 0)).rejects.toThrow('Another database test run');
    expect(db.statements).toHaveLength(3);
  });
});
