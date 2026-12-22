// The two Supabase clients (decision 0003, section 4), and the parts of each that
// this app uses. Tests stand in for these parts.

import { AuthClient, type SupportedStorage } from '@supabase/supabase-js';
import type { AuthConfig } from './config.ts';
import { SESSION_KEY } from './session.ts';

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  user: { email?: string };
}

export interface SessionTokens {
  access_token: string;
  refresh_token: string;
}

export interface SessionResult {
  data: { session: AuthSession | null };
  error: unknown;
}

/** The client whose session lasts, shared by all tabs. */
export interface MainAuth {
  getSession(): Promise<SessionResult>;
  refreshSession(): Promise<SessionResult>;
  setSession(tokens: SessionTokens): Promise<{ error: unknown }>;
  onAuthStateChange(callback: (event: string) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
}

interface CaptchaOptions {
  captchaToken?: string;
}

/** A client that keeps nothing, for signing up, signing in, confirming and resetting. */
export interface TemporaryAuth {
  signUp(credentials: {
    email: string;
    password: string;
    options: CaptchaOptions & { data: { name: string; phone: string } };
  }): Promise<{ error: unknown }>;
  resend(params: {
    type: 'signup';
    email: string;
    options: CaptchaOptions;
  }): Promise<{ error: unknown }>;
  resetPasswordForEmail(email: string, options: CaptchaOptions): Promise<{ error: unknown }>;
  signInWithPassword(credentials: {
    email: string;
    password: string;
    options: CaptchaOptions;
  }): Promise<SessionResult>;
  verifyOtp(
    params:
      | { email: string; token: string; type: 'email' }
      | { token_hash: string; type: 'recovery' },
  ): Promise<SessionResult>;
  getSession(): Promise<SessionResult>;
  /** Only for revoking a session that has been signed out here. */
  setSession(tokens: SessionTokens): Promise<{ error: unknown }>;
  updateUser(attributes: { password: string }): Promise<{ error: unknown }>;
  signOut(options: { scope: 'local' }): Promise<{ error: unknown }>;
}

// The library keeps a session only on a failure it would retry (500 to 504, 520 to 530).
// On a 429 or another status above 504 during a refresh it deletes the session, so the
// main client is told 503 instead. It uses /token for nothing but refreshing.
const keepSessionOnOutage =
  (fetch: typeof globalThis.fetch): typeof globalThis.fetch =>
  async (input, init) => {
    const response = await fetch(input, init);
    const passing = response.status === 429 || response.status > 504;
    return passing && String(input).includes('/auth/v1/token')
      ? new Response(null, { status: 503 })
      : response;
  };

// AuthClient, not createClient: that one subscribes as it is built, which refreshes an
// expired token before the idle check has run.
export function createSupabaseClients(
  config: AuthConfig,
  deps: { storage: SupportedStorage; fetch: typeof fetch },
): { main: MainAuth; temporary: () => TemporaryAuth } {
  const create = (
    options: ConstructorParameters<typeof AuthClient>[0],
    fetch: typeof globalThis.fetch,
  ) =>
    new AuthClient({
      ...options,
      url: `${config.supabaseUrl}/auth/v1`,
      headers: { apikey: config.supabaseKey },
      autoRefreshToken: false,
      detectSessionInUrl: false,
      fetch,
    });

  const main = create(
    { storageKey: SESSION_KEY, storage: deps.storage, persistSession: true },
    keepSessionOnOutage(deps.fetch),
  );

  let count = 0;
  const temporary = () =>
    // Its own key each time, so two never share anything.
    create(
      { storageKey: `${SESSION_KEY}.temporary-${++count}`, persistSession: false },
      deps.fetch,
    );

  return { main, temporary };
}
