# 0001: Stack

- **Status:** Accepted by the user
- **Date:** 2026-12-22

We host for free on Cloudflare and Supabase, and nobody needs Docker on their PC. This record wins where it differs from the [handover setup guide](../handover/07-free-stack/setup.md); the rest of that guide still applies.

Plan limits, prices and terms here were read from the handover on 2026-12-22, not rechecked. `casa-test` was created in Singapore on 2026-12-22. Nothing else here has been tested yet.

## The stack

| Part | Choice |
| --- | --- |
| Screens | React + Vite + TypeScript |
| Server | Hono on Cloudflare Workers, which also serves the static files |
| Database, sign-in, photos | Supabase Free: `casa-test` for development and tests, `casa-prod` for real use |
| Booking and money rules | Postgres functions |
| Tests | Vitest; database tests connect to the hosted `casa-test` |
| Backups | Nightly encrypted dump in GitHub Actions |

**Why:** it costs $0, and Postgres can itself refuse overlapping bookings ([invariants V1 and V2](../handover/04-data/invariants.md)). Full reasoning: [recommendation](../handover/07-free-stack/recommendation.md).

**Cost:** hosting is $0. A custom domain is the one paid item. Keeping `casaparaiso.site` is still **ASK CLIENT** ([question 1](../handover/01-business/client-questions.md)) and does not block development.

## What changes from the handover setup

| Handover | Now |
| --- | --- |
| Docker Desktop and `supabase start` | Not used. `npm run dev` runs the app on the PC against `casa-test` |
| Local `db reset` | `supabase migration new`, then `supabase db push` to `casa-test` first and `casa-prod` later |
| Restore drill on the local stack or an empty project | Runs in GitHub Actions, where any Docker is on GitHub's machine |
| Never reset a hosted project | Still never for `casa-prod`. `casa-test` may be reset, but only after asking the user |

Also not used: `supabase db diff` and `supabase db pull` (`db pull` needs Docker). Migrations are written by hand. `casa-test` holds made-up data only.

## Trade-offs we accept

- Development and database tests need internet.
- There is one shared test database. Tests create and clean up their own made-up records, and database test runs go one at a time.
- `casa-test` may pause after about a week of low activity, and someone resumes it by hand. `casa-prod` gets the [keep-alive](../handover/07-free-stack/setup.md#8-keep-alive-and-clean-up).
- The free plan allows two active Supabase projects. An unrelated project and `casa-test` use both, so `casa-prod` needs a spa-owned account or a freed slot. See [decision 0002](0002-pre-build-decisions.md).
- Nothing on the PC catches test emails. Until a real sender is set up, Supabase's built-in email reaches only team members, with a low hourly limit ([its docs](https://supabase.com/docs/guides/auth/auth-smtp), checked 2026-12-22). Automated tests use pre-confirmed, made-up accounts.
- Neither Cloudflare nor Supabase promises in writing that its free plan allows business use. The handover found no ban ([not confirmed](../handover/07-free-stack/recommendation.md#not-confirmed)).

## Rejected

Hosting facts are from the [options comparison](../handover/07-free-stack/options.md) unless linked otherwise.

| Option | Why not |
| --- | --- |
| Cloudflare + Neon | We would have to replace Supabase sign-in and storage. Commercial use on the free plan is not confirmed |
| Cloudflare + D1 | SQLite, so no exclusion constraints to stop overlaps. We would have to write sign-in ourselves |
| Supabase + static site, no Worker | Running its server functions locally [needs Docker](https://supabase.com/docs/guides/functions/quickstart) (Supabase docs, checked 2026-12-22) |
| Vercel Hobby | Personal or non-commercial use only |
| Render free | Render says not to use it for production. It sleeps when idle, and its free Postgres expires after 30 days |
| Local Supabase with Docker | Too heavy for the user's PC |
| Supabase's experimental Docker-free runtime | [Its docs](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes) say Windows is not supported (checked 2026-12-22) |
| In-memory PGlite for tests | Offered; the user chose hosted Supabase |

## When to start paying

From the [recommendation](../handover/07-free-stack/recommendation.md#when-the-spa-outgrows-free). Spending always needs the user's approval.

| Sign | Move to | From |
| --- | --- | --- |
| Losing a day of bookings would hurt, the owner wants provider backups, or pausing or 1-day logs cause a real problem | Supabase Pro | $25 a month |
| Database near 400 MB, files near 800 MB, or egress near 4 GB a month | Supabase Pro | $25 a month |
| "CPU limit exceeded" errors, or near 100,000 requests a day | Workers Paid | $5 a month |
| More than 100 emails in a day | Resend Pro | $20 a month |

## Not tested yet

Check these in the first build feature:

- [ ] `supabase link` and `supabase db push` work with Docker stopped.
- [ ] Starting data (seeds) loads into `casa-test`, and resetting `casa-test` works, both with Docker stopped. The handover loaded seeds after a local reset, so choose the new way here.
- [ ] The `btree_gist` extension, which the overlap rules need, can be enabled on `casa-test`.
- [ ] Two simultaneous bookings for one slot give exactly one booking.
- [ ] The backup job runs, and its backup can be restored in GitHub Actions.

**Open point for the restore drill:** the handover keeps the backup's private key [off GitHub](../handover/07-free-stack/setup.md#9-nightly-backup), but a drill in GitHub Actions needs a key to decrypt. Decide how before building it.
