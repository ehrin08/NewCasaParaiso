import { describe, expect, test } from 'vitest';
import { testAccountPassword } from '../../../scripts/lib/test-password.ts';

const of = (length: number, character = 'k') => character.repeat(length);

describe('TEST_ACCOUNT_PASSWORD', () => {
  test.each([of(32), of(72), of(36, 'é')])('accepts %s', (value) => {
    expect(testAccountPassword({ TEST_ACCOUNT_PASSWORD: value })).toBe(value);
  });

  test.each([
    ['missing', undefined],
    ['empty', ''],
    ['31 characters', of(31, 'q')],
    ['31 characters that are 62 bytes', of(31, 'é')],
    ['73 bytes', of(73, 'q')],
    ['37 characters that are 74 bytes', of(37, 'é')],
  ])('refuses %s without printing it', (_name, value) => {
    let message = '';
    try {
      testAccountPassword({ TEST_ACCOUNT_PASSWORD: value });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('TEST_ACCOUNT_PASSWORD');
    if (value) expect(message).not.toContain(value);
  });
});
