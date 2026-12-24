// The browser tests' build must not turn small files into data: addresses either.
import { expect, test, vi } from 'vitest';
// Loaded here, so that the time it takes is not counted against a test's 5 seconds.
import app from '../../../vite.config.ts';

test('the app’s build never inlines assets', () => {
  expect(app.build?.assetsInlineLimit).toBe(0);
});

test('the stand-in build takes that setting from the app’s config', async () => {
  vi.resetModules();
  vi.doMock('../../../vite.config.ts', () => ({
    default: { build: { assetsInlineLimit: 1234 } },
    securityBuild: () => ({ name: 'x' }),
  }));
  const { default: standin } = await import('../../e2e/standin/vite.config.ts');
  expect(standin.build?.assetsInlineLimit).toBe(1234);
  vi.doUnmock('../../../vite.config.ts');
});
