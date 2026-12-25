import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { CASA_TEST_REF } from './scripts/lib/guard.ts';
import { headersFile, parseSupabaseOrigin } from './shared/security-headers.ts';

// Cloudflare's documented test site keys. They let everyone through, or no one.
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const TURNSTILE_TEST_KEYS = [
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '1x00000000000000000000BB',
  '2x00000000000000000000BB',
  '3x00000000000000000000FF',
];

/**
 * Build only. Stops a build that would ship without the project address or, for any project
 * except casa-test, without a real CAPTCHA key (design 0003, sections 8 and 9), and writes
 * the _headers file for pages and files.
 */
export function securityBuild(casaTestRef: string): Plugin {
  let headers = '';
  return {
    name: 'casa-security-build',
    apply: 'build',
    configResolved(config) {
      const url = config.env.VITE_SUPABASE_URL as string | undefined;
      headers = headersFile(url); // throws when the address is missing or not plain https

      // Only casa-test may be built without a real CAPTCHA key.
      const isCasaTest = parseSupabaseOrigin(url) === `https://${casaTestRef}.supabase.co`;
      const siteKey = ((config.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '').trim();
      if (!isCasaTest && (!siteKey || TURNSTILE_TEST_KEYS.includes(siteKey))) {
        throw new Error(
          'VITE_TURNSTILE_SITE_KEY must be a real Turnstile site key for this project.',
        );
      }
    },
    generateBundle() {
      // Only the browser files are served by address. The Worker sets its own headers.
      if (this.environment.name !== 'client') return;
      this.emitFile({ type: 'asset', fileName: '_headers', source: headers });
    },
  };
}

export default defineConfig({
  plugins: [react(), cloudflare(), securityBuild(CASA_TEST_REF)],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    // Small images must not become data: addresses, which the security policy blocks.
    assetsInlineLimit: 0,
  },
});
