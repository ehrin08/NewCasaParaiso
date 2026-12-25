// What the built app and its Worker send (AC-3, 59, 60). Only a real build and the real
// database can show this.
import { assertCasaTest } from '../../scripts/lib/guard.ts';
import { API_HEADERS, pageHeaders } from '../../shared/security-headers.ts';
import { expect, heading, test } from './browser.ts';

const lower = (headers: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));

test('AC-59 every page address is served with the strict policy, and it is enforced', async ({
  page,
  watch,
}) => {
  const expected = lower(pageHeaders(assertCasaTest().url));
  for (const address of ['/', '/sign-in', '/my-appointments', '/no-such-page']) {
    const response = await page.goto(address);
    expect(response!.status(), address).toBe(200);
    expect(response!.headers(), address).toMatchObject(expected);
  }

  await page.goto('/sign-in');
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  // Something the policy forbids, so that "no violation" elsewhere means something.
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.ranInline = true';
    document.body.append(script);
  });
  await expect.poll(() => watch.violations.length).toBe(1);
  expect(await page.evaluate(() => 'ranInline' in window)).toBe(false);
  watch.violations.length = 0;
});

test('AC-3, 60 health answers from the database, and /api/me refuses without a token', async ({
  request,
}) => {
  const health = await request.get('/api/health');
  // A 503 here is also what a dropped connection to Supabase looks like.
  expect(health.status(), '503: the connection dropped, or casa-test is paused').toBe(200);
  expect(await health.json()).toEqual({ status: 'ok' });
  expect(health.headers()).toMatchObject(lower(API_HEADERS));

  for (const [address, token] of [
    ['/api/me', ''],
    ['/api/me', 'not-a-token'],
    ['/api/home/admin', ''],
  ] as const) {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    const refused = await request.get(address, { headers });
    expect(refused.status(), address).toBe(401);
    expect((await refused.json()).error.code, address).toBe('unauthenticated');
    expect(refused.headers(), address).toMatchObject(lower(API_HEADERS));
    expect(refused.headers()['cache-control'], address).toBe('private, no-store');
  }
});
