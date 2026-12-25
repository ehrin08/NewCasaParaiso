import { describe, expect, test } from 'vitest';
import { linkFor, opener } from '../../../scripts/test-link.ts';

const properties = { email_otp: '0123456789', hashed_token: 'abc123DEF_-' };

test('the confirm link carries the code, the reset link the hashed token', () => {
  expect(linkFor('confirm', properties)).toBe('http://localhost:5173/confirm-email#token=0123456789');
  expect(linkFor('reset', properties)).toBe('http://localhost:5173/reset-password#token_hash=abc123DEF_-');
});

describe('a token that could change the address or a command is refused', () => {
  test.each([undefined, '', 'a b', 'a&calc', 'a#b', 'a/../b', 'a"b'])('%j', (value) => {
    expect(() => linkFor('reset', { hashed_token: value })).toThrow('no usable token');
  });
});

test('the browser is started without a shell', () => {
  const url = 'http://localhost:5173/confirm-email#token=1';
  expect(opener('win32', url)).toEqual(['rundll32', ['url.dll,FileProtocolHandler', url]]);
  expect(opener('darwin', url)).toEqual(['open', [url]]);
  expect(opener('linux', url)).toEqual(['xdg-open', [url]]);
});
