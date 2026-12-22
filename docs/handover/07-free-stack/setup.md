# Setup

Ordered steps to run the recommended stack: accounts, local work, test and production, backups, keep-alive and deployment. Commands were checked against official pages on 2026-12-22 where a link is given; check again, because tools change.

## 1. Accounts the owner creates

Create these with an email address the **spa** owns, not a developer's. Turn on two-step sign-in everywhere. Keep passwords and recovery codes in a password manager.

| Order | Account | For |
| --- | --- | --- |
| 1 | A spa Gmail (or existing business mailbox) | Owns everything below |
| 2 | GitHub Free | Private code repository and backups |
| 3 | Cloudflare | Hosting, DNS |
| 4 | Supabase | Database, sign-in, files. Two projects: `casa-test`, `casa-prod` |
| 5 | Domain registrar (where `casaparaiso.site` is now) | Renewal and nameservers |
| 6 | Resend (domain kept) or a Gmail app password | Email |
| 7 | Google Cloud | Google sign-in (OPTIONAL) |
| 8 | UptimeRobot | Alerts |
| 9 | Sentry, Google AI Studio | OPTIONAL |

Invite the developer as a member; do not share the owner's password.

## 2. Local development

Needs Node.js (a current LTS), Git and Docker Desktop (for local Supabase).

```sh
npm create vite@latest casa -- --template react-ts
cd casa
npm install hono @supabase/supabase-js
npm install -D wrangler @cloudflare/vite-plugin supabase
npx supabase init
npx supabase start
npm run dev
```

