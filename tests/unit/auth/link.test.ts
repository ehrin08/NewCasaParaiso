import { expect, test } from 'vitest';
import { readLinkToken } from '../../../src/auth/link.ts';

function fakeWindow(hash: string) {
  const replaced: [unknown, string][] = [];
  const win = {
    location: { pathname: '/confirm-email', search: '?a=1', hash },
    history: {
      state: { idx: 3 },
      replaceState(data: unknown, _unused: string, url: string) {
        replaced.push([data, url]);
      },
    },
  };
  return { win, replaced };
}

test('reads the confirm token and removes it from the address at once', () => {
  const { win, replaced } = fakeWindow('#token=0123456789');
  expect(readLinkToken(win, 'confirm')).toBe('0123456789');
  expect(replaced).toEqual([[{ idx: 3 }, '/confirm-email?a=1']]);
});

test('reads the reset token hash', () => {
  const { win } = fakeWindow(`#token_hash=${'ab12'.repeat(14)}`);
  expect(readLinkToken(win, 'reset')).toBe('ab12'.repeat(14));
});

test.each([
  ['#token=', 'confirm'],
  ['#token=abc', 'confirm'],
  ['#token_hash=abc123', 'confirm'],
  ['#token_hash=', 'reset'],
  ['#token_hash=%3Cscript%3E', 'reset'],
  ['#other=1', 'reset'],
] as const)('a broken link %s gives nothing and is still removed', (hash, kind) => {
  const { win, replaced } = fakeWindow(hash);
  expect(readLinkToken(win, kind)).toBeNull();
  expect(replaced).toHaveLength(1);
});

test('no hash: nothing to read or remove', () => {
  const { win, replaced } = fakeWindow('');
  expect(readLinkToken(win, 'reset')).toBeNull();
  expect(replaced).toHaveLength(0);
});
