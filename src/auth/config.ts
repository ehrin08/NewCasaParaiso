// The public settings built into the browser app. Errors name what is missing and
// never show a value.

export interface AuthConfig {
  supabaseUrl: string;
  supabaseKey: string;
  /** null: no CAPTCHA widget and no token. */
  turnstileSiteKey: string | null;
  /** Shows "Continue with Google". It does not turn Google off in Supabase. */
  googleSignIn: boolean;
}

export function readConfig(env: object): AuthConfig {
  const values = env as Record<string, unknown>;
  const read = (name: string) => {
    const value = values[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const required = (name: string) => {
    const value = read(name);
    if (!value) {
      throw new Error(`Missing ${name}. Add it to .env.local, then restart the app.`);
    }
    return value;
  };
  return {
    supabaseUrl: required('VITE_SUPABASE_URL'),
    supabaseKey: required('VITE_SUPABASE_PUBLISHABLE_KEY'),
    turnstileSiteKey: read('VITE_TURNSTILE_SITE_KEY') || null,
    // Exactly "on": not trimmed, unlike the others.
    googleSignIn: values.VITE_GOOGLE_SIGN_IN === 'on',
  };
}
