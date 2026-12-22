import { describe, expect, test } from 'vitest';
import { Failed } from '../../../scripts/lib/safe.ts';
import { runTrials, type Trial } from '../../../scripts/try-first.ts';

function run(trials: Trial[], migrations: number, cleanUp: () => Promise<void> = async () => {}) {
  const lines: string[] = [];
  return runTrials(trials, migrations, cleanUp, (line) => lines.push(line)).then((code) => ({
    code,
    text: lines.join('\n'),
  }));
}

const pass: Trial = { id: '3', name: 'passes', needs: 0, run: async () => {} };
const fail: Trial = {
  id: '4',
  name: 'fails',
  needs: 0,
  run: async () => {
    throw new Failed('the token was accepted');
  },
};

test('pass and fail are printed, and 6(c) is listed as not run', async () => {
  const { code, text } = await run([pass, fail], 3);
  expect(text).toContain('PASS     3  passes');
  expect(text).toContain('FAIL     4  fails: the token was accepted');
  expect(text).toMatch(/NOT RUN {2}6\(c\).*real email/);
  expect(code).toBe(1);
});

test('a trial that needs a later migration is not run, and says which', async () => {
  let ran = false;
  const later: Trial = { id: '2c', name: 'rights', needs: 3, run: async () => void (ran = true) };
  const { code, text } = await run([pass, later], 1);
  expect(ran).toBe(false);
  expect(text).toContain('NOT RUN  2c  rights: needs migration 3');
  expect(code).toBe(0);
});

describe('cleaning up', () => {
  test('happens after a failed trial, and unknown error text is not printed', async () => {
    let cleaned = false;
    const broken: Trial = {
      id: '5',
      name: 'breaks',
      needs: 0,
      run: async () => {
        throw new Error('secret@casa-test.invalid eyJtoken');
      },
    };
    const { text } = await run([broken, pass], 3, async () => void (cleaned = true));
    expect(cleaned).toBe(true);
    expect(text).toContain('FAIL     5  breaks: unexpected error');
    expect(text).not.toContain('secret@');
    expect(text).not.toContain('eyJ');
    expect(text).toContain('PASS     3');
  });

  test('a clean-up that fails is reported and fails the run', async () => {
    const { code, text } = await run([pass], 3, async () => {
      throw new Failed('1 test account could not be removed.');
    });
    expect(text).toContain('could not be removed');
    expect(code).toBe(1);
  });
});
