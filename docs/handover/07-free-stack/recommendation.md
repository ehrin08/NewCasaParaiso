# Recommended stack

The stack to build the new app on, why it passes the checks, and what to do when it stops being enough. Limits and sources are in [options.md](options.md) (checked 2026-12-22).

## The choice

| Part | Use | Cost |
| --- | --- | --- |
| Screens | React + Vite + TypeScript, built to static files | $0 |
| Server code | A small Hono API on Cloudflare Workers, serving the static files too | $0 |
| Database | Supabase Postgres (region nearest the Philippines, such as Singapore) | $0 |
| Sign-in | Supabase Auth: email and password; Google OPTIONAL; CAPTCHA on | $0 |
| Uploaded photos | Supabase Storage | $0 |
| Booking and money rules | Postgres functions | $0 |
| Excel and PDF exports | Built in the browser | $0 |
| Email | Resend with the spa's domain, through Supabase custom SMTP. No domain: a spa-owned Gmail account with an app password | $0 |
| Scheduled work | One Workers Cron Trigger (keep-alive, retrying account deletions); `pg_cron` for database clean-up | $0 |
| Backups | A scheduled GitHub Actions workflow in the private code repository | $0 |
| Uptime alerts | UptimeRobot Free | $0 |
| Error reports | Sentry Developer (OPTIONAL) | $0 |
| Sentiment | Built-in word rules. Gemini is OPTIONAL | $0 |
| **Domain** | **Keep `casaparaiso.site`** | **Not free** |

## What cannot be $0

The domain. Hostinger lists `.site` renewal at $38.99 a year ([page](https://www.hostinger.com/tld/site-domain), 2026-12-22). The real price for this account is **ASK CLIENT**. You can drop to a free `workers.dev` or `pages.dev` address, but Cloudflare says workers.dev is not meant for business-critical sites, and branded email and Google brand verification are lost. Keeping the domain is strongly advised.

Also not free in effort: someone must check that backups ran, and must keep the accounts secure.

## Tests against the plan

| Worry | Result | What to do |
| --- | --- | --- |
| Workers Free 10 ms CPU | Passes if the Worker only checks the request and calls the database. Cloudflare counts computing time, not time spent waiting for the database | No server-side PDF, Excel, image resizing or password hashing in the Worker. Measure CPU in the dashboard before launch |
| 50 subrequests per request | Passes | One database function call per action. Never loop one query per row |
| 1,000 rows per API call | Exports would be cut short | Read page by page until done |
| 100,000 requests a day | Passes easily | Poll every 30 seconds, only while the page is visible. Ten screens open for 10 hours make 12,000 requests a day (10 x 10 x 120), 12% of the limit |
| Password hashing cost | Passes because Supabase Auth does it | Do not hash passwords in the Worker. This is why D1 with home-made sign-in was rejected |
| Worker to Postgres | Use the Supabase HTTPS API and RPC (`supabase-js`) | No Hyperdrive, no database driver in the Worker. The user's own token reaches the database, so it knows who is calling |
| Supabase pausing | Risk during long closures | Cron Trigger calls the database every 6 hours. Real bookings also count. Still watch for the warning email |
| No automatic backups | **Fails without extra work** | Nightly encrypted dump, a restore drill every quarter. See [setup.md](setup.md) |
| Built-in email (team only, 2 an hour) | **Fails without extra work** | Custom SMTP is required before the first customer signs up |
| 1 day of logs | Weak | Keep an audit trail in your own tables; add Sentry if errors are hard to trace |
| Free terms can change | Real risk | Keep all rules in SQL migrations and keep backups, so you can move |

## Rules for the build

1. **The database is the referee.** Booking capacity, payment totals, discounts, vouchers, rewards and commission are computed and saved inside Postgres functions, each in one transaction. The overlap constraints are in [invariants.md](../04-data/invariants.md). The browser only previews.
2. **No direct table access.** Tables live in schema `app`, which the API does not expose. The API exposes only `api`: thin functions that call checked `app` functions. Row-level security is on, with no policies. Design and grants: [setup.md](setup.md), section 4.
3. **The Worker is not the security barrier.** Anyone signed in could call `api` directly, so each function must be safe on its own.
4. **The secret key has four jobs only:** create, ban or change the email of staff sign-ins, delete a sign-in, record an attendance scan, run scheduled jobs.
5. **Shrink photos in the browser** before upload (the current app saves WebP at most 1200 px); the Worker only checks the file signature. Put the fixed website pictures in the static files, not in Supabase Storage, to save egress.
6. **Payments stay as records only.** The app never charges anyone and stores no card data. Both Cloudflare's free terms and Supabase's terms restrict card data.
7. **Store times as `timestamptz`** and show them in Manila time.
8. **Gemini off at launch.** On the free tier, Google may use and human-review what you send, and names in comments are not removed. Turn it on only with the client's written consent and a paid key, or keep the rules.

Rules to build are in [booking-and-availability.md](../03-rules/booking-and-availability.md), [payments-and-pricing.md](../03-rules/payments-and-pricing.md), [accounts-and-security.md](../03-rules/accounts-and-security.md) and [data-model.md](../04-data/data-model.md).

## When the spa outgrows free

At about 2,600 visits a year, database size is not the first problem. These estimates are rough and not measured.

| Sign | Move to | Cost (2026-12-22) |
| --- | --- | --- |
| The owner wants provider backups, or a pause or 1-day logs cause a real problem | Supabase Pro: daily backups kept 7 days, 8 GB disk, no inactivity pause | From $25 a month ([pricing](https://supabase.com/pricing)) |
| Database near 400 MB, files near 800 MB, or egress near 4 GB a month | Supabase Pro | Same |
| "CPU limit exceeded" errors, or near 100,000 requests a day | Workers Paid | From $5 a month ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)) |
| More than 100 emails in a day | Resend Pro | $20 a month ([pricing](https://resend.com/pricing)) |

Likely first step: **about $25 a month plus the domain**. Both Supabase and Workers: about $30 a month. If losing a day of bookings would hurt the business, pay for Supabase Pro from the start.

Free allows 2 active Supabase projects. Test and production use both, so there is no free third one.

## Fallbacks

| If this fails | Fallback | Effort |
| --- | --- | --- |
| Supabase free limits or pausing | Supabase Pro, same code | None |
| Supabase itself (terms, price, outage) | Any Postgres host, for example Neon. Tables and functions move from your dump. Sign-in, `auth.uid()`, the API layer and file storage must be replaced | Large |
| Workers CPU limit | Move the slow endpoint to a Supabase Edge Function (2 s CPU on Free), or pay $5 a month | Small |
| Cloudflare as a whole | The static files run on any host that allows business use; port the few Hono routes. Hono also runs inside Supabase Edge Functions | Medium |
| Email provider | Change the SMTP settings in Supabase | Small |

Do not use Vercel Hobby (non-commercial only) or Render free (not for production).

## Not confirmed

- Netlify, Neon and Sentry terms on commercial use of free plans.
- A written promise of commercial use from Cloudflare or Supabase free. No ban was found.
- Gemini free tier request limits.
- The actual renewal price of `casaparaiso.site`.
