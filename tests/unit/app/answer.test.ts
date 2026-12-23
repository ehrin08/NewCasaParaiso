import { expect, test } from 'vitest';
import { asAnswer } from '../../../src/app/answer.ts';

test('an answer comes through unchanged', async () => {
  const answer = { kind: 'ok', data: 1 } as const;
  expect(await asAnswer(async () => answer)).toBe(answer);
});

test('a question that rejects becomes the internal error page', async () => {
  expect(await asAnswer(() => Promise.reject(new Error('quota')))).toEqual({
    kind: 'internal',
    reference: expect.stringMatching(/^B-/),
  });
});
