import { describe, expect, test } from 'vitest';
import { isExpired, shouldWrite } from '../../../src/auth/idle.ts';

const now = 1_800_000_000_000;
const minute = 60_000;

describe('when a session has expired', () => {
  test.each([
    ['just active', String(now), false],
    ['119:59 ago', String(now - 120 * minute + 1000), false],
    ['120 minutes ago', String(now - 120 * minute), true],
    ['two days ago (sleep)', String(now - 2 * 24 * 60 * minute), true],
    ['missing', null, true],
    ['empty', '', true],
    ['not a number', 'yesterday', true],
    ['1 minute ahead', String(now + minute), false],
    ['over 1 minute ahead', String(now + minute + 1), true],
  ])('%s', (_name, stored, expired) => {
    expect(isExpired(now, stored)).toBe(expired);
  });
});

describe('the 15 second write limit', () => {
  test.each([
    ['no time yet', null, true],
    ['unreadable', 'x', true],
    ['14.999 s old', String(now - 14_999), false],
    ['15 s old', String(now - 15_000), true],
    ['written a moment ago by a tab with a faster clock', String(now + 500), false],
  ])('%s', (_name, stored, write) => {
    expect(shouldWrite(now, stored)).toBe(write);
  });
});
