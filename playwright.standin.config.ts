// Browser tests with stand-ins for Supabase, Cloudflare and our API. No env file, no
// keys and no network: tests/e2e/standin/stand-ins.ts answers everything.

import { defineConfig } from '@playwright/test';
import { APP_OFF, APP_ON, BUILD_ENV } from './tests/e2e/standin/env.ts';

const vite = 'node node_modules/vite/bin/vite.js';
const config = '--config tests/e2e/standin/vite.config.ts';

/** Builds one variant of the app into node_modules/.tmp and serves it. */
const app = (url: string, google: 'on' | 'off') => ({
  command: `${vite} build ${config} && ${vite} preview ${config} --bypass-lock`,
  url,
  env: {
    ...BUILD_ENV,
    STANDIN_GOOGLE: google,
    // Anything but the exact word "on" leaves the button out.
    VITE_GOOGLE_SIGN_IN: google === 'on' ? 'on' : 'ON',
  },
  reuseExistingServer: false,
  timeout: 120_000,
});

export default defineConfig({
  testDir: 'tests/e2e/standin',
  testMatch: '*.spec.ts',
  // Every test has its own browser context and stand-ins, so they can run side by side.
  fullyParallel: true,
  workers: 4,
  use: { baseURL: APP_ON, channel: 'msedge' },
  webServer: [app(APP_ON, 'on'), app(APP_OFF, 'off')],
});
