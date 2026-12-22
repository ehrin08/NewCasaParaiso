// Puts the parts together. The browser's storage, network and clock are passed in.

import { createAuthActions } from './actions.ts';
import { createApiClient } from './api.ts';
import { createSupabaseClients } from './clients.ts';
import { readConfig } from './config.ts';
import { confirmEmail, type ConfirmInput } from './confirm.ts';
import type { FlowDeps } from './finish-sign-in.ts';
import { createPasswordReset } from './reset.ts';
import { createSessionController, type KeyValueStorage } from './session.ts';

export function createAuthServices(
  env: object,
  browser: { storage: KeyValueStorage; fetch: typeof fetch; now: () => number },
) {
  const config = readConfig(env);
  const clients = createSupabaseClients(config, browser);
  const session = createSessionController({
    auth: clients.main,
    storage: browser.storage,
    now: browser.now,
  });
  const deps: FlowDeps = { temporary: clients.temporary, fetch: browser.fetch, session };

  return {
    session,
    api: createApiClient(deps),
    actions: {
      ...createAuthActions(deps),
      confirmEmail: (input: ConfirmInput) => confirmEmail(deps, input),
      createPasswordReset: (tokenHash: string) => createPasswordReset(deps, tokenHash),
    },
    turnstileSiteKey: config.turnstileSiteKey,
  };
}

export type AuthServices = ReturnType<typeof createAuthServices>;
