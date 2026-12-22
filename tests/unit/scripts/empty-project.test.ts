// try:first runs before any push (design 0003, section 14), so an empty casa-test must give
// "not run" for trial 2, never a failure.
import { expect, test } from 'vitest';
import type { AdminClient } from '../../../scripts/lib/accounts.ts';
import { buildTrials, migrationsApplied, runTrials } from '../../../scripts/try-first.ts';
import { fakeDb } from './fake-db.ts';

test('with no schema and no tables, no migration is found', async () => {
  const db = fakeDb(() => [{ one: false, two: false, three: false }]);
  expect(await migrationsApplied(db)).toBe(0);
});

test('trials 3 to 6 run, and every part of trial 2 says which migration it needs', async () => {
  const db = fakeDb();
  const ran: string[] = [];
  // The real list and order; only what each trial does is replaced.
  const trials = buildTrials({ db, admin: {} as AdminClient, email: () => '' }).map((trial) => ({
    ...trial,
    run: async () => void ran.push(trial.id),
  }));
  const lines: string[] = [];
  const code = await runTrials(trials, 0, async () => {}, (line) => lines.push(line));

  expect(ran).toEqual(['3', '4', '5', '6(a)', '6(b)', '6(d)']);
  const text = lines.join('\n');
  expect(text).toMatch(/NOT RUN {2}2a .*needs migration 1/);
  expect(text).toMatch(/NOT RUN {2}2b .*needs migration 2/);
  expect(text).toMatch(/NOT RUN {2}2c .*needs migration 3/);
  expect(text).toMatch(/PASS {5}3 .*apikey.*dummy/);
  expect(text).not.toContain('FAIL ');
  expect(code).toBe(0);
});
