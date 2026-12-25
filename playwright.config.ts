// `npm run test:e2e`: the built app, with its Worker, against the real casa-test
// (decision 0003, section 11). Nothing a test fails on may keep a password, a token or a
// link: no trace, screenshot, video, page snapshot or report file is written.
import { defineConfig } from '@playwright/test';
import { assertCasaTest } from './scripts/lib/guard.ts';

// First: everything below may touch Supabase.
assertCasaTest();
// Stops Playwright saving a snapshot of a failed page, typed values included.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

export default defineConfig({
  testDir: 'tests/e2e',
  // Those run with `npm run test:e2e:standin`, against their own builds.
  testIgnore: '**/standin/**',
  // The run lock, the shared accounts and the clean-up.
  globalSetup: './tests/e2e/global-setup.ts',
  // One shared database, so one test at a time.
  workers: 1,
  fullyParallel: false,
  // A sign-in may have to wait out Supabase's limit, which is counted over 5 minutes.
  timeout: 420_000,
  expect: { timeout: 30_000 },
  // To the console only: other reporters write what was typed into a file.
  reporter: 'list',
  preserveOutput: 'never',
  use: {
    baseURL: 'http://localhost:4173',
    // The Edge already on Windows, so no browser download.
    channel: 'msedge',
    // So that one wait that never ends cannot use up the whole test's time.
    actionTimeout: 60_000,
    navigationTimeout: 60_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
