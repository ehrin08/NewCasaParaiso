// The build checks, run through a real Vite build of a two-file app in a temporary folder.
// The folder has no .env files, so the developer's own are never read.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type Plugin } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { CASA_TEST_REF } from '../../../scripts/lib/guard.ts';
import { headersFile } from '../../../shared/security-headers.ts';
import viteConfig, { securityBuild } from '../../../vite.config.ts';

const TEST_REF = 'made-up-test-ref';
const TEST_URL = `https://${TEST_REF}.supabase.co`;
const LIVE_URL = 'https://example-ref.supabase.co';
const REAL_KEY = '0x4AAAAAAAmadeUpSiteKey';

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'casa-build-'));
  writeFileSync(join(root, 'index.html'), '<script type="module" src="/main.js"></script>');
  writeFileSync(join(root, 'main.js'), 'console.log(1);');
});

afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

async function run(url: string, siteKey: string, casaTestRef = TEST_REF) {
  vi.stubEnv('VITE_SUPABASE_URL', url);
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', siteKey);
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [securityBuild(casaTestRef)],
    build: { write: false },
  });
  const [{ output }] = [result].flat() as { output: { fileName: string; source?: unknown }[] }[];
  return output.find((file) => file.fileName === '_headers')?.source;
}

test('writes _headers with the real project address', async () => {
  expect(await run(LIVE_URL, REAL_KEY)).toBe(headersFile(LIVE_URL));
});

test.each(['', 'http://example-ref.supabase.co', 'https://example-ref.supabase.co/rest', 'nonsense'])(
  'fails when the project address is %j',
  async (url) => {
    await expect(run(url, REAL_KEY)).rejects.toThrow('VITE_SUPABASE_URL');
  },
);

describe('the CAPTCHA site key', () => {
  const testKeys = [
    '1x00000000000000000000AA',
    '2x00000000000000000000AB',
    '1x00000000000000000000BB',
    '2x00000000000000000000BB',
    '3x00000000000000000000FF',
  ];

  test.each(['', '   ', ...testKeys])('a build for another project fails with %j', async (key) => {
    await expect(run(LIVE_URL, key)).rejects.toThrow('VITE_TURNSTILE_SITE_KEY');
  });

  test.each(['', testKeys[0]])('a casa-test build allows %j', async (key) => {
    expect(await run(TEST_URL, key)).toBe(headersFile(TEST_URL));
  });

});

// The app's own config must hand the check the same project ref that guards the scripts.
test('the app’s build knows casa-test by the guard’s ref', () => {
  const plugins = (viteConfig.plugins ?? []).flat() as Plugin[];
  const plugin = plugins.find((item) => item.name === 'casa-security-build');
  const check = plugin?.configResolved as (config: object) => void;
  const env = { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' };

  expect(() =>
    check({ env: { ...env, VITE_SUPABASE_URL: `https://${CASA_TEST_REF}.supabase.co` } }),
  ).not.toThrow();
  expect(() => check({ env: { ...env, VITE_SUPABASE_URL: LIVE_URL } })).toThrow(
    'VITE_TURNSTILE_SITE_KEY',
  );
});
