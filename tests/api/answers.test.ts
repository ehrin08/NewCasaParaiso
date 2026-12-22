import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { json, get, PUBLISHABLE_KEY, standIn, SUPABASE_URL, TOKEN } from './stand-in.ts';

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/health', () => {
  test('answers ok only after the database says true, asking with the public key alone', async () => {
    const calls = standIn(() => json(true));
    const response = await get('/api/health', null);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/health`);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
    expect(calls[0].headers.has('Authorization')).toBe(false);
  });

  test('does not pass a caller token on', async () => {
    const calls = standIn(() => json(true));
    await get('/api/health');
    expect(calls[0].headers.has('Authorization')).toBe(false);
  });
});

describe('GET /api/me', () => {
  test('returns only the name and role, asking with the person’s own token', async () => {
    const calls = standIn(() => json({ name: 'Ana', role: 'customer', email: 'ana@example.com' }));
    const response = await get('/api/me');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: 'Ana', role: 'customer' });
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/get_me`);
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
    expect(calls[0].init.redirect).toBe('manual');
  });
});

describe('GET /api/home/:home', () => {
  test.each([
    ['admin', 'super_admin'],
    ['admin', 'admin'],
    ['reception', 'receptionist'],
    ['therapist', 'therapist'],
    ['appointments', 'customer'],
  ])('%s for %s returns the home, name and role', async (home, role) => {
    const calls = standIn(() => json({ home, name: 'Ana', role, extra: 'no' }));
    const response = await get(`/api/home/${home}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ home, name: 'Ana', role });
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/get_home`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ p_home: home });
  });

  test('leaves the decision about an unknown home to the database', async () => {
    const calls = standIn(() => json({ code: 'PT404', details: 'not_found', message: 'x' }, 404));
    const response = await get('/api/home/nonsense');

    expect(JSON.parse(String(calls[0].init.body))).toEqual({ p_home: 'nonsense' });
    expect(response.status).toBe(404);
  });
});
