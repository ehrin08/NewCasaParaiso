import { defineConfig } from 'vitest/config';

// A normal run needs no network and no keys. `--mode db` runs the casa-test database tests.
export default defineConfig(({ mode }) => ({
  test:
    mode === 'db'
      ? { include: ['tests/db/**/*.test.ts'], fileParallelism: false }
      : { include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/api/**/*.test.ts'] },
}));
