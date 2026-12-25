// The only place the security headers are written: design 0003, section 9. The Worker adds
// them to API answers, and the build writes them into _headers for pages and files, because
// _headers does not apply to Worker answers.
// Strict-Transport-Security waits for HTTPS at deployment (AC-59).

const COMMON_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
};

export const API_HEADERS: Readonly<Record<string, string>> = {
  ...COMMON_HEADERS,
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cache-Control': 'private, no-store',
};

// Scheme, host name, optional port and one optional slash. Nothing that could add a path,
// a sign-in, a wildcard or a second policy directive.
const PLAIN_HTTPS = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?\/?$/i;

/** The origin of a plain https address, or null for anything else. */
export function parseSupabaseOrigin(value: string | undefined): string | null {
  // `$` also matches before a final line break, so refuse white space separately.
  if (!value || /\s/.test(value) || !PLAIN_HTTPS.test(value)) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null; // for example a port over 65535
  }
}

export function pageHeaders(supabaseUrl: string | undefined): Record<string, string> {
  const origin = parseSupabaseOrigin(supabaseUrl);
  // The value is not repeated: build output can end up in shared logs.
  if (!origin) throw new Error('VITE_SUPABASE_URL must be a plain https address.');

  const policy = [
    "default-src 'none'",
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    `connect-src 'self' ${origin}`,
    'frame-src https://challenges.cloudflare.com',
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');

  return { ...COMMON_HEADERS, 'Content-Security-Policy': policy };
}

/** The content of Cloudflare's _headers file: the page headers on every address. */
export function headersFile(supabaseUrl: string | undefined): string {
  const lines = Object.entries(pageHeaders(supabaseUrl)).map(([name, value]) => `  ${name}: ${value}`);
  return ['/*', ...lines, ''].join('\n');
}
