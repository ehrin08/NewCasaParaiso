// The two Supabase clients (decision 0003, section 4), and the parts of each that
// this app uses. Tests stand in for these parts.

import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import type { AuthConfig } from './config.ts';
import { SESSION_KEY } from './session.ts';

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  user: { email?: string };
}

export interface SessionResult {
  data: { session: AuthSession | null };
  error: unknown;
}

/** The client whose session lasts, shared by all tabs. */
export interface MainAuth {
  getSession(): Promise<SessionResult>;
  refreshSession(): Promise<SessionResult>;
  setSession(tokens: { access_token: string; refresh_token: string }): Promise<{ error: unknown }>;
  signOut(options: { scope: 'local' }): Promise<{ error: unknown }>;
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
  updateUser(attributes: { password: string }): Promise<{ error: unknown }>;
  signOut(options: { scope: 'local' }): Promise<{ error: unknown }>;
}

export function createSupabaseClients(
  config: AuthConfig,
  deps: { storage: SupportedStorage; fetch: typeof fetch },
): { main: MainAuth; temporary: () => TemporaryAuth } {
  const create = (auth: Parameters<typeof createClient>[2] & object) =>
    createClient(config.supabaseUrl, config.supabaseKey, {
      ...auth,
      global: { fetch: deps.fetch },
    }).auth;

  const main = create({
    auth: {
      storageKey: SESSION_KEY,
      storage: deps.storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  let count = 0;
  const temporary = () =>
    create({
      auth: {
        // Its own key each time, so two never share anything.
        storageKey: `${SESSION_KEY}.temporary-${++count}`,
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

  return { main, temporary };
}
