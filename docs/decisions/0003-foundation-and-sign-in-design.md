# 0003: Foundation and sign-in design

- **Status:** Accepted by the user. The security review of this design is done and its findings are applied. The screens and Google sign-in code passed their code and security reviews on 2026-12-23. The "Try first" trials that need no real email or Google passed on 2026-12-24 (section 14)
- **Date:** 2026-12-22
- **Builds:** [requirements](../requirements/foundation-and-sign-in.md) ("AC-n", "R-n") and [screen spec](../design/foundation-and-sign-in.md) ("UI n")
- **Added 2026-12-23:** Google sign-in, approved by the user ([requirements](../requirements/google-sign-in.md), "G-n"). Sections 1, 3, 4, 7, 8 and 12 to 15. Not tried with real Google yet
- **Follows:** [0001](0001-stack.md) and [0002](0002-pre-build-decisions.md), which win over the handover

Parts have run against `casa-test` (section 14, results). Nothing has run against real Google. Facts from outside carry a link and were read on 2026-12-22. "Source" means the public Supabase Auth code, release v2.200.0; the version hosted for `casa-test` may differ. **Unconfirmed** items are tested first (section 14).

## Decisions made by the user

The user approved the plan on 2026-12-22, with all four recommendations below. For Q1 the sender is a Gmail account with an app password, added before final testing. They also approved the "Spa specialist" label, the darker focus ring and input borders, and the business name as text in the top bar ([screen spec](../design/foundation-and-sign-in.md)).

