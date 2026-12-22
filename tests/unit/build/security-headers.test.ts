import { describe, expect, test } from 'vitest';
import { headersFile, pageHeaders, parseSupabaseOrigin } from '../../../shared/security-headers.ts';

const URL_ = 'https://example-ref.supabase.co';

test('pages get the headers and the policy of design section 9', () => {
  expect(pageHeaders(URL_)).toEqual({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; " +
      "img-src 'self'; font-src 'self'; connect-src 'self' https://example-ref.supabase.co; " +
      "frame-src https://challenges.cloudflare.com; manifest-src 'self'; base-uri 'none'; " +
      "form-action 'self'; frame-ancestors 'self'",
  });
});

test('the _headers file applies them to every address, within Cloudflare’s line limit', () => {
  const lines = headersFile(URL_).trimEnd().split('\n');
  expect(lines[0]).toBe('/*');
  expect(lines.slice(1)).toEqual(
    Object.entries(pageHeaders(URL_)).map(([name, value]) => `  ${name}: ${value}`),
  );
  expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(2000);
});

describe('the project address', () => {
  test.each([URL_, `${URL_}/`])('%s is accepted as its origin', (value) => {
    expect(parseSupabaseOrigin(value)).toBe(URL_);
  });

  test.each([
    undefined,
    '',
    'example-ref.supabase.co',
    'http://example-ref.supabase.co',
    'https://user:pass@example-ref.supabase.co',
    `${URL_}/rest/v1`,
    `${URL_}?a=1`,
    `${URL_}#a`,
    `${URL_}?`,
    ` ${URL_}`,
    `${URL_}\n`,
    'https://*.supabase.co',
    'https://example-ref.supabase.co;script-src',
    "https://a'b.supabase.co",
  ])('%j is refused', (value) => {
    expect(parseSupabaseOrigin(value)).toBeNull();
    expect(() => headersFile(value)).toThrow('VITE_SUPABASE_URL');
  });
});
