# Free hosting and service options

What each free plan allows for a real, money-earning spa. Every number comes from the provider's own page, checked on **2026-12-22**. Check again before you sign up, because plans change. The chosen set is in [recommendation.md](recommendation.md).

**Size of the job:** about 5 therapists and about 100 visits per two weeks (about 2,600 visits a year). This is very small for every database here. The limits that matter are terms, pausing, backups, email and CPU time.

## Reading the tables

- **Commercial use "Allowed"**: the provider's page says so.
- **"No ban found"**: the pages checked do not forbid it, but do not promise it either.
- **Not confirmed**: not found on an official page. Do not rely on it.

## Hosting the app

| Provider | Free limits | Commercial use | Problems | Source |
| --- | --- | --- | --- | --- |
| Cloudflare Workers | 100,000 requests a day; 10 ms CPU per request; 50 subrequests per request; 5 Cron Triggers per account; worker size 64 MiB | No ban found. Cloudflare may end a free service at its discretion | 10 ms CPU. Daily limit resets at midnight UTC (8:00 AM Manila); over it, requests fail | [limits](https://developers.cloudflare.com/workers/platform/limits/), [terms](https://www.cloudflare.com/terms/) (2026-12-22) |
| Cloudflare static assets | 20,000 files, 25 MiB each. Static requests "free and unlimited" | As above | None at this size | [limits](https://developers.cloudflare.com/workers/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/) (2026-12-22) |
| Cloudflare Pages | 500 builds a month; 20,000 files | No ban found | Functions share the Workers limits | [limits](https://developers.cloudflare.com/pages/platform/limits/) (2026-12-22) |
| Vercel Hobby | Not compared | **Not allowed.** "personal or non-commercial use" only | Ruled out | [terms, section 4](https://vercel.com/legal/terms) (2026-12-22) |
| Netlify Free | 300 credits a month, hard limit; a production deploy costs 15 credits | Not confirmed | All projects on the account pause when the limit is reached, until the next cycle | [pricing](https://www.netlify.com/pricing/) (2026-12-22) |
| Render free web service | 750 instance hours a month; sleeps after 15 minutes idle, about a minute to wake; SMTP ports 25, 465, 587 blocked | Render says "Do not use them for production applications" | Ruled out. Its free Postgres expires after 30 days | [free plan](https://render.com/docs/free) (2026-12-22) |

## Database, sign-in and files

| Provider | Free limits | Commercial use | Problems | Source |
| --- | --- | --- | --- | --- |
| Supabase Free | 500 MB database; 1 GB file storage; 5 GB egress plus 5 GB cached; 50,000 monthly active users; 500,000 Edge Function calls; 2 active projects; 1 day of logs | No ban found. Terms describe business and professional use | **Pauses after 1 week of low activity. No automatic backups** | [pricing](https://supabase.com/pricing), [terms](https://supabase.com/terms) (2026-12-22) |
| Neon Free | 1 GB storage per project; 100 CU-hours per project a month; sleeps after 5 minutes idle; restore window up to 6 hours | Not confirmed | Postgres only for our purpose. The pricing page lists an auth feature, not evaluated here | [pricing](https://neon.com/pricing) (2026-12-22) |
| Cloudflare D1 | 5 million rows read and 100,000 rows written a day; 5 GB total; 10 databases | No ban found | SQLite, not Postgres. No sign-in service, so you would write passwords and sessions yourself inside 10 ms CPU | [pricing](https://developers.cloudflare.com/d1/platform/pricing/) (2026-12-22) |
| Cloudflare R2 | 10 GB-month; 1 million class A and 10 million class B operations; free egress | No ban found | Whether a payment card is required: Not confirmed. Not needed here | [pricing](https://developers.cloudflare.com/r2/pricing/) (2026-12-22) |
| Cloudflare Hyperdrive | On Workers Free: 100,000 queries a day | No ban found | Only useful if the Worker talks to Postgres directly | [pricing](https://developers.cloudflare.com/hyperdrive/platform/pricing/) (2026-12-22) |

Supabase details that shape the build:

| Topic | Fact | Source (2026-12-22) |
| --- | --- | --- |
| Pausing | Warning email about a week before. A few database requests each day usually prevents it. Can be resumed for 1 year after the pause | [pausing](https://supabase.com/docs/guides/platform/free-project-pausing) |
| Backups | Free projects must export their own data. Database backups never include stored files | [backups](https://supabase.com/docs/guides/platform/backups) |
| Disk | Free projects have a fixed 2 GB disk and become read-only at 95% | [database size](https://supabase.com/docs/guides/platform/database-size) |
| Edge Functions | 2 s CPU, 150 s wall clock, 100 functions; outgoing ports 25 and 587 blocked | [limits](https://supabase.com/docs/guides/functions/limits) |
| Cron | `pg_cron` runs SQL or HTTP jobs; keep to 8 at once, each under 10 minutes | [cron](https://supabase.com/docs/guides/cron) |
| Built-in email | Sends only to members of your Supabase team, 2 an hour. **Unusable for customers** | [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) |
| Custom SMTP | Any SMTP service. Starts at 30 emails an hour; adjustable | same |
| Sign-in rate limits | Per IP address, for example 30 sign-ups or recoveries per 5 minutes | [rate limits](https://supabase.com/docs/guides/auth/rate-limits) |
| CAPTCHA | Cloudflare Turnstile or hCaptcha | [CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha) |
| Session time limits | Pro plan and up only | [sessions](https://supabase.com/docs/guides/auth/sessions) |
| Rows per API call | 1,000 by default | [`max_rows`](https://supabase.com/docs/guides/local-development/cli/config) |

## Free PHP or Laravel hosts

No credible one was found. This also matches the plan to use a different stack.

- InfinityFree: terms restrict providing its services "for a commercial purpose" without written consent, limit mail, and forbid backup files on the account. [terms](https://www.infinityfree.com/terms/) (2026-12-22)
- Oracle Cloud Always Free is a server, not a PHP host. You would run and patch it yourself. Idle servers may be reclaimed (under 20% use over 7 days). [resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) (2026-12-22). Payment card rule: Not confirmed.

## Email

| Service | Free limit | Own domain needed? | Notes | Source (2026-12-22) |
| --- | --- | --- | --- | --- |
| Resend | 3,000 a month, 100 a day, 3 domains | **Yes.** No shared or public domains | No commercial ban found | [pricing](https://resend.com/pricing), [domains](https://resend.com/docs/dashboard/domains/introduction) |
| Brevo | 300 a day, after account approval | Strongly yes. Free addresses (Gmail) cannot be authenticated, and Brevo swaps in its own sender | Free mail carries a "Sent with Brevo" footer (removal is a paid feature) | [pricing](https://www.brevo.com/pricing/), [domain authentication](https://help.brevo.com/hc/en-us/articles/12163873383186) (read as a search summary; the page blocked direct fetching) |
| Gmail SMTP | Personal Gmail: limits apply above 500 a day | **No** | Needs 2-Step Verification and an app password, which Google says is not recommended. Changing the Google password revokes it | [limits](https://support.google.com/mail/answer/22839), [app passwords](https://support.google.com/accounts/answer/185833) |

Server platforms and SMTP: Workers cannot use port 25 ([TCP sockets](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/), 2026-12-22). In the recommended design the sign-in service sends the email, so this does not matter.

The current app sends very little email: address verification, password reset and staff password setup. New-booking alerts are in-app only.

## Google sign-in

- Free for basic name and email sign-in.
- Publish the consent screen to "In production". In "Testing" only listed users (up to 100) can use non-basic apps ([audience](https://support.google.com/cloud/answer/15549945), 2026-12-22).
- Showing the spa's name and logo needs brand verification: a homepage and privacy policy on **a domain you own** ([brand verification](https://support.google.com/cloud/answer/13464321), 2026-12-22).
- With Supabase, the consent screen shows the `supabase.co` address unless you add a custom domain to Supabase, which is a paid extra ([guide](https://supabase.com/docs/guides/auth/social-login/auth-google), 2026-12-22).

## Gemini API (optional sentiment labels)

| Fact | Source (2026-12-22) |
| --- | --- |
| `gemini-3.5-flash-lite` has a free tier | [pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| **Free tier content is used to improve Google products and may be read by human reviewers. Google says not to submit sensitive or personal information** | [terms](https://ai.google.dev/gemini-api/terms) |
| Use must be for business or professional purposes | same |
| Paid tier: $0.30 per million input tokens, $2.50 per million output; not used to improve products | [pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| Free tier request limits | Not confirmed |

The current app removes emails, links, phone numbers and booking numbers before sending. It does **not** detect names. See [feedback-and-sentiment.md](../03-rules/feedback-and-sentiment.md).

## Domain or free address

| Choice | Cost | What you lose |
| --- | --- | --- |
| Keep `casaparaiso.site` | Hostinger lists `.site` renewal at $38.99 a year ([page](https://www.hostinger.com/tld/site-domain), 2026-12-22). **ASK CLIENT** for the real renewal price and date in hPanel | Nothing |
| `name.account.workers.dev` | $0 | Cloudflare says workers.dev is for "personal or hobby projects that aren't business-critical" ([page](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)) |
| `name.pages.dev` | $0 | Same losses as below |

Any free address also means: no branded email (Resend cannot be used, Brevo will rewrite the sender); no Google brand verification; old links, printed material and the Google redirect settings must change; and you cannot move hosts without changing the address again.

To use an owned domain with Workers, its DNS must be on Cloudflare (change nameservers at the registrar; [steps](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/), [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), 2026-12-22). The domain can stay registered where it is.

## Error reports and uptime

| Service | Free limit | Commercial use | Source (2026-12-22) |
| --- | --- | --- | --- |
| Sentry Developer | 5,000 errors a month, 1 user | Not confirmed | [pricing](https://sentry.io/pricing/) |
| UptimeRobot Free | 50 monitors, 5 minute checks, 1 status page | **Allowed**: "any use, including commercial and business use" | [pricing](https://uptimerobot.com/pricing/), [terms](https://uptimerobot.com/terms/) |

## Backup runner

| Fact | Source (2026-12-22) |
| --- | --- |
| GitHub Free includes $12 of Actions compute a month and 500 MB of artifact storage | [billing](https://docs.github.com/en/billing/reference/product-usage-included) |
| Artifacts are kept 90 days by default | [retention](https://docs.github.com/en/organizations/managing-organization-settings/configuring-the-retention-period-for-github-actions-artifacts-and-logs-in-your-organization) |
| Scheduled runs can be late or dropped under load; public repositories lose schedules after 60 days without activity | [schedule](https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule) |
| Actions must relate to the software project in that repository; not for use as part of a serverless application | [terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features) |
