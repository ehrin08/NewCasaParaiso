// The app as it is built for real, without the Cloudflare plugin: no Worker runs, so
// nothing can reach Supabase from the server, and .wrangler is left alone.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { CASA_TEST_REF } from '../../../scripts/lib/guard.ts';
import app, { securityBuild } from '../../../vite.config.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const google = process.env.STANDIN_GOOGLE === 'on' ? 'on' : 'off';
const outDir = `${root}/node_modules/.tmp/e2e-standin/${google}`;

/** Serves the pages with the headers the build wrote for Cloudflare. */
const builtHeaders: Plugin = {
  name: 'standin-headers',
  configurePreviewServer(server) {
    const headers = readFileSync(`${outDir}/_headers`, 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('  '))
      .map((line) => line.trim().split(/: (.*)/s));
    server.middlewares.use((_request, response, next) => {
      for (const [name, value] of headers) response.setHeader(name!, value!);
      next();
    });
  },
};

export default defineConfig({
  root,
  // A folder with no env files, so a real .env.local can never be read.
  envDir: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react(), securityBuild(CASA_TEST_REF), builtHeaders],
  logLevel: 'warn',
  build: { outDir, emptyOutDir: true, assetsInlineLimit: app.build?.assetsInlineLimit },
  preview: { port: google === 'on' ? 4173 : 4174, strictPort: true },
});