| # | Choice | Recommendation |
| --- | --- | --- |
| Q1 | Supabase no longer lets new free projects edit email templates while they use its built-in email ([docs](https://supabase.com/docs/guides/auth/auth-email-templates#hosted-projects)). `casa-test` is new, so our safe links cannot be put in its emails. Add a free sender (custom SMTP) to `casa-test` now? | **Yes, before the manual email checks.** Building can start without it. Without it, AC-12, 13, 25, 26 and 27 cannot be checked by real email. It changes the test email line in 0002 |
| Q2 | Approve the replacement wording in the next section | Yes |
| Q3 | Build CAPTCHA now with test keys? (B3) | Yes, with Cloudflare Turnstile |
| Q4 | Accept what still leaks? Our screens never say whether an account exists, but someone timing the answers may still be able to tell, and someone calling Supabase directly can (section 6) | Yes. No design with the public key removes this |

Decided here, no answer needed: package list, schema, API shape, sessions in browser storage, Playwright for browser tests, and everything else below.

## Approved wording changes

Already applied to the requirements and the screen spec.

| Where | Problem | Replacement |
| --- | --- | --- |
| AC-11 | No maximum password. Supabase stops at 72 **bytes** | Add: "or over 72 bytes (72 plain letters; fewer with accents or emoji)" |
| AC-13, UI 5.3 | Verifying on open lets a stranger's password survive (section 7) and lets email scanners use up the link | AC-13: "Opening that email's link within 60 minutes shows 'Confirm your email'. Entering the account's email and password there verifies the account, signs the person in and opens My appointments. Opening the link alone changes nothing." |
| UI 5.3, states | Same | Replace "Checking" and "Success" with a form: heading "Confirm your email", text "Enter the email and password you signed up with.", Email, Password, CAPTCHA, button "Confirm email". Wrong details: "The email or password is not correct." then "If you did not choose this password, use Forgot password." with that link. Keep the expired, network and limit states; they appear after the button is pressed |
| AC-18 | A used link with the right password is harmless | "Submitting a link that is expired or already used, for an account that is still unverified, shows the 'no longer valid' message and a way to get a new one, and makes no session. If the account is already verified, the right password signs the person in as usual." |
| AC-27 | The link is checked at saving | "Saving a new password from a reset link that was already used changes nothing and shows the 'no longer valid' message." |
| AC-32 | Same | "Saving from an expired link shows the 'no longer valid' message and saves nothing." |
| UI 5.6, "Checking the link" and "Expired or used link" | A link cannot be tested without using it up | "The form shows at once. Whether the link is valid is known only when Save password is pressed. A link with missing parts shows 'Link not valid' at once." |
| UI 5.1, password too long | 72 is bytes, not characters | "This password is too long. Use a shorter one." |
| UI 5.8, 500 help line | A code made in the browser is not in our records | For codes starting `B-`: "Try again. If it keeps happening, tell the spa what you were doing." |

### Answers to the screen spec, section 9

| # | Answer |
| --- | --- |
| 1 | Yes. Both are status 429, but the codes differ: `over_request_rate_limit` is the request limit, `over_email_send_rate_limit` is the email limit ([codes](https://supabase.com/docs/guides/auth/debugging/error-codes)). A 429 with no code counts as a request limit |
| 2 | Yes. Source checks CAPTCHA on sign-up, sign-in, recover **and** resend, but not on using a link, saving a password or refreshing |
| 3 | One function turns every email-sending failure into the "sent" result. See section 6 |
| 4 | Links point to our pages, not to Supabase, and opening one makes no call. See section 5 |
| 5 | A scanner uses up nothing, because nothing happens until a form is submitted. A verified person who opens an old link and types the right password is signed in. Resend for a verified account sends nothing, so keep "Already verified? Sign in." |
| 6 | 72 bytes. Source refuses more. The form measures `new TextEncoder().encode(password).length` |
| 7 | Yes, code `same_password`. Show the UI 5.6 message on the field. The check does not apply to an unverified account whose old password was cleared |
| 11 | Codes from our API are written to the Worker log. Codes made in the browser start with `B-` and are not recorded: a public "record this" address would need its own abuse protection |
| 12 | Yes, with `script-src` and `frame-src` for `https://challenges.cloudflare.com` ([docs](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)). Flexible is at least 300 px wide and 65 px high; compact is 150 x 140 px ([docs](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/)), so reserve 140 px below 340 px. At 360 px the card has about 304 px, which just fits. Test it under our policy |

## 1. Repo, packages, scripts and local files

One package, no workspaces.

```
index.html  package.json  vite.config.ts  wrangler.jsonc  tsconfig*.json
eslint.config.js  vitest.config.ts  playwright.config.ts
shared/    api.ts (contract types), roles.ts (role to home), security-headers.ts
worker/    index.ts (Hono app), supabase.ts (calls api functions), errors.ts
src/       main.tsx, app/ (routes, shells, error pages), auth/ (sessions,
           Supabase calls, error mapping, CAPTCHA), pages/, styles/
supabase/  config.toml, migrations/
scripts/   lib/guard.ts, lib/db.ts (the only database connection), lib/super-admin.ts,
           db-push.ts, test-accounts.ts, make-super-admin.ts, test-link.ts,
           check-no-secrets.ts
certs/     supabase-ca.crt (public certificate, committed)
tests/     unit/, api/, db/, e2e/
docs/setup.md
```

**Runtime packages**

| Package | Reason |
| --- | --- |
| `react`, `react-dom` | Screens (0001) |
| `react-router` | About ten addresses, with Back button and reload |
| `hono` | API (0001) |
| `@supabase/supabase-js` | Browser sign-in, refresh and cross-tab events. The Worker does not use it; one `fetch` helper is enough |

**Development packages**

| Package | Reason |
| --- | --- |
| `vite`, `@vitejs/plugin-react`, `@cloudflare/vite-plugin`, `wrangler` | Build, and run the app and the Worker together ([tutorial](https://developers.cloudflare.com/workers/vite-plugin/tutorial/)) |
| `typescript`, `@types/react`, `@types/react-dom`, `@types/node`, `@types/pg` | Types |
| `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks` | Lint |
| `vitest` | Unit, API and database tests (0001) |
| `@playwright/test` | Tabs, reload, Back button and headers need a real browser. Use the Edge already on Windows (`channel: 'msedge'`), so no browser download |
| `pg` | Database tests and setup scripts. The secret key has no table rights, by design |
| `supabase` | Migrations |

Not used: form, data-fetching, CSS, CAPTCHA wrapper or `.env` libraries. Turnstile's own script needs one small component. Node reads env files itself.

**Versions.** Pin exact versions and commit the lock file. `typescript-eslint` 8.77 accepts TypeScript below 6.1, while the newest TypeScript is 7.1, so pin TypeScript 6.0. This PC has Node 24.15, which meets the stated needs of the packages checked in the npm registry. React Router 8 and Hono 5 are recent major versions: read their current docs, not old examples.

| Script | Does |
| --- | --- |
| `dev` | App and API on `http://localhost:5173`, fixed port |
| `build` | Type-check, build, then `check-no-secrets`. Fails on a bad CAPTCHA key (section 8) |
| `check:secrets` | Runs `check-no-secrets` on the staged files. The Project Manager runs it before every commit |
| `preview` | Serves the built app on `http://localhost:4173` |
| `lint`, `typecheck` | ESLint; `tsc -b` |
| `test` | Unit and API tests. No network, no keys |
| `test:db` | Database tests, one at a time, on `casa-test` |
| `test:e2e` | Builds, previews, runs browser tests one at a time. Needs the shared accounts, and uses about 14 of the 30 sign-ins allowed per 5 minutes |
| `db:push`, `accounts:test`, `admin:make`, `test:link` | Guarded scripts (section 10) |

**Local files.** All are ignored by Git. `docs/setup.md` lists the names, because `.dev.vars*` also ignores an example file.

| File | Names | Secret? | Read by |
| --- | --- | --- | --- |
| `.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_GOOGLE_SIGN_IN` (optional) | No. Anything with `VITE_` is public ([docs](https://vite.dev/guide/env-and-mode)) | Browser build |
| `.dev.vars` | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | No | Worker |
| `.env.casa-test.local` | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `TEST_ACCOUNT_PASSWORD` | **Yes** | Scripts and tests, with `node --env-file` |

- **The Worker gets no secret key in this feature.** Nothing needs it yet.
- `TEST_ACCOUNT_PASSWORD` is random, at least 32 characters, from a password manager, and used nowhere else.
- The `casa-test` publishable key is public by design, but do not commit it. While test CAPTCHA keys are in use, it would let anyone send email through our sender.
- Keep `.dev.vars` present. Without it, Wrangler reads `.env` files into the Worker instead ([docs](https://developers.cloudflare.com/workers/configuration/secrets/)).
- `vite build` copies `.dev.vars` into the output for preview ([docs](https://developers.cloudflare.com/workers/vite-plugin/reference/secrets/)). It holds public values only, and `dist` is ignored.
- Add to `.gitignore`: `node_modules/`, `dist/`, `.wrangler/`, `supabase/.temp/`, `test-results/`, `playwright-report/`, `*.tsbuildinfo`.

`wrangler.jsonc`: `main` is `worker/index.ts`, `assets.not_found_handling` is `"single-page-application"` (AC-5), and `assets.run_worker_first` is `["/api/*"]`, so typing `/api/health` in a browser reaches the API and not the app page ([docs](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)).

## 2. Migrations

| Order | File name after the timestamp | Holds |
| --- | --- | --- |
| 1 | `foundation` | Schemas `app` and `api`, default privileges, schema usage, `app.touch_updated_at`, `api.health` |
| 2 | `people` | `app.new_customer_code`, tables, row-level security, revokes, the two `auth.users` triggers |
| 3 | `access` | `app.require_role`, `app.get_me`, `app.get_home`, their `api` halves, grants |

**Tables.** Only what this feature uses. Later features add their own columns.

| Table | Columns |
| --- | --- |
| `app.profiles` | `id uuid` key (no foreign key, as in the handover), `name varchar(255)`, `email text`, `phone varchar(30)` null, `role` **not null** with the five-value check, `is_active` **not null**, `created_at`, `updated_at`. Unique `lower(email)`. Unique `role` where `role = 'super_admin'` |
| `app.customers` | `id` identity, `user_id` unique, not null, to `profiles` (restrict), `customer_code` unique, `deleted_at`, dates |
| `app.therapists` | `id` identity, `user_id` unique, not null, to `profiles` (restrict), `is_bookable`, `deleted_at`, dates |

Guests, birthdays, notes and online-booking blocks wait for customer records, which also adds invariant U3. **U4 is code, not a constraint:** any change of role must change the customer or therapist record in the same transaction.

### Problems found in the handover SQL

| # | Problem | Fix |
| --- | --- | --- |
| 1 | `alter default privileges` covers only objects made later by the **same database role** | Write `for role postgres`. Supabase says functions made by migrations belong to `postgres` ([docs](https://supabase.com/docs/guides/auth/managing-user-data)). A test reads the real owner and rights |
| 2 | That line also closes functions `postgres` makes in **other** schemas ([docs](https://supabase.com/docs/guides/api/securing-your-api)) | Wanted here. The booking feature must check that `btree_gist` still works |
| 3 | "Run this revoke only once" is easy to get wrong later | Each migration names each new function: revoke from all, then grant |
| 4 | Phone is 30 in the form and 50 in the table, and the trigger **cuts** a long phone, which makes a wrong number | Column is 30. A longer phone is stored as empty. A longer name is cut at 255 |
| 5 | Someone calling Supabase directly can send any name | Control characters become spaces, spaces are trimmed, and an empty name falls back to the part before the `@` |
| 6 | A trigger error cancels the sign-up | The only expected failures are a missing email and a leftover profile. A sign-up without an email **should** fail; phone and anonymous sign-in are off |
| 7 | With no foreign key, deleting a sign-in leaves its profile, and the same email can then never sign up | Clean-up deletes customer or therapist, then profile, then sign-in. Never delete a user only in the dashboard. Account deletion must free the email first |
| 8 | "Not verified" is also the answer when the profile is missing | Separate reasons, because the screens differ |
| 9 | The super admin step commits even when it changes 0 rows | Exactly one row, or roll back (section 10) |
| 10 | `require_role` reads `auth.users` as `postgres` | **Unconfirmed**, but the documented trigger pattern needs similar access. Supabase may change columns there, so only `require_role` and the setup scripts read that table |
| 11 | `raise exception` gives the Worker only text to go on | Add a fixed reason in `detail`. `PT401` and `PT403` become those statuses ([PostgREST](https://docs.postgrest.org/en/v13/references/errors.html)) |
| 12 | `service_role` loses all table rights | Keep that. Tests use `DATABASE_URL` |
| 13 | Unused parts: `btree_gist`, number counters, `pad4`, `legacy_id`, team page and deletion columns | Left out |
| 14 | Setup says `supabase db push`. In the current CLI that targets the **local** database ([CLI](https://supabase.com/llms/cli.txt)) | Use `npm run db:push`, which names the project (section 10) |
| 15 | The role check passes when the list of roles is null | `is not true`, as below |

**The sign-up trigger's core**

```sql
v_name  := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'name', ''),  '[[:cntrl:]]+', ' ', 'g'));
v_phone := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[[:cntrl:]]+', ' ', 'g'));
insert into app.profiles (id, name, email, phone)
values (new.id,
        left(coalesce(nullif(v_name, ''), split_part(new.email, '@', 1)), 255),
        lower(new.email),
        case when char_length(v_phone) between 1 and 30 then v_phone end);
insert into app.customers (user_id) values (new.id);
```

It never reads a role. The second trigger keeps `profiles.email` equal to a changed sign-in email, because a signed-in person can ask Supabase for that change directly.

**Access functions**

```sql
create function app.require_role(variadic p_roles text[]) returns app.profiles
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.profiles;
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = 'PT401', detail = 'unauthenticated';
  end if;
  select p.* into v_me from app.profiles p where p.id = auth.uid();
  if not found then
    raise exception 'You do not have access to this page.' using errcode = 'PT403', detail = 'no_profile';
  end if;
  if not exists (select 1 from auth.users u
                 where u.id = v_me.id and u.email_confirmed_at is not null) then
    raise exception 'Please confirm your email first.' using errcode = 'PT403', detail = 'email_unverified';
  end if;
  if v_me.is_active is not true then
    raise exception 'This account is inactive. Please contact an administrator.'
      using errcode = 'PT403', detail = 'account_inactive';
  end if;
  if (v_me.role = any (p_roles)) is not true then
    raise exception 'You do not have access to this page.' using errcode = 'PT403', detail = 'forbidden';
  end if;
  return v_me;
end; $$;

create function app.get_home(p_home text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.profiles;
begin
  if p_home = 'admin' then           v_me := app.require_role('super_admin', 'admin');
  elsif p_home = 'reception' then    v_me := app.require_role('receptionist');
  elsif p_home = 'therapist' then    v_me := app.require_role('therapist');
  elsif p_home = 'appointments' then v_me := app.require_role('customer');
  else  -- unknown or null: refuse
    raise exception 'We could not find that page.' using errcode = 'PT404', detail = 'not_found';
  end if;
  return json_build_object('home', p_home, 'name', v_me.name, 'role', v_me.role);
end; $$;
```

`is not true` matters. In SQL a comparison with null gives null, and a plain `if not (...)` would then let the person in.

| Function | Returns (json) | May run |
| --- | --- | --- |
| `api.health()` | `true`. Reads no table, so it has no `app` half | `anon` |
| `api.get_me()` and `app.get_me()` | `name`, `role` | `authenticated`; any of the five roles, own record |
| `api.get_home(p_home text)` and `app.get_home(...)` | `home`, `name`, `role` | `authenticated`; roles by home, section 3 |
| `app.require_role(...)`, trigger functions, `app.new_customer_code()` | | Nobody. Called as the owner |

These rows extend the "Function by role" table in the handover (answers N5).

## 3. API contract

### Straight from the browser to Supabase Auth

| Action | Call | CAPTCHA token |
| --- | --- | --- |
| Sign up | `signUp({ email, password, options: { data: { name, phone }, captchaToken } })` | Yes |
| Send it again | `resend({ type: 'signup', email, options: { captchaToken } })` | Yes |
| Sign in; step 1 of confirming | `signInWithPassword({ email, password, options: { captchaToken } })` | Yes |
| Confirm an email, step 2 | `verifyOtp({ email, token, type: 'email' })` with the typed email | No |
| Forgot password | `resetPasswordForEmail(email, { captchaToken })` | Yes |
| Save a new password | `verifyOtp({ token_hash, type: 'recovery' })`, then `updateUser({ password })` | No |
| Google, start | `signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' }, skipBrowserRedirect: true } })`, then `location.assign(data.url)`. No request is made before the page is left | No (section 8) |
| Google, return | `exchangeCodeForSession(code)` | No (section 8) |
| Refresh | Done by the library | No |
| Sign out | `setSession(...)` then `signOut({ scope: 'local' })`, on a temporary client | No |

**Why not through the Worker?** Anyone can call Supabase directly with the public key, so a detour protects nothing. It would also make every visitor share the Worker's IP limit, unless the Worker held the secret key ([forwarding](https://supabase.com/docs/guides/auth/rate-limits)).

### Through the Worker

All JSON, all `GET`. The token goes in `Authorization: Bearer <access token>`.

| Endpoint | Token | 200 response | Other statuses |
| --- | --- | --- | --- |
| `/api/health` | No | `{ "status": "ok" }` | 503 |
| `/api/me` | Yes | `{ "name": string, "role": Role }` | 401, 403, 429, 500, 503 |
| `/api/home/:home` | Yes | `{ "home": Home, "name": string, "role": Role }` | 401, 403, 404, 429, 500, 503 |
| Any other `/api/*` | | | 404 |

| `Home` | Page address | Roles |
| --- | --- | --- |
| `admin` | `/admin` | `super_admin`, `admin` |
| `reception` | `/reception` | `receptionist` |
| `therapist` | `/therapist` | `therapist` |
| `appointments` | `/my-appointments` | `customer` |

Other pages: `/` (goes to the person's home, or to `/sign-in`), `/sign-in`, `/sign-up`, `/check-email`, `/confirm-email`, `/forgot-password`, `/reset-password`, `/google-callback`. Anything else shows 404.

**Errors** always have this shape, plus an `X-Reference-Code` header with the same code:

```json
{ "error": { "code": "forbidden", "message": "You do not have access to this page.", "reference": "7KQ2M9XA" } }
```

| Status | `code` | From |
| --- | --- | --- |
| 401 | `unauthenticated` | No bearer token, or the database API answers 401 |
| 403 | `forbidden`, `account_inactive`, `email_unverified`, `no_profile` | The `details` of a `PT403`. Any other 403 is `forbidden` |
| 404 | `not_found` | Unknown address or home |
| 429 | `rate_limited` | The database API answers 429 |
| 500 | `internal` | Anything else, or a Worker error |
| 503 | `unavailable` | No connection, no answer in 5 seconds, or a 5xx from Supabase's gateway |

- Messages come from a fixed list in the Worker. Supabase's text is never passed on.
- `/api/health` gives 200 only for a real `true`. Every other result is 503.
- The reference is 8 random capital letters and digits, without look-alikes. The Worker logs reference, time, route, status and code. Never tokens, emails or names.

**How AC-42 is refused.** The Worker calls `/rest/v1/rpc/get_home` with the public key in `apikey`, the person's token and `Content-Profile: api`. The database API checks the token's signature and expiry. `app.get_home` then calls `require_role` with that home's roles. The Worker decides nothing about roles, so calling Supabase directly gives the same refusal. A wrong or missing home name is refused by the function itself with 404, for every role.

### Google sign-in

A full-page redirect with PKCE: Google returns a one-time code, which works only with a secret (the verifier) kept in the tab that started. No change to the Worker API, migrations or security policy: leaving the page by script is not limited by our policy, and the exchange goes to the Supabase address already in `connect-src`.

```ts
// src/auth/config.ts: new field of AuthConfig. True only when VITE_GOOGLE_SIGN_IN is `on`.
googleSignIn: boolean;

// src/auth/clients.ts (storage and options: section 4)
export const GOOGLE_STORAGE_KEY = `${SESSION_KEY}.google`;
export interface GoogleAuth {
  signInWithOAuth(credentials: {
    provider: 'google';
    options: {
      redirectTo: string;
      queryParams: { prompt: 'select_account' };
      skipBrowserRedirect: true;
    };
  }): Promise<{ data: { url: string | null }; error: unknown }>;
  exchangeCodeForSession(code: string): Promise<SessionResult>;
  signOut(options: { scope: 'local' }): Promise<{ error: unknown }>;
}
export function createVerifierStorage(tabStorage: KeyValueStorage): KeyValueStorage;
export function createSupabaseClients(
  config: AuthConfig,
  deps: { storage: SupportedStorage; tabStorage: KeyValueStorage; fetch: typeof fetch },
): { main: MainAuth; temporary: () => TemporaryAuth; google: () => GoogleAuth };

// src/auth/finish-sign-in.ts: only the parameter type is wider
export async function discard(auth: Pick<TemporaryAuth, 'signOut'>): Promise<void>;

// src/auth/google.ts (new)
export interface GoogleWindow extends LinkWindow {
  location: LinkWindow['location'] & { origin: string; assign(url: string): void };
  navigator: { onLine: boolean };
}
export interface GoogleDeps extends FlowDeps {
  /** A new client each time. */
  google: () => GoogleAuth;
  enabled: boolean;
}
export type GoogleStartResult =
  | { kind: 'redirecting' }
  | { kind: 'unavailable' }
  | { kind: 'error'; reference: string };
export type GoogleFinishResult =
  | FinishResult
  /** "Google sign-in could not be completed. Please try again." */
  | { kind: 'failed' }
  /** Nothing was done; the stored session is still good. */
  | { kind: 'already_signed_in' };
export interface GoogleSignIn {
  start(win: GoogleWindow): Promise<GoogleStartResult>;
  finish(win: GoogleWindow): Promise<GoogleFinishResult>;
}
export function createGoogleSignIn(deps: GoogleDeps): GoogleSignIn;
```

`createAuthServices` takes `tabStorage: KeyValueStorage` in its `browser` argument (`AuthProvider` passes `window.sessionStorage`), and returns `google: GoogleSignIn` and `googleSignIn: boolean`. `useAuth()` passes both on. Screens call `google.start(window)` and `google.finish(window)`.

**`start`**

1. Dismiss the notice. If `navigator.onLine` is false: `unavailable`. If `enabled` is false: `error` with a `B-` code (no button calls it then).
2. Call `signInWithOAuth` on a new Google client, with `redirectTo` = `location.origin` + `/google-callback`. An error, a throw or no address gives `error`.
3. `location.assign(url)`, then `redirecting`. The button resets on `pageshow` when `persisted` is true, because Back can bring the old page back.

**`finish`**

1. **Before any `await`:** read `code` and `error` from the query and from the hash, then remove both with `history.replaceState(history.state, '', pathname)`. The library also reads the address itself, so this must come first.
2. Not enabled, any `error`, or no `code`: `failed`, without calling Supabase. The text of an error is never shown or trusted, because anyone can write such a link.
3. Exchange the code on a new Google client, through `caught`. Any status from 400 to 499 except 429 is `failed`: missing verifier, expired, used or wrong code, banned. Everything else goes through `mapOtherError`, with `captcha_failed` turned into `failed`.
4. `finishSignIn` with the session and its email. Unless the result is `signed_in`, `discard`. After `signed_in`, never sign the Google client out: that would end the session just handed over.
5. Before returning any `failed`, call `session.check()` first. `active` gives `already_signed_in`; otherwise `failed`.

Two calls while one is running share one promise (`finishing ??= ...finally(...)`, as in `reset.ts`), because React StrictMode runs effects twice. Call it in an effect, not while rendering. It ends by itself: at most three requests of 15 seconds each. **The page must not have its own timer that gives up**, or a late answer could sign someone in behind the Sign in page.

| `finish` result | The page, always replacing the history entry |
| --- | --- |
| `signed_in` | The person's home |
| `already_signed_in` | `/` |
| `failed`, `inactive`, `rate_limited`, `unavailable`, `error` | `/sign-in`, with router state `{ google: result }`. Sign in copies it, clears the router state at once, and shows one alert |
| `unverified`, `no_profile` | As for a password sign-in |

**Too slow at Google.** By source, Supabase forgets a sign-in after 5 minutes and then returns to the **Site URL**, not to our page, with `?error=`. So `/` sends an address with an `error` parameter on to `/google-callback`, query included, and the person sees the usual message.

**What the app cannot catch.** Pressing the button leaves our site at once. If Supabase is down, or Google is off in its settings, the person sees Supabase's own error page and must press Back.

**Unit tests:** the storage rule with the **real** library, start then return on a second client; only the verifier in `tabStorage`, and nothing left there after the exchange; no session in either browser storage before `/api/me` accepts; one exchange for two calls; address cleaned before the exchange; every row above; `inactive` discards; success does not sign out; the setting is off for `ON`, `true` and empty.

## 4. Sessions

| Topic | Design |
| --- | --- |
| Where | Local storage, key `casa.auth`, written by the Supabase library. All tabs share it. No cookies |
| Main client | `persistSession: true`, `autoRefreshToken: false`, `detectSessionInUrl: false`. The library's `AuthClient` alone, because the full client refreshes an expired token as soon as it is made. A 15 second tick runs the idle check, then asks for the session, which refreshes a token near its end. A 429 on refresh is treated as "service not available", because the library would otherwise delete the session (early code review, 2026-12-22) |
| Temporary client | Sign-in, confirming and resetting use a second client that keeps nothing (`persistSession: false`, its own storage key). Its session goes to the main client only after `/api/me` returns 200. **Write `casa.lastActivity` first, then hand the session over.** Otherwise the idle check could see a session without a time and sign the person out. So an inactive person never has a usable session in the browser (AC-22, AC-30) |
| Google client | `flowType: 'pkce'`, `persistSession: true`, `storage: createVerifierStorage(tabStorage)`, `storageKey: GOOGLE_STORAGE_KEY`, and the shared options (no refresh, no reading of the address). **`persistSession` must be true:** with false the library ignores our storage and the verifier is lost when the page is left. The wrapper sends exactly one key, `casa.auth.google-code-verifier`, to session storage and keeps every other key in its own memory, including the session and the library's extra copies of the verifier. The library deletes that key after an exchange. Checked by running auth-js 2.121.0 with a stand-in server; recheck when upgrading, because the library calls this key a transitional copy. A cancelled attempt leaves a useless verifier until the next attempt or until the tab closes |
| Google's own token | Supabase also returns Google's access token. It stays in the Google client's memory. The hand-over passes on only our two tokens |
| Access token life | 15 minutes (900 seconds) |
| Role | Never stored. Each home page asks `/api/home/...` each time it opens, so a changed role or a switched-off account counts at once |

**Inactivity**

1. `casa.lastActivity` in local storage holds the time of the last click, key, touch, scroll or page change. Write it at most every 15 seconds. Background refreshes do not count.
2. **Check before recording.** Every activity handler first tests whether 120 minutes have passed. Otherwise the first click after sleep would revive an expired session.
3. Check at start-up before anything is shown and before any token refresh; on `visibilitychange`, `focus` and `pageshow`; every 15 seconds; and before every API call.
4. Always read the stored time again before signing out, so an idle tab cannot sign out an active one (AC-35).
5. A session with a missing, unreadable or future time (over 1 minute ahead) counts as expired.
6. To sign out, for any reason: store the reason, remove `casa.auth` from local storage at once, and show Sign in with the message. Other tabs hear it from a `storage` event, and find no session at their next action.
7. Then tell the server, through a temporary client that cannot touch the shared storage. The main client's own `signOut` is not used: it refreshes first, and can then remove and revoke a session another tab has just signed in to. If the server cannot be told, the browser is still signed out.

| API answer | The app |
| --- | --- |
| 401 with a stored session | Refresh once and repeat. If refused, clear the session: "Your session has ended. Please sign in again." If the network failed, 503 page and stay signed in |
| 401 without a session | 401 page |
| 403 `account_inactive` | Clear the session, Sign in with the inactive message |
| 403 `email_unverified` | Clear the session, Check your email |
| 403 `no_profile` | 403 page with "Sign out" |
| 403 `forbidden` | 403 page, still signed in |

**After a reset,** source shows that saving a password ends every other session of that person. The other browser cannot refresh, so it is out within 15 minutes (AC-31). A token already issued keeps working until then.

**What this cannot protect against**

- A token copied out of the browser is not stopped by the inactivity rule. The access token dies in 15 minutes, but a copied refresh token works until sign-out, a reset, or the account is switched off.
- A stolen recent session can still change the password directly at Supabase. "Secure password change" asks for an emailed code only when the session is over 24 hours old ([docs](https://supabase.com/docs/guides/auth/password-security)). "Require current password" would close this, if the reset test passes with it on (section 12, row 3). Either way the owner recovers the account with "Forgot password?", which ends all other sessions.
- Someone with the unlocked device, or anyone who can edit local storage, can extend the 120 minutes.
- A malicious script on our page could read the tokens. The content security policy is the main defence.
- If sign-out happens offline, or the tab closes at the same moment, the server session stays until a later reset. Its tokens are no longer stored in the browser.
- Session time limits on the server need the Pro plan ([docs](https://supabase.com/docs/guides/auth/sessions)).

## 5. Email links

**Templates.** Ready to paste: [email templates](../design/email-templates.md) ([variables](https://supabase.com/docs/guides/auth/auth-email-templates)):

| Template | Content |
| --- | --- |
| Confirm sign up | One link: `{{ .SiteURL }}/confirm-email#token={{ .Token }}` |
| Reset password | One link: `{{ .SiteURL }}/reset-password#token_hash={{ .TokenHash }}` |
| Change email address | No link and no code. Text: "Someone asked to use this address for a Casa Paraiso account. Email changes are not available this way. You can ignore this message." |
| Magic link, Invite user | No link and no code, until a feature needs them. Text: "This type of email is not in use. You can ignore this message." |
| Reauthentication | Leave as it is. Its code goes to the account's own address and only allows a password change |

- **No template may contain `{{ .ConfirmationURL }}`.** That link acts as soon as anyone or anything opens it.
- **Why "Change email address" is emptied:** anyone with an account can ask Supabase to change its address to someone else's. With the default template, that person's click would attach their address to the stranger's account.
- **Why the two links differ:** the sign-up token works only together with an email address, so our page can insist on the address whose password was just proven. The reset link needs no such match, because the person there replaces the password.
- The part after `#` is not sent to any server. The page reads it, then removes it from the address bar, before loading Turnstile.
- **Any device:** the token needs nothing from the browser that asked for it. During local development the link points to `localhost`, so it opens only on this PC. Check a real phone after the first deployment.
- **Scanners:** opening the page uses nothing up.
- **Life:** one setting, "Email OTP Expiration", covers both. Set 3600 seconds.
- **Length:** set 10 digits, the most source allows. A stranger who signed up with someone else's email knows the password and could try to guess the code. Ten digits, one hour and 30 tries per 5 minutes per IP address make that hopeless; six digits are much weaker.

**Confirm email** (after pressing the button)

| Step | Result | Next |
| --- | --- | --- |
| 1. Sign in with the typed email and password | `invalid_credentials` | Wrong details message. **The link is not used** |
| | Success | Already verified. Continue as a normal sign-in |
| | `email_not_confirmed` | The password is right. Go to step 2 |
| 2. `verifyOtp` with the typed email and the link's token | `otp_expired` | "No longer valid". This is also the answer when the token belongs to another account, and then nothing changes on either account |
| | Session | Check that its email equals the typed one. If not, discard it and show "no longer valid". Then `/api/me`, then home |

**Never check only afterwards.** If the token alone chose the account, the wrong account would already be verified by the time the app compared emails.

**Reset password** (after pressing Save): `verifyOtp`, `updateUser`, `/api/me`, then home. If `updateUser` fails (same password, network), keep the temporary session in memory so the person can press Save again. Closing the page then loses the link, and they ask for a new one. From source, an unverified account has **no** password between the two steps, so a stranger's password never works on a verified account. "Try first" item 6 proves this before the screen is built.

**Tests without email:** the admin call `generateLink` returns `email_otp` and `hashed_token` and, from source, sends nothing. Tests build the confirm link from `email_otp` and the reset link from `hashed_token`. `npm run test:link` does the same for a person: it opens the right page in the browser and does not print the link.

## 6. Never revealing accounts

What Supabase answers, from source unless linked:

| Call | No account | Verified account | Unverified account |
| --- | --- | --- | --- |
| Sign up | 200, account made, email sent | 200 with a made-up user and an **empty `identities` list**. Nothing changes, no email | 200 and a new email. **The first password stays.** Within 60 seconds: 429 `over_email_send_rate_limit` |
| Same, built-in email, not a team address | 400 `email_address_not_authorized`, **and the account is not created** | 200 | 400 |
| Recover | 200 | 200 and an email, or an email error | Same as verified |
| Resend | 200 | 200, no email | 200 and an email, or an email error |
| Sign in, wrong password | 400 `invalid_credentials` | Same | Same |
| Sign in, right password | | Session | 400 `email_not_confirmed` |

So the raw answers do differ. One function, `src/auth/errors.ts`, decides what the screens show:

| Supabase answer | Sign up, resend, recover | Sign in, confirm |
| --- | --- | --- |
| Success | "Sent" screen. Never look at `identities` | As section 5 |
| `over_email_send_rate_limit`, `email_address_not_authorized`, `user_already_exists`, or a 500 whose message starts with "Error sending" | **Same "sent" screen** | n/a |
| `email_address_invalid` | Sign up: email field message. Others: "sent" | n/a |
| `over_request_rate_limit`, or 429 without a code | 429 text | 429 text |
| `captcha_failed` | CAPTCHA message | CAPTCHA message |
| `weak_password` | Sign up and saving a new password: "This password is not accepted. Choose a different one." (proposed). Others: 500 text | n/a |
| `validation_failed` | Sign up: email field message, because the form already checks the password. Resend, recover: "sent". Saving a new password: as `weak_password` | n/a |
| `invalid_credentials`, `user_banned` | n/a | "The email or password is not correct." |
| Network error, no answer in 15 seconds, or any status above 500 | 503 text | 503 text |
| Anything else | 500 text with a `B-` code | Same |

**Consequences**

- On `casa-test` with built-in email, a non-team sign-up shows "Check your email" but **no account exists**. Developers must know this.
- When the email limit is hit in real use, a new customer sees "Check your email" but was not saved, so "Send it again" cannot help. They must sign up again. The real sender's limit must therefore be high enough. This is the price of hiding.
- The "Error sending" text is matched by words. If Supabase changes it, the screen shows the 500 text, which could hint at an account during an email outage only.
- **Remaining leak:** our screens never say whether an account exists. Someone timing the answers, even through our screens, may still be able to tell, and someone reading raw answers can. A signed-in person can also learn it by asking Supabase to change their email to that address (`email_exists`). CAPTCHA and IP limits slow this down. Hiding it fully would need sign-up to stop using the public key.
- `user_banned` is returned **before** the password is checked, so a ban reveals an account. This feature bans nobody. The user accounts feature should switch `is_active` off and end sessions, and reconsider the handover's ban.

## 7. Sign-up with someone else's email

**The attack.** A stranger signs up with Ana's email and a password only the stranger knows. Ana gets the email and opens the link.

| Way in | Does the stranger's password survive? |
| --- | --- |
| Supabase's default link | **Yes.** Source confirms the email and leaves the password |
| Ana signs up again with her own password | **Yes.** Source keeps the first password and ignores hers |
| Ana uses "Forgot password?" | No. She sets a new one. The newest release (v2.200.0) also clears any password set before the email was verified |

**Prevention.** Our confirm page uses the link only after the password is proven right (section 5). Ana does not know the stranger's password, so the account stays unverified and the stranger stays locked out. The page sends her to "Forgot password?", which proves the email and replaces the password. The stranger never sees the link. No extra table, trigger or secret key is needed.

**Left over**

- The name and phone the stranger typed stay on the profile. Ana cannot fix them until My profile exists, which must come before real customers.
- This depends on the custom templates. With default links the attack works. All templates are a launch gate (section 15).
- **Invitations, later.** By source, inviting an email that a stranger already registered keeps the stranger's password. The user accounts feature must test that an invitation never leaves that password working **before** it gives a staff role.
- Someone can send another person a reset link for the **sender's own** account. The victim would then set a password on, and be signed in to, the sender's account. There is nothing to type into it yet. Recheck when My profile is built.

### Google sign-in

**The attack.** The same stranger signs up with Ana's email and never verifies it. Ana then uses "Continue with Google", which verifies the account.

| Earlier account with that email | Result, from source |
| --- | --- |
| None | New customer. The sign-up trigger takes the Google name; the phone is empty |
| Verified | Google is added to it. Its password, role and profile name stay. The trigger runs only when a sign-in is created, so later Google names never reach the profile |
| Unverified | In one transaction, Supabase clears the password, replaces the sign-up data, removes the other sign-in methods, verifies the email and cancels every emailed link. A reset **code** asked for earlier is not cancelled (see "Left over") |
| Google says the email is not verified | No session. `failed` |

**Protection.** The [docs](https://supabase.com/docs/guides/auth/identities#how-auth-links-identities) promise only that unconfirmed identities are removed. The cleared password is in the source of v2.200.0 and is **Unconfirmed** on `casa-test`. "Try first" item 9 must pass before the button is turned on.

- **The button is not the lock.** Once Google is on in Supabase, anyone with the public key can use it, whatever `VITE_GOOGLE_SIGN_IN` says. If item 9 fails, turn Google off in Supabase too.
- **Someone else's code:** a link carrying another person's code fails, because this tab has no matching verifier. So nobody can be signed in to a stranger's account this way.

**Left over**

- The stranger's name and phone stay on the profile until My profile exists, as above. The sign-up data in `auth.users` is replaced, the profile is not.
- Supabase refreshes the Google name, email and picture address in the sign-in's metadata at every Google sign-in. The app never reads them, and must never use them for rights. The privacy notice must mention them.
- Staff can use Google too. Their access is then as safe as their Google account.
- By source (v2.200.0), claiming an account with Google deletes every one-time token, so no emailed link works any more. It does not clear `users.recovery_token`. If someone asked for a password reset before the claim, its 10-digit code still works when typed with the email, until it expires (3600 seconds), is used, or is replaced. **Accepted** by the Tech Lead and the Security Reviewer on 2026-12-25: only people who can read the owner's mailbox, or the sending mailbox, ever see that email, and they could have used its link anyway. The code can be worked out from the link, so hiding it from the email is not the protection. Anyone can cause the same kind of code on any account by asking for a reset. **Conditions:** Email OTP length is 10, expiration is 3600 or less, the limit on link checks is not raised, neither the Reset password nor the Magic link template contains `{{ .Token }}`, and a reset link is never logged, printed or shared, even when used.

## 8. CAPTCHA

**Recommendation: build now, with Turnstile.**

| Question | Answer |
| --- | --- |
| Always-pass test keys? | Yes. Site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`, on any domain including `localhost` ([docs](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)). They are public, not secrets |
| Do they work with Supabase? | By source, yes: Supabase passes the secret to Cloudflare and checks only `success`. **Unconfirmed** until the dashboard accepts the test secret |
| Automated tests | Browser tests use the test site key. Node tests send `XXXX.DUMMY.TOKEN.XXXX`, the documented dummy token |
| Configuration | Secret in the Supabase dashboard. Site key in `VITE_TURNSTILE_SITE_KEY`. No site key means no widget and no token |
| Build check | A build for any project except `casa-test` fails if the site key is missing or is one of Cloudflare's documented test keys |
| Launch | Real site key and secret for `casa-prod`. A sign-in with the dummy token must be refused there |

**Test keys protect nothing, and the Gmail sender makes that matter.** With both on, anyone who has the `casa-test` address and publishable key can send our emails to strangers. So:

- keep the key out of Git, and the hourly email limit at 30 or lower;
- before any site that uses `casa-test` is deployed, switch to a real Turnstile secret and site key, **or** turn off custom SMTP and new sign-ups. The Project Manager puts this in the deployment request;
- prefer the real Turnstile secret. Turning off custom SMTP may bring the default templates back (**unconfirmed**). If it is turned off, check the templates again before anyone signs up.

The component loads Cloudflare's script only on pages that need it, renders explicitly, and resets after each submit. Confirming an email uses one token, for the sign-in step.

**Google sign-in has no CAPTCHA.** By source, Supabase does not check one when Google sign-in starts or returns, and skips it for the code exchange. **Unconfirmed** on `casa-test`. This is acceptable: it needs a real Google account, tries no password and sends no email. The exchange counts towards the same limit per IP address as password sign-ins.

## 9. Security headers

`shared/security-headers.ts` is the only place they are written. A few lines in `vite.config.ts` use it to write `_headers` into the client build, with the real project address. The Worker imports the same file. Both are needed, because `_headers` does not apply to Worker answers ([docs](https://developers.cloudflare.com/workers/static-assets/headers/)).

| Header | Pages and files | API |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | Same |
| `X-Frame-Options` | `SAMEORIGIN` | Same |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Same |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Same |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | Same |
| `Content-Security-Policy` | Below | `default-src 'none'; frame-ancestors 'none'` |
| `Cache-Control` | Cloudflare default | `private, no-store` on **every** API answer |
| `Strict-Transport-Security` | Not yet (AC-59) | Not yet |

```
default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self';
img-src 'self'; font-src 'self'; connect-src 'self' https://<project-ref>.supabase.co;
frame-src https://challenges.cloudflare.com; manifest-src 'self'; base-uri 'none';
form-action 'self'; frame-ancestors 'self'
```

It is one line in the real file. The build fails if the project address is missing or is not a plain `https` address.

- Set Vite's `assetsInlineLimit` to 0, so small images do not become `data:` addresses.
- No inline scripts or styles in `index.html`, and no `style` attributes (UI 1).
- **Development:** `npm run dev` leaves out the content security policy on pages, because Vite's live reload adds inline scripts. The other headers may be missing on pages there too. API answers have them all. Browser tests always run on the built app, where the policy is real.
- Any policy violation fails the browser tests.

## 10. Super admin step, test accounts and the guard

**Guard (`scripts/lib/guard.ts`).** The first line of every script and database or browser test that touches Supabase.

1. The `casa-test` project ref is a constant in the code. It is not secret; it is part of the public address.
2. `SUPABASE_URL` must be exactly `https://<ref>.supabase.co`.
3. `DATABASE_URL` must be the user `postgres.<ref>` on a `*.pooler.supabase.com` host, or the user `postgres` on `db.<ref>.supabase.co`. Port 5432. **No query parameters at all:** the `pg` library lets `?host=` replace the checked host, and `?sslmode=` replace our TLS settings ([source](https://github.com/brianc/node-postgres/blob/master/packages/pg-connection-string/index.js)).
4. Anything else, or a missing value, stops with "Refused: this is not casa-test." It never prints the value.

**Database connection (`scripts/lib/db.ts`).** Every script and test connects through this one helper. It runs the guard, splits the address into host, port, user, password and database, and passes TLS settings with the certificate in `certs/supabase-ca.crt`. Node then checks both the certificate and the host name. `rejectUnauthorized: false` is never allowed; a lint rule bans it and any other import of `pg`. The user downloads the certificate once (section 12). It is public, so it is committed.

**Migrations (`npm run db:push`).** After the guard, the script starts the installed CLI directly, without a shell, with these arguments:

```
db push --remote=<casa-test ref> --dry-run     first: must show the ref on its "Target:" line, else stop
db push --remote=<casa-test ref>               then: the person reads the target and confirms
```

- **No database password is used.** By the CLI's source (v3.7.0), a project named by ref gets a temporary login through `npx supabase login` when no password is supplied. The script removes every `PG*` setting, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROFILE` from the CLI's environment, so a stray one cannot change the login or weaken TLS. Nothing secret is in the arguments, the process list or the output.
- **TLS:** the CLI carries Supabase's own certificates and requires TLS that matches them ([source](https://github.com/supabase/cli/blob/v3.7.0/apps/cli/src/command-internal/supabase-tls.ts)). It does not compare the host name, which our own helper does. That is acceptable, because an attacker would need a server certificate issued by Supabase.
- **We do not use `--db-url`, which the security review suggested as the fallback.** It is deprecated ([CLI](https://supabase.com/llms/cli.txt)), and it puts the password in the process list, which other programs on Windows can read. The CLI refuses a separate password with a database address. The fallback is our own runner: it applies the same files through `scripts/lib/db.ts` and records them in the CLI's history table.

**Super admin step.** `npm run admin:make` asks for the email when run and does not store or print it. In one transaction it:

1. sets `super_admin` on the active profile whose sign-in has that email and is verified;
2. deletes that person's customer record;
3. commits only if exactly one profile changed. Otherwise it rolls back and prints "0 accounts changed."

A second super admin breaks the unique index: roll back and print "There is already an owner account." The work is a function without its own commit, so tests can roll it back.

**On `casa-prod`,** which a separate reviewed change allows at launch, in this order:

1. Check **all** email templates (section 5).
2. The owner signs up, then completes "Forgot password?" from their own mailbox, and signs in with the new password. This removes any password a stranger may have set.
3. Run the step straight after.

Never run it on an account that was verified while a default template was active.

**Test accounts.** `npm run accounts:test` makes `owner`, `admin`, `reception`, `therapist`, `customer`, `inactive` and `unverified`, all at `@casa-test.invalid`, an ending that can never receive mail. It uses the admin API with `email_confirm`, so nothing is sent. It creates only what is missing, resets the password to `TEST_ACCOUNT_PASSWORD`, then sets role, active flag and customer or therapist record in one transaction. `owner` uses the super admin function. A second run changes nothing else.

- The script and the tests refuse a missing `TEST_ACCOUNT_PASSWORD` or one under 32 characters (or over 72 bytes, Supabase's limit). They never print it.
- An account made for a single test gets its own new random password.

`check-no-secrets` runs before every commit, on the staged files (`npm run check:secrets`, by the Project Manager; no Git hook, because other work shares this folder), and in every build, on Git-tracked files and `dist`. It prints file names only. It looks for:

- `sb_secret_` keys, `sbp_` access tokens, older `service_role` tokens, and database addresses with a password;
- when `.env.casa-test.local` exists, the exact values of `SUPABASE_SECRET_KEY`, `DATABASE_URL`, the password inside it (encoded and decoded) and `TEST_ACCOUNT_PASSWORD`;
- `sb_publishable_` keys, in Git files only. They are expected in `dist`.

It matches full-length values, so examples such as `sb_secret_...` in documents pass.

## 11. Tests

| Type | Runs on | Covers |
| --- | --- | --- |
| **U** Unit | Vitest in Node | Validation, idle rules with a fake clock, error mapping, headers, guard, TLS settings, `check-no-secrets`, build key check |
| **A** API | Vitest, Hono's request helper, a stand-in for Supabase | Status mapping, error shape, headers, timeouts |
| **D** Database | Vitest on `casa-test`, one file at a time | Rights, triggers, functions, real Auth and data API answers |
| **E** Browser | Playwright with Edge on the built app, one worker | Screens, tabs, sessions, headers. Supabase answers are replaced where a real one would send email |
| **M** Manual | A person | Real email, setup, look and feel |

**One shared database**

- D and E runs take a Postgres advisory lock first, so two people cannot run at once. This needs the **session** pooler (port 5432), not the transaction pooler.
- Each test makes its own accounts, `t-<run>-<n>@casa-test.invalid`, and removes them afterwards. The next run also removes leftovers over an hour old.
- Tests that switch an account off or change a role use their own accounts, not the shared seven.
- Super admin tests move `owner` aside, run and **roll back** in one transaction.
- Sign in once per role and reuse the session. The limits are 30 link checks per 5 minutes and bursts of 30 sign-ins per IP address ([limits](https://supabase.com/docs/guides/auth/rate-limits)).

| AC | Type | Note |
| --- | --- | --- |
| 1, 2, 7 | M | AC-7 is tried first |
| 3 | A, D | |
| 4 | A | Wrong address, timeout, error body |
| 5 | E | |
| 6 | U | |
| 8, 9 | D | Real tokens for five roles, plus none. Also as the database roles directly |
| 10 | A, D | |
| 11 | U, E | |
| 12 | M | Needs Q1 |
| 13 | M, E | E uses a generated link |
| 14, 15 | D | Real sign-up path through `generateLink` |
| 16 | D, E | D: real call for a verified account, which sends nothing. E: stand-ins for the rest |
| 17 | U, E | Stand-ins |
| 18 | D, E | A used link is real. An expired one is a stand-in |
| 19 to 22 | E | AC-21 and 22 also D |
| 23 | E | Includes the browser's Back cache |
| 24 | U, E | Stand-in 429 |
| 25, 26, 27 | M, E | E uses generated links |
| 28 | D, E | D: unknown email is real. Others are stand-ins |
| 29, 30, 31 | D, E | AC-31: the other browser's refresh is refused at once |
| 32 | E | Stand-in |
| 33 to 37 | U, E | Fake clock, two tabs |
| 38 | E, D | |
| 39 to 41 | E | |
| 42 | A, D | All 20 role and home pairs, no token, bad token, and directly at Supabase |
| 43, 44, 45 | E | |
| 46, 47, 48 | D | Rolled back |
| 49, 50 | M | |
| 51, 52 | E, A | |
| 53, 54 | M | |
| 55, 56 | D | Runs the script twice |
| 57 | D | Counts test records after a run |
| 58 | U | Wrong addresses for both values |
| 59 | A, E | Every screen, with no policy violation |
| 60 | A | |

**Security tests beyond the criteria.** All stay in the suite permanently.

| Test | Type |
| --- | --- |
| Role check: a null list, an empty list and a list holding only null all refuse. `api.get_home` called directly with null and with `nonsense` is refused for all five roles | D |
| Catalog: functions in `app` and `api` that `public`, `anon`, `authenticated` or `service_role` may run match an exact list. Every `security definer` function has an empty `search_path`. Every `app` table has row-level security, no policies, and no rights for those roles | D |
| Unverified account with password P1: `verifyOtp` with a reset token, then stop. The email is verified and P1 gives `invalid_credentials`. Then `updateUser` to P2: P2 works, P1 fails | D |
| Verified account with two sessions: after `updateUser` in one, the other's refresh is refused | D |
| Unverified accounts A and B: B's email with A's token is refused and both stay unverified. A's token then still works for A | D |
| `email_otp` has the length set in the dashboard | D |
| Reset works with the password-change settings of section 12, row 3. Record what an ordinary session can do: a new one, and one without the current password | D |
| Guard refuses `?host=`, `?sslmode=disable` and any other query parameter. Test password missing or too short is refused, and never printed | U |
| `check-no-secrets` finds each kind of secret, and prints only the file name | U |
| A build for another project fails without a site key, and with each documented test key | U |
| `casa.lastActivity` is stored before the session is handed over | U |
| A signed-in person asks Supabase directly to change their email to a second mailbox. Neither message has a usable link or code, and the sign-in and profile emails stay the same | M, needs the Gmail sender |
| "Try first" 6(c): the reset check on an account made by a real sign-up | M, needs the Gmail sender |

## 12. Dashboard checklist for `casa-test`

For the user. Names come from the linked docs; a label may differ slightly on screen. Check that the project name says **casa-test** before every change. Never paste keys into chat.

**Before building**

| # | Where | Do |
| --- | --- | --- |
| 1 | Authentication > Users | Check the list is empty. If not, stop and tell the Project Manager |
| 2 | [Authentication > Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers) | Allow new users to sign up: on. Anonymous sign-ins: off. Manual linking: off |
| 3 | Same page, **Email** | Confirm email: on. Secure email change: on. Secure password change: on. Minimum password length: 8. Email OTP Expiration: 3600. **Email OTP length: 10**, or the highest the page allows. Required characters: none. Require current password: off for now; the developer says if it can be turned on. Save |
| 4 | Same page, other providers | Phone and all others: off. Google too, until row 22 |
| 5 | [Authentication > Sessions](https://supabase.com/dashboard/project/_/auth/sessions) | Access token (JWT) expiry: 900. If it is not there, look under Project Settings, JWT Keys (place **unconfirmed**) |
| 6 | [Authentication > URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration) | Site URL: `http://localhost:5173`. Remove any other redirect addresses, except the two in row 23. Our email links do not use them |
| 7 | [Authentication > Attack Protection](https://supabase.com/dashboard/project/_/auth/protection) | CAPTCHA: on, Turnstile, with the test **secret** from section 8 |
| 8 | [Authentication > Multi-Factor](https://supabase.com/dashboard/project/_/auth/mfa) | App authenticator (TOTP): off if the page allows it. We do not use it, and someone holding a stolen session could use it to block a password reset |
| 9 | [Authentication > Rate Limits](https://supabase.com/dashboard/project/_/auth/rate-limits) | Leave as they are |
| 10 | [Database > Settings](https://supabase.com/dashboard/project/_/database/settings), SSL Configuration | "Enforce SSL on incoming connections": on ([docs](https://supabase.com/docs/guides/platform/ssl-enforcement)) |
| 11 | Same place | Download the certificate. Save it in the project folder as `certs/supabase-ca.crt`. It is not secret |
| 12 | [Settings > API Keys](https://supabase.com/dashboard/project/_/settings/api-keys/) | Copy the publishable key (`sb_publishable_...`) and the secret key (`sb_secret_...`) into the files below. Turn off the older `anon` and `service_role` keys |
| 13 | **Connect** button, **Session pooler** | Copy the address (port 5432) and put the database password in it. Encode special characters in the password, for example `@` as `%40`. If the address has a `?`, delete it and everything after it |
| 14 | On the PC | Fill in the three files below. After build task 1 is done, run `npx supabase login` once in the project folder |

**After the first migration** (schema `api` must exist first)

| # | Where | Do |
| --- | --- | --- |
| 15 | [Data API settings](https://supabase.com/dashboard/project/_/integrations/data_api/settings) | Exposed schemas: add `api`; remove `public` and `graphql_public`. "Automatically expose new tables": off. Save |

**Before final testing: the Gmail sender (Q1).** Do these three together, without a break. Between them the default templates are active.

| # | Where | Do |
| --- | --- | --- |
| 16 | The Gmail account | Turn on 2-Step Verification, then create an app password ([Google](https://support.google.com/mail/answer/185833)) |
| 17 | [Authentication > SMTP](https://supabase.com/dashboard/project/_/auth/smtp) | Turn on custom SMTP. Host `smtp.gmail.com`, port 465, user and sender: the Gmail address, password: the app password. Enter it here only. Then check in Rate Limits that emails per hour is 30 or lower |
| 18 | [Authentication > Email Templates](https://supabase.com/dashboard/project/_/auth/templates) | Set **all** the templates in section 5. Then open each one and check that none contains `{{ .ConfirmationURL }}` |

**Google sign-in.** Do these after build task 14, when the developer asks. Google's labels may differ slightly ([Supabase guide](https://supabase.com/docs/guides/auth/social-login/auth-google)).

| # | Where | Do |
| --- | --- | --- |
| 19 | [Google Cloud](https://console.cloud.google.com/), signed in with a Google account the spa will keep | Create a project, for example "Casa Paraiso test". No paid service or billing is needed for this |
| 20 | [Google Auth Platform](https://console.cloud.google.com/auth/overview) | Press Get started. App name: Casa Paraiso. Support and contact email: the spa's. Audience: **External**. Under Data Access, add only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. Add no logo yet: it starts Google's brand check. Under Audience, leave it on Testing and add each tester's Gmail address as a **test user** ([Google](https://support.google.com/cloud/answer/15549945)). "Publish app" is for launch |
| 21 | Supabase, **casa-test**, [Sign In / Providers, Google](https://supabase.com/dashboard/project/_/auth/providers?provider=Google) | Copy the callback address shown there. It ends in `/auth/v1/callback`. Keep this page open |
| 22 | [Google Auth Platform > Clients](https://console.cloud.google.com/auth/clients) | Create client, type **Web application**. Authorized redirect URIs: paste the callback address, and nothing else. Leave JavaScript origins empty. Create. Copy the client ID and client secret **straight into the Supabase page from row 21**, and nowhere else: not chat, not a project file. Turn Google on. Leave every other option there off, such as "Skip nonce check". Save |
| 23 | [Authentication > URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration), Redirect URLs | Add `http://localhost:5173/google-callback` and `http://localhost:4173/google-callback`, exactly, without `*`. Site URL stays as in row 6 |
| 24 | `.env.local` on the PC | **Only after the developer says every part of "Try first" item 9 passed, including the part that needs real email:** add the line `VITE_GOOGLE_SIGN_IN=on`, then restart the app |

For the trials before row 24, the developer turns the button on for one run only, in PowerShell: `$env:VITE_GOOGLE_SIGN_IN='on'; npm run dev`. Close that window afterwards.

**What goes where**

| File, in the project folder | The user puts in |
| --- | --- |
| `.env.local` | Project URL, publishable key, Turnstile test **site** key. `VITE_GOOGLE_SIGN_IN=on` only at row 24 |
| `.dev.vars` | Project URL, publishable key |
| `.env.casa-test.local` | Project URL, publishable key, **secret key**, session pooler address, and a random test password of 32 to 64 characters from a password manager, used nowhere else |

**Not available on the free plan:** session time limits, inactivity timeout and single session ([docs](https://supabase.com/docs/guides/auth/sessions)); leaked-password check ([docs](https://supabase.com/docs/guides/auth/password-security)); editing email templates on built-in email. Built-in email is limited to 2 an hour on **every** plan ([docs](https://supabase.com/docs/guides/auth/auth-smtp)).

## 13. Build order

| # | Task | Owner | May touch | After |
| --- | --- | --- | --- | --- |
| 1 | Scaffold: packages, config, scripts, `.gitignore`, empty app and Worker, `shared/api.ts` and `shared/roles.ts` copied from section 3 | devops-docs | Root config files, `index.html`, `shared/api.ts`, `shared/roles.ts`, minimal `src/main.tsx` and `worker/index.ts` | Plan approval |
| 2 | Guard, database helper, `db-push`, `check-no-secrets`, with tests | backend-dev | `scripts/`, `tests/unit/scripts/` | 1 |
| 3 | Migration 1, then the "try first" list | backend-dev, with the user | `supabase/`, `tests/db/` | 2, checklist 1 to 14 |
| 4 | Migrations 2 and 3, database tests | backend-dev | `supabase/`, `tests/db/` | 3, checklist 15 |
| 5 | Super admin step, test accounts, `test-link` | backend-dev | `scripts/`, `tests/db/` | 4 |
| 6 | Worker endpoints, errors, headers, `_headers` and the CAPTCHA key check in the build | backend-dev | `worker/`, `shared/security-headers.ts`, `vite.config.ts`, `tests/api/`, `tests/unit/build/` | 1. Uses stand-ins until 4 |
| 7 | Styles, fonts, shells, form parts, error pages, routes | frontend-dev | `src/app/`, `src/styles/`, `src/pages/`, `public/`, `index.html`, `src/main.tsx` | 1 |
| 8 | Session, idle rules, Supabase calls, error mapping, CAPTCHA | frontend-dev | `src/auth/`, `tests/unit/auth/` | 1 |
| 9 | Auth screens and home pages | frontend-dev | `src/pages/`, `src/app/` | 7, 8. The confirm and reset screens also wait for "Try first" 4, 5 and 6(a), (b), (d) |
| 10 | Browser tests | frontend-dev | `tests/e2e/`, `playwright.config.ts` | 5, 6, 9 |
| 11 | `docs/setup.md`: install, local files, checklist, super admin step | devops-docs | `docs/setup.md`, `README.md` | 5 |
| 12 | Code review, security review, QA | tech-lead, security-reviewer, qa-tester | Nothing | 10, 11. Manual email checks also need checklist 16 to 18 |
| 13 | Google: the auth layer (section 3), with unit tests | frontend-dev | `src/auth/`, `tests/unit/auth/` | 8 |
| 14 | Google: button on Sign in and Sign up, `/google-callback`, the `error` rule on `/`, browser tests with stand-ins | frontend-dev | `src/pages/`, `src/app/`, `tests/e2e/` | 13, and the Sign in, Sign up and home screens of 9 |
| 15 | Google trials, items 9 to 13 of section 14. A guarded `scripts/try-google.ts` prepares the accounts, checks the results and cleans up. Run it with `node --env-file=.env.casa-test.local` | backend-dev, with the user | `scripts/try-google.ts`, `tests/unit/scripts/` | 14, checklist 19 to 23 |
| 16 | Google: code review, security review, QA (G-1 to G-15) | tech-lead, security-reviewer, qa-tester | Nothing | 14 for the code, 15 for the manual checks. G-15 also needs the Reset password screen |

- **In parallel:** the backend line (2, 3, 4, 5, 6) and the frontend line (7, 8, 9) share no files after task 1. They meet once: the confirm and reset screens wait for the trials in task 3.
- `package.json` and `shared/api.ts` change only through the Project Manager after task 1.
- Task 6 can move ahead while the backend waits for the user's checklist.

## 14. Risks, and what to try first

**Try first,** in task 3 unless noted. Stop and report if one fails.

Order, set by the Project Manager on 2026-12-22: run `npm run try:first` before any push, because trials 3 to 6 need no tables. Then push all three migrations together, do checklist 15, and run it again for the parts of trial 2 that need the tables. A mistake found after the push is fixed with a new migration.

**Results on `casa-test`, 2026-12-24.** Two full runs of `npm run try:first`:

| Item | Result |
| --- | --- |
| 1 | Partly. `db:push` showed the target, applied all three migrations, and their objects belong to `postgres`. The wrong-certificate check has not been done |
| 2 (a, b, c), 4, 5, 6 (a, b, d) | Passed |
| 3 | Passed. The dashboard accepts the test secret. The real widget also passed in the browser under `npm run dev`, which has no security policy, so item 8 was checked separately, below |
| 6 (c) | Not run. It needs real email |
| 9 to 13 | Not run. They need Google |

Also checked: an access token lasts 900 seconds; the API answers for `api` and refuses `public`, `app` and `graphql_public`; and the user signed in through the app and reached the Reception home page. `npm run test:db` passed on 2026-12-25, 116 of 116, and left only the seven shared accounts.

**Finished build against `casa-test`, 2026-12-25.** `npm run build` and `vite preview` in Edge, 29 of 29: the page sends the strict policy and the other headers, the real Turnstile widget (test key) completes under it with no violation from our pages (items 7 and 8), all five roles sign in and reach their own home, a reload keeps the page (AC-5), another role's home is refused, and the API refuses a missing token and is never cached (AC-59, AC-60).

**Real email and reset, 2026-12-25.** The Gmail sender and the templates are set on `casa-test`.

| Check | Result |
| --- | --- |
| AC-12, 13 | Passed by the user with a real email: it arrived, and the link with the right email and password signed them in |
| AC-25 to 27, 31 | Passed in Edge against `casa-test` with a made-up account and a link from `generateLink`: new password saved, old one refused, a used link saves nothing, and another browser could no longer renew its session. **The reset email itself has not been checked yet** |

**"Status 0" in these scripts means the connection dropped,** not that Supabase answered wrongly. The user's home connection drops about half of all new connections to Cloudflare addresses, Supabase included. Run again, or use another network. Accounts left behind are removed by a run at least an hour later.

| # | Try | If it fails |
| --- | --- | --- |
| 1 | With Docker stopped: `supabase link` works. `npm run db:push` shows the `casa-test` ref before anything is applied. Run once by hand with `PGSSLROOTCERT` pointing at a wrong certificate, the CLI refuses to connect; so does our helper. The objects it makes belong to `postgres` | Use our own runner (section 10). Never use `--db-url` or turn off the certificate check |
| 2 | `postgres` can make a trigger on `auth.users` and read `email_confirmed_at` inside a function. Function rights are as planned | Redesign who creates profiles |
| 3 | Turnstile's test secret is accepted by the dashboard, and the dummy token by sign-in. Auth also accepts the public key in the `apikey` header alone, which our main client sends | CAPTCHA off on `casa-test`; test the widget with stand-ins |
| 4 | `generateLink` works for `@casa-test.invalid`, sends nothing, and its tokens work in `verifyOtp`. With unverified accounts A and B: B's email with A's token is refused, both stay unverified, and A's token then still works for A | For the domain or sending: another made-up domain, or tokens read from the database. **For A and B: stop for review.** Never fall back to checking only afterwards |
| 5 | Unverified: right password gives `email_not_confirmed`, wrong gives `invalid_credentials`. **The confirm page and AC-21 depend on it** | Stop. Asking for a new password on the confirm page also verifies before replacing, so it is allowed only if the same check as 6(a) passes for sign-up tokens |
| 6 | On an unverified account made with password P1: (a) call `verifyOtp` with a recovery token and stop. The email is verified, and P1 already gives `invalid_credentials`, before any `updateUser`. (b) Then `updateUser` to P2: P2 works and P1 fails. (c) Repeat (a) on an account made through the public `signUp` call, once real email is available. (d) On a verified account with a second session, after `updateUser` the second session's refresh is refused | If (a) or (c) fails, do not build the reset screen as designed and do not admit real customers. The Tech Lead proposes a server-side fix and the Security Reviewer checks it. If (b) or (d) fails, stop |
| 7 | An `_headers` file made by the build is applied by `vite preview`, also on reloaded app addresses (task 6) | Write it to `public/` before the build, or serve pages through the Worker |
| 8 | Turnstile works under our policy with no violation (task 8) | Allow only the exact source it needs |
| 9 | **Before the button is turned on** (task 15, G-9). With a tester's real Gmail address, make an unverified account with password P1 and a made-up name and phone, using `generateLink` type `signup`, which sends nothing. P1 gives `email_not_confirmed`. The tester then signs in with Google. Now: same user id, verified, role customer; **P1 gives `invalid_credentials`**; no stored password; Google is the only sign-in method; no one-time token is left, so every emailed link is dead; no confirmation token, pending email change or second factor is left; every session is from Google. Before Google, a confirmation token and a recovery token exist and emailed codes have 10 digits. A leftover `users.recovery_token` is a note, not a failure (section 7). `scripts/try-google.ts` checks all of this. **Also required:** (b) repeat with an account made by the public `signUp`, once real email is available. (c) The other way round: a Google-only account exists, then a stranger calls `signUp` with its email and password P2. P2 fails, and the account gains no password and no email sign-in. Repeat all of it after a notable Supabase Auth change, which stand-in tests cannot notice | Keep the button off **and** turn Google off in Supabase. Stop for the Tech Lead, the Security Reviewer and the user |
| 10 | Google, whole round trip on both ports: the verifier is still there on return, the exchange works with our key in `apikey` alone, no CAPTCHA is asked, there is no policy violation, and the account chooser shows even with one Google account signed in (G-4, G-5). Also start in browsers A and B, then open A's unused return address in B: B shows our "could not be completed" message and has no session | Verifier lost: stop, the storage design is wrong. CAPTCHA asked: stop, the button cannot work with it on. Anything else: fix, then repeat |
| 11 | Google with a verified customer, a verified staff account and a switched-off account made with testers' addresses: same user id, role and name; no extra customer record; inactive message and no session (G-6, G-7, G-10) | Button off. If a role or name changed, also turn Google off in Supabase |
| 12 | Cancel at Google, and wait over 5 minutes at Google: both end with our message (G-13) | Note the address Supabase returned to. The Tech Lead adjusts the rule for `/` |
| 13 | On a phone after the first deployment, open the site from a Messenger and a Facebook link and press the button. Google refuses embedded browsers ([docs](https://developers.google.com/identity/protocols/oauth2/web-server#authorization-errors-disallowed-useragent)); whether these two count is **Unconfirmed** | Ask the user: hide the button there, or add "Open in your browser". Email sign-up still works |

| Risk | Handling |
| --- | --- |
| Supabase changes how Auth behaves | Trials 4, 5 and 6(a), (b), (d) stay in the database suite, so a change shows up |
| Default email links reach real customers | Launch gate: custom sender and **all** templates (section 15) |
| Strangers send email through `casa-test` | Section 8: unpublished key, low hourly limit, real CAPTCHA before any deployment |
| Someone reads tokens from the browser | Strict policy, few packages, 15-minute tokens |
| `casa-test` is paused or offline | `npm test` needs no network. Resume the project by hand |
| Tests hit the IP limits | One at a time, reused sessions |
| A migration is wrong after it was pushed | Add a new one. Never edit a pushed file |
| Test accounts have known emails | A random password of 32 or more characters, kept out of Git. Made-up data only |
| Google trials use real Gmail addresses | Testers' own addresses only, with their agreement. Never written in Git or reports. Remove the accounts afterwards, in the order of section 2, problem 7 |

**Checks left from 0001:** link and push are covered here. Seeds, reset, `btree_gist`, parallel booking and backup wait for their features, as N4 suggests.

## 15. Carried forward

**Launch gates for `casa-prod`**

- [ ] Custom sender on. **All** templates match section 5 and none contains `{{ .ConfirmationURL }}`. Real confirm and reset emails checked on a phone.
- [ ] The email change test (section 11) passes with real email.
- [ ] "Try first" 6(a) and 6(c) pass.
- [ ] Real Turnstile keys. A sign-in with the dummy token is refused.
- [ ] The dashboard settings of section 12 are repeated, with the live site address and SSL enforced.
- [ ] No `@casa-test.invalid` account exists.
- [ ] The conditions for the leftover reset code hold in the `casa-prod` dashboard (section 7, "Google sign-in", "Left over").
- [ ] Only the owner, or people the owner trusts with every account, can open the sending mailbox, and it has 2-Step Verification. Its Sent folder holds live reset links for everyone, staff included.
- [ ] The super admin step follows the order in section 10.
- [ ] My profile exists, or the phone from an unverified sign-up is cleared when the owner claims the account. Otherwise staff could call a stranger about someone's visits.

If Google sign-in is offered at launch. Otherwise Google stays off in the `casa-prod` settings, not only hidden:

- [ ] "Try first" 9 to 12 pass, and 9 is repeated on `casa-prod` before real customers.
- [x] Cancelling Google, or pressing Back on Google's page, beside another person's session keeps the signed-out screens (fixed 2026-12-25). Just before leaving for Google, the app writes the signed-in person's user id, and nothing else, to this tab's session storage as `casa.stayBeside`. It is taken out on the next page load, and only chooses which screen shows, never rights. **Still to check** on an iPhone: Back depends on the browser reporting a back navigation. Where it does not, the open session's home shows, as before.
- [ ] A separate Google client for `casa-prod`, with only its callback address. Its secret is only in Supabase.
- [ ] Google's Audience is published ("In production"). Until then only listed test users can be relied on to get in.
- [x] The user has decided how Google is used on shared spa computers, and by the owner and staff: see [Google sign-in, section 8](../requirements/google-sign-in.md#8-questions-answered). The account chooser asks which account, not for a password.
- [ ] The spa has told its staff both rules, and checked that the owner and staff who use Google have 2-Step Verification on.
- [ ] Redirect URLs on `casa-prod` hold only the live `/google-callback` address. No `localhost`, no `*`.
- [ ] The privacy notice covers what Google sends us: name, email and picture address.
- [ ] The Messenger and Facebook check (item 13) is done on a phone.
- [ ] The user has accepted that Google's screen shows the `supabase.co` address until Google verifies the brand.

**Before any site that uses `casa-test` is deployed:** the CAPTCHA and sender rule in section 8.

**First phone check after a deployment:** on an iPhone, sign out, let someone else sign in, then press Back. The first person's name must not show. Only Edge was tested.

**Later features**

| Feature | Must do |
| --- | --- |
| User accounts | Test that an invitation never leaves a stranger's password working before giving a staff role (section 7). Reconsider the ban (section 6). Restore the "Invite user" template only then. Changing a staff email must also remove or check a linked Google sign-in: the old Google account may otherwise still get in (**Unconfirmed**; test it) |
| My profile | Let people correct a name and phone typed by a stranger. Recheck reset links sent for the sender's own account (section 7). Decide on "Require current password" with the change-password screen |