Guides: [React on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/), [Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/get-started/), [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

In the Wrangler config set `assets.not_found_handling` to `"single-page-application"` so page reloads work. Put local Worker secrets in `.dev.vars` and keep `.dev.vars*` and `.env*` out of Git ([secrets](https://developers.cloudflare.com/workers/configuration/secrets/)).

Database changes go only through migration files:

```sh
npx supabase migration new add_appointments
npx supabase db reset        # LOCAL only: rebuilds from migrations and seed
```

Load services, add-ons, customer groups, membership tiers and settings from [seeds](../04-data/seeds/README.md).

## 3. Test and production separation

| | Test | Production |
| --- | --- | --- |
| Supabase project | `casa-test` | `casa-prod` |
| Worker | `casa-test` | `casa-prod` |
| Data | Made-up only | Real |
| Email | Only to team addresses | Customers |
| Deploys | Automatic from a `test` branch | From `main`, after checking test |

Rules:

- Never copy real customer data into test or a laptop.
- Never run `db reset` against a hosted project.
- Apply migrations to test first, then production ([managing environments](https://supabase.com/docs/guides/deployment/managing-environments)).

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

## 4. Database access design (read before any data goes in)

The publishable key is public, so anyone can call the database API directly. The database itself must refuse what a person may not do. The Worker is **not** the security barrier.

| Piece | Rule |
| --- | --- |
| Schema `app` | All tables and working functions. **Not exposed** to the API |
| Schema `api` | The only exposed schema. Thin `security invoker` functions that each call one `app` function |
| `app` functions | `security definer`, `set search_path = ''`, every name schema-qualified |
| Tables | Row-level security on for every table, **no policies and no table grants** for `anon` or `authenticated`. Direct access is refused to everyone |
| Checks | Each `app` function called by a person first checks `auth.uid()`: profile exists, active, email verified, role allowed, and for customers and therapists that the record is theirs. It returns only the columns that role may see |

Request path: the browser uses Supabase directly only for sign-in. Everything else goes browser -> Worker -> `api` function, carrying the user's access token.

### Grants

A caller of an invoker function needs `usage` on both schemas and `execute` on **both** the `api` function and the `app` function it calls.

```sql
create schema app;
create schema api;

-- new functions are callable by everyone unless this is revoked (no "in schema" here)
alter default privileges revoke execute on functions from public;

grant usage on schema api, app to anon, authenticated, service_role;

-- per function, both halves
grant execute on function app.book_online(bigint, timestamptz) to authenticated;
grant execute on function api.book_online(bigint, timestamptz) to authenticated;
```

| Role | May execute |
| --- | --- |
| `anon` | Only the public catalogue and public-page functions |
| `authenticated` | Only the functions signed-in users need; each still checks the role inside |
| `service_role` (secret key) | Only the attendance scan and the scheduled jobs. The scan function is executable by this role alone |

The full schema and a complete worked function are in [data-model.md](../04-data/data-model.md). Function names above are examples. With the secret key `auth.uid()` is empty, so the scan function takes the user's ID as an input. The Worker must first verify the user's token and pass only that verified ID.

### Expose only `api`

- Hosted: Data API settings, **Exposed schemas**: add `api`, remove `public` and `graphql_public`, save. Also turn off "Automatically expose new tables" ([custom schemas](https://supabase.com/docs/guides/api/using-custom-schemas), [securing the API](https://supabase.com/docs/guides/api/securing-your-api), 2026-12-22).
- Local: in `supabase/config.toml` set `schemas = ["api"]` under `[api]` ([config](https://supabase.com/docs/guides/local-development/cli/config), 2026-12-22).
- Do **not** copy the "grant all" statements from the custom schemas guide. They suit a table-based API, not this design.
- Never put a `security definer` function in an exposed schema ([RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security), 2026-12-22).

In the Worker, select the schema when creating the client, and pass the user's token:

```ts
createClient(url, publishableKey, {
  db: { schema: 'api' },
  global: { headers: { Authorization: authorizationHeader } },
})
```

### Secret key

The **secret key bypasses row-level security**. It lives only in Worker secrets, and is used only to:

- create and ban staff sign-ins, and change a staff member's email;
- delete a sign-in;
- record an attendance scan;
- run scheduled jobs.

Use the `sb_publishable_` and `sb_secret_` keys; the older keys are being retired in early 2027 ([API keys](https://supabase.com/docs/guides/api/api-keys), 2026-12-22). Never read a role from `user_metadata`: users can edit it.

Sources for the function rules (2026-12-22): [Supabase functions](https://supabase.com/docs/guides/database/functions), [Postgres privileges](https://www.postgresql.org/docs/current/ddl-priv.html). Hidden columns and who may call what are in [roles-and-access.md](../02-product/roles-and-access.md).

## 5. Sign-in and email

1. Domain kept: verify it in Resend (add its DNS records), then enter Resend's SMTP details in Supabase Auth, Custom SMTP.
2. No domain: turn on 2-Step Verification on the spa Gmail, create an app password, and use `smtp.gmail.com`, port 465.
3. Raise the Supabase email rate limit from 30 an hour only as needed ([custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)).
4. Keep email confirmation on. Set Site URL and allowed redirect URLs per project.
5. Google (OPTIONAL): create a web OAuth client; set the redirect URI to the one Supabase shows (`https://<project-ref>.supabase.co/auth/v1/callback`); publish the consent screen to production ([Google guide](https://supabase.com/docs/guides/auth/social-login/auth-google)).
6. Send one real verification and one reset email to an outside address and check spam.
7. Turn on CAPTCHA. Supabase supports **Cloudflare Turnstile** and **hCaptcha** on sign-up, sign-in and password reset; the browser sends the token with each of those calls ([CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha), 2026-12-22). Turnstile has a [free plan](https://developers.cloudflare.com/turnstile/plans/).

Unverified people get no session: show "check your email". Opening a reset link also proves the email.

Sign-in throttling is Supabase Auth's own ([rate limits](https://supabase.com/docs/guides/auth/rate-limits), 2026-12-22). Defaults:

| Action | Limit |
| --- | --- |
| Sign-up, recovery, resend, magic link, OTP, user update | 30 per 5 minutes per IP address |
| Verification | 30 per 5 minutes per IP address |
| Password sign-in and token refresh | 150 per 5 minutes per IP address, bursts of 30 |
| Another confirmation or reset email to the same person | After 60 seconds |
| Email, whole project | 2 an hour built in; 30 an hour with custom SMTP, adjustable |

Everyone on the spa's Wi-Fi shares one IP address. There is no "5 tries per email" rule in these limits. The email limit is shared by everyone, which is another reason for CAPTCHA.

### First super admin

Set `SUPER_ADMIN_EMAIL` for the setup step only. The owner signs up and confirms the email, then run the step once: it gives that profile the role `super_admin`. A unique index allows only one. The running app never compares email addresses.

### Publish the first roster

The weekly roster is the only source of bookable hours. **With no published roster, nobody can be booked.** Publish the first one during setup ([rosters-and-operating-hours.md](../03-rules/rosters-and-operating-hours.md)).

## 6. Photos, exports, live updates and attendance

**Photos**

- The browser shrinks the picture and converts it to WebP first. Size and dimension limits apply to that result. Refuse an original over 20 MB in the browser.
- The Worker checks the file signature (the first bytes read `RIFF....WEBP`) and stores the file. This is cheap. Never decode or resize in the Worker: the free limit is 10 ms CPU.
- The Worker uploads with the user's token. Supabase allows no upload without a policy on `storage.objects`, so add insert, update and delete policies there, limited to the roles that may manage photos ([storage access](https://supabase.com/docs/guides/storage/security/access-control), 2026-12-22). These are on Supabase's own table; your `app` tables still have no policies. Use a public bucket only for pictures shown on the public site.

**Exports**

The API returns at most 1,000 rows a call by default ([`max_rows`](https://supabase.com/docs/guides/local-development/cli/config), 2026-12-22). Exports must read page by page, in a fixed order, until no rows come back. Ask the Worker for one page per request.

**Live updates**

Poll every 30 seconds, only while the page is visible.

**Attendance**

- The camera permission header is read when the page loads. Open the attendance page with a **full page load**, not in-app navigation.
- Allow the camera for that path only, in the static `_headers` file. Those rules do not apply to responses made by Worker code ([headers](https://developers.cloudflare.com/workers/static-assets/headers/), 2026-12-22). Check the header on the deployed site.
- The browser sends the scanned code to the Worker. The Worker checks the signature and calls the scan function with the secret key.

**Account deletion**

First the database function anonymises the person and commits. Then the Worker deletes the sign-in. If that second step fails, the scheduled job retries it. The profile must survive this step; see [data-model.md](../04-data/data-model.md).

## 7. Deploy

```sh
npx supabase db push          # database first
npm run build
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler deploy
```

For two environments, define them in the Wrangler config and add `--env <name>` ([secrets](https://developers.cloudflare.com/workers/configuration/secrets/), and check the Wrangler command reference). Attach the domain to the production Worker as a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Setting names are in [settings-list.md](settings-list.md).

Changing nameservers: first write down **every** existing DNS record, especially mail (MX, SPF, DKIM), and turn off DNSSEC at the registrar.

## 8. Keep-alive and clean-up

Free Supabase projects may pause after a week of low activity. A few database requests each day usually prevents it ([pausing](https://supabase.com/docs/guides/platform/free-project-pausing)). Add to the Wrangler config ([Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), times are UTC):

```jsonc
"triggers": { "crons": ["0 */6 * * *"] }
```

The Worker's `scheduled` handler calls a tiny `api` function, such as `heartbeat`, that returns no private data. The same handler retries any unfinished sign-in deletions. Do this for production; a paused test project is acceptable.

Use `pg_cron` for deleting error records older than 30 days ([Supabase Cron](https://supabase.com/docs/guides/cron)).

## 9. Nightly backup

Free Supabase has no automatic backups. This is not optional.

**Backup files contain names, phone numbers, emails, password hashes and money records.** So: private repository only, encrypt before upload, never commit a dump.

Prepare once:

1. On the owner's computer run `age-keygen -o casa-backup.key` ([age](https://github.com/FiloSottile/age)). Keep this private key in the password manager and on a USB drive. **Lose it and the backups are useless.**
2. In GitHub, add the secret `SUPABASE_DB_URL` (the **session pooler** string, port 5432, because GitHub runners need IPv4) and the variable `BACKUP_PUBLIC_KEY` (the `age1...` line).

`.github/workflows/backup.yml`, in the code repository:

```yaml
name: backup
on:
  schedule:
    - cron: '0 18 * * *'   # 2:00 AM Manila
  workflow_dispatch:
permissions:
  contents: read
jobs:
  dump:
    runs-on: ubuntu-latest
    steps:
      - uses: supabase/setup-cli@v3
        with:
          version: latest
      - name: Dump
        env:
          DB: ${{ secrets.SUPABASE_DB_URL }}
        run: |
          set -euo pipefail
          mkdir out
          supabase db dump --remote="$DB" -f out/roles.sql --role-only
          supabase db dump --remote="$DB" -f out/schema.sql
          supabase db dump --remote="$DB" -f out/data.sql --data-only --use-copy \
            -x storage.buckets_vectors -x storage.vector_indexes
      - name: Encrypt
        env:
          KEY: ${{ vars.BACKUP_PUBLIC_KEY }}
        run: |
          set -euo pipefail
          sudo apt-get update && sudo apt-get install -y age
          tar -czf - out | age -r "$KEY" -o "casa-$(date -u +%F).tar.gz.age"
          rm -rf out
      - uses: actions/upload-artifact@v7
        with:
          name: db-backup
          path: casa-*.tar.gz.age
          retention-days: 90
          if-no-files-found: error
```

Sources: [dump command](https://supabase.com/docs/reference/cli/supabase-db-dump), [dump and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), [upload-artifact](https://github.com/actions/upload-artifact). Older CLI versions use `--db-url` instead of `--remote`.

Where the output goes and what else to do:

| When | Action |
| --- | --- |
| Nightly | Encrypted artifact kept 90 days in GitHub. Turn on failure emails |
| Monthly | Owner downloads the newest file to a second place (external drive or own cloud folder). Also download the photo buckets (Dashboard, or an S3 tool such as rclone, [guide](https://supabase.com/docs/guides/storage/management/download-objects)): **database dumps do not include files** |
| Quarterly | Restore drill into the local stack or an empty project; count rows and totals |

Restore: decrypt with `age -d -i casa-backup.key FILE | tar -xzf -`, then load roles, schema and data with `psql` as the restore guide shows. Before restoring into a new project, revoke default privileges as the [dump reference](https://supabase.com/docs/reference/cli/supabase-db-dump) describes, or restored objects can gain extra access. Confirm that sign-in works, that direct table access is still refused, and that your own triggers on the sign-in tables exist (they come from migrations).

Free use: the run takes a few minutes, well within GitHub's $12 monthly included compute; keep total artifacts under 500 MB. GitHub limits Actions to work related to the repository's software, so keep this job in the app's own repository and do not use Actions for keep-alive.

## 10. Monitoring

- UptimeRobot: monitor the home page and a `/api/health` route that calls one public `api` function. Alert the owner and developer.
- Monthly: check Supabase database size and egress, Workers CPU errors, email count, and the last successful backup.
- Put the domain renewal date in a calendar with a reminder 30 days before.

## Launch checklist

- [ ] Tests prove that direct table access is refused for `anon` and for every signed-in role.
- [ ] Tests prove that each function refuses the wrong role, and another person's record.
- [ ] Only `api` is exposed.
- [ ] CAPTCHA is on.
- [ ] The first roster is published.
- [ ] No secret key in browser code or Git.
- [ ] Two people can never book the same therapist time (test it in parallel).
- [ ] Verification, reset and, if offered, Google sign-in work on the real domain.
- [ ] One backup made and restored.
- [ ] Keep-alive ran at least once.
- [ ] Old data moved and checked: [cutover-from-hostinger.md](cutover-from-hostinger.md).
