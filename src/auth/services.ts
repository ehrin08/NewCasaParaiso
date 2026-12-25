// Puts the parts together. The browser's storage, network and clock are passed in.

import { createAuthActions } from './actions.ts';
import { createApiClient } from './api.ts';
import { createSupabaseClients } from './clients.ts';
import { readConfig } from './config.ts';
import { confirmEmail, type ConfirmInput } from './confirm.ts';
import type { FlowDeps } from './finish-sign-in.ts';
import { createGoogleSignIn } from './google.ts';
import { createPasswordReset } from './reset.ts';
import { createSessionController, type KeyValueStorage } from './session.ts';
import { withTimeLimit } from './time-limit.ts';

export function createAuthServices(
  env: object,
  browser: {
    storage: KeyValueStorage;
    /** This tab only: session storage. */
    tabStorage: KeyValueStorage;
    fetch: typeof fetch;
    now: () => number;
  },
) {
  const config = readConfig(env);
  const fetch = withTimeLimit(browser.fetch);
  const clients = createSupabaseClients(config, {
    storage: browser.storage,
    tabStorage: browser.tabStorage,
    fetch,
  });
  const session = createSessionController({
    auth: clients.main,
    storage: browser.storage,
    now: browser.now,
    async revoke(tokens) {
      const auth = clients.temporary();
      const { error } = await auth.setSession(tokens);
      if (!error) await auth.signOut({ scope: 'local' });
    },
  });
  const deps: FlowDeps = { temporary: clients.temporary, fetch, session };

  return {
    session,
    api: createApiClient(deps),
    actions: {
      ...createAuthActions(deps),
      confirmEmail: (input: ConfirmInput) => confirmEmail(deps, input),
      createPasswordReset: (tokenHash: string) => createPasswordReset(deps, tokenHash),
    },
    turnstileSiteKey: config.turnstileSiteKey,
    google: createGoogleSignIn({
      ...deps,
      google: clients.google,
      enabled: config.googleSignIn,
      tabStorage: browser.tabStorage,
    }),
    googleSignIn: config.googleSignIn,
  };
}

export type AuthServices = ReturnType<typeof createAuthServices>;
