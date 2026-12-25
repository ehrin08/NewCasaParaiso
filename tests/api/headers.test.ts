import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import app from '../../worker/index.ts';
import { ENV, get, json, standIn } from './stand-in.ts';

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Section 9, the API column, written out so a change to the source is noticed.
const EXPECTED = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cache-Control': 'private, no-store',
};

function expectHeaders(response: Response) {
  for (const [name, value] of Object.entries(EXPECTED)) {
    expect(response.headers.get(name), name).toBe(value);
  }
  expect(response.headers.has('Strict-Transport-Security')).toBe(false);
}

test.each<[string, () => Response, string, number]>([
  ['health', () => json(true), '/api/health', 200],
  ['me', () => json({ name: 'A', role: 'admin' }), '/api/me', 200],
  ['home', () => json({ home: 'admin', name: 'A', role: 'admin' }), '/api/home/admin', 200],
  ['refusal', () => json({ code: 'PT403' }, 403), '/api/me', 403],
  ['outage', () => new Response('', { status: 502 }), '/api/health', 503],
  ['unknown address', () => json(true), '/api/nothing', 404],
])('%s carries the security headers', async (_name, answer, path, status) => {
  standIn(answer);
  const response = await get(path);
  expect(response.status).toBe(status);
  expectHeaders(response);
});

test('a missing token answer carries them', async () => {
  const response = await app.request('/api/me', {}, ENV);
  expect(response.status).toBe(401);
  expectHeaders(response);
});

test('a Worker fault carries them', async () => {
  const env = {
    get SUPABASE_URL(): string {
      throw new Error('broken');
    },
  };
  const response = await get('/api/me', 'a.b.c', env);
  expect(response.status).toBe(500);
  expectHeaders(response);
});
