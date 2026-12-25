import { expect, test } from 'vitest';
import { Refused } from '../../../scripts/lib/guard.ts';
import { Failed, reason } from '../../../scripts/lib/safe.ts';

const LEAK = 'someone@casa-test.invalid';

test('our own messages are shown', () => {
  expect(reason(new Failed('Push migration 2 first.'))).toBe('Push migration 2 first.');
  expect(reason(new Refused())).toBe('Refused: this is not casa-test.');
});

test.each([
  ['a database error', Object.assign(new Error(LEAK), { code: '23505', detail: LEAK }), 'error 23505'],
  ['an Auth error', Object.assign(new Error(LEAK), { code: 'otp_expired', status: 403 }), 'error otp_expired'],
  ['only a status', Object.assign(new Error(LEAK), { status: 500 }), 'status 500'],
  ['a code that is not a code', Object.assign(new Error('x'), { code: LEAK }), 'unexpected error'],
  ['a plain error', new Error(LEAK), 'unexpected error'],
  ['not an error', LEAK, 'unexpected error'],
])('%s shows no text from outside', (_name, error, expected) => {
  expect(reason(error)).toBe(expected);
});
