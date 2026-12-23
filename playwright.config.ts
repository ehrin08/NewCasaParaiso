import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // Those run with `npm run test:e2e:standin`, against their own builds.
  testIgnore: '**/standin/**',
  // One shared database, so one test at a time.
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: 'http://localhost:4173',
    // The Edge already on Windows, so no browser download.
    channel: 'msedge',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
