// The made-up values the stand-in builds use. None of them is a secret.

import { CASA_TEST_REF } from '../../../scripts/lib/guard.ts';

export const SUPABASE_URL = `https://${CASA_TEST_REF}.supabase.co`;
export const APP_ON = 'http://localhost:4173';
export const APP_OFF = 'http://localhost:4174';

export const BUILD_ENV = {
  VITE_SUPABASE_URL: SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_standin',
  // Cloudflare's documented test key. The script itself is a stand-in here.
  VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
};
