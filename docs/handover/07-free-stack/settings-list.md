# Settings list

Every environment setting name in the current app's example settings file, and what replaces it in the new app. Names only. Never write secret values in documents, chat or Git.

## App

| Current name | Purpose | Needed? | Replacement | How to get a new value |
| --- | --- | --- | --- | --- |
| `APP_NAME` | Display name | Yes | Constant or `VITE_APP_NAME` | Business name, see [business-profile.md](../01-business/business-profile.md) |
| `APP_ENV` | Local or production | Yes | Wrangler environment | Choose `test` or `production` |
| `APP_KEY` | Encrypts sessions, QR codes and stored error messages | **No** | Supabase handles sessions; new `ATTENDANCE_QR_SECRET` | Keep the old key privately until migration is done. See below |
| `APP_DEBUG` | Show error details | No | Never show details in production | |
| `APP_URL` | Public address | Yes | Supabase Site URL, redirect list; `APP_URL` in the Worker | Your domain |
| `APP_TIMEZONE` | Business time zone | No setting | Fixed `Asia/Manila` in code | |
| `APP_LOCALE`, `APP_FALLBACK_LOCALE` | Language | No | English only | |
| `APP_FAKER_LOCALE` | Made-up test data | No | | |
| `APP_PORT`, `FORWARD_VITE_PORT` | Local ports | No | Vite config | |
| `VITE_APP_NAME` | Name in browser code | Optional | Same name. Anything starting `VITE_` is public | |
| `SUPER_ADMIN_EMAIL` | The owner's account | Once | Used one time by the setup step to give that account the `super_admin` role. The running app does not read it | **ASK CLIENT** which mailbox |

## Database

| Current name | Needed? | Replacement | How to get |
| --- | --- | --- | --- |
| `DB_CONNECTION`, `DB_CHARSET`, `DB_COLLATION` | No | Postgres, UTF-8 | |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` | Backup job only | `SUPABASE_DB_URL` (GitHub secret) | Supabase, Connect, session pooler string |
| `DB_PASSWORD` | Yes | Part of `SUPABASE_DB_URL`; also used by `supabase db push` | Set when creating the project; resettable |
| `MARIADB_ROOT_PASSWORD`, `FORWARD_DB_PORT` | No | Local Supabase | |
| `MYSQL_ATTR_SSL_CA` | No | Connections use TLS | |

The app itself uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (public, `VITE_` in the browser) and `SUPABASE_SECRET_KEY` (**secret**, Worker only), from Supabase project settings.

## Sessions, cache, queue

| Current name | Needed? | Replacement |
| --- | --- | --- |
| `SESSION_DRIVER`, `SESSION_ENCRYPT` | No | Supabase Auth tokens |
| `SESSION_LIFETIME` | Behaviour yes | Session time limits in Supabase are Pro only ([sessions](https://supabase.com/docs/guides/auth/sessions), 2026-12-22). On Free, sign out after inactivity in the app. See [accounts-and-security.md](../03-rules/accounts-and-security.md) |
| `SESSION_SECURE_COOKIE`, `SESSION_HTTP_ONLY`, `SESSION_SAME_SITE` | Only if you keep sessions in cookies | Set Secure, HttpOnly and SameSite=Lax in the Worker. Tokens kept by the browser library are not HttpOnly, so protect against script injection with a strict content security policy |
| `CACHE_STORE`, `QUEUE_CONNECTION` | No | No cache or queue needed |

## Email

| Current name | Needed? | Replacement | How to get |
| --- | --- | --- | --- |
| `MAIL_MAILER`, `MAIL_SCHEME`, `MAIL_HOST`, `MAIL_PORT` | Yes | Supabase Auth, Custom SMTP screen | Resend or Gmail SMTP settings |
| `MAIL_FROM_ADDRESS` | Yes | Sender address there | An address on the verified domain, or the spa Gmail |
| `MAIL_FROM_NAME` | Yes | Sender name there | Business name |
| `FORWARD_MAILPIT_PORT`, `FORWARD_MAILPIT_DASHBOARD_PORT` | No | Local Supabase catches mail | |

The production template also has `MAIL_USERNAME` and `MAIL_PASSWORD` (**secret**). Enter the new ones in the same Supabase screen.

## Web security

| Current name | Needed? | Replacement |
| --- | --- | --- |
| `FORCE_HTTPS` | Behaviour yes | Turn on "Always use HTTPS" in Cloudflare |
| `HSTS_ENABLED` | Behaviour yes | HSTS setting or header, only after HTTPS works everywhere |
| `TRUSTED_HOSTS`, `TRUSTED_PROXIES` | No | The platform routes only your domain |

## Error reports

| Current name | Needed? | Replacement |
| --- | --- | --- |
| `SYSTEM_ERROR_REPORTING_ENABLED` | Optional | `SENTRY_DSN` if using Sentry, or your own table |
| `SYSTEM_ERROR_RETENTION_DAYS` | Optional | Days in the `pg_cron` clean-up job (current default 30) |
| `SYSTEM_ERROR_BADGE_CACHE_SECONDS` | No | |

## Sentiment (all OPTIONAL)

| Current name | Purpose | Replacement | How to get |
| --- | --- | --- | --- |
| `SENTIMENT_CLASSIFIER_MODE` | Rules only, compare, or model | Same idea as a database setting; start on rules | |
| `SENTIMENT_MODEL_THRESHOLD` | Minimum confidence (0.80) | Same | |
| `SENTIMENT_MODEL_DRIVER` | Which model | Not needed: rules, or Gemini | |
| `GEMINI_API_KEY` | **Secret** API key | Worker secret, same name | Google AI Studio. Read the free tier data terms in [options.md](options.md) first |
| `SENTIMENT_GEMINI_MODEL`, `SENTIMENT_GEMINI_TIMEOUT` | Model and time limit (5 s) | Worker variables | See [feedback-and-sentiment.md](../03-rules/feedback-and-sentiment.md) |

## Google sign-in

| Current name | Needed? | Replacement | How to get |
| --- | --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Only if you offer Google sign-in | Supabase Auth, Google provider | Google Cloud Console, new OAuth web client |
| `GOOGLE_CLIENT_SECRET` | Same, **secret** | Same screen | Same. Make a new one; do not reuse the old |
| `GOOGLE_REDIRECT_URI` | No setting | Register Supabase's callback URL in Google | Shown on the Supabase provider screen |

## New settings the current app does not have

| Name | Kind | Purpose | How to make |
| --- | --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Public | Reach the project | Supabase |
| `SUPABASE_SECRET_KEY` | Secret | Server-only tasks | Supabase |
| `TURNSTILE_SITE_KEY` | Public | CAPTCHA widget | Cloudflare Turnstile (or hCaptcha) |
| Turnstile secret key | **Secret** | CAPTCHA check | Enter in Supabase Auth's CAPTCHA screen, not in the app |
| `ATTENDANCE_QR_SECRET` | Secret | Sign the one-minute attendance QR | 32 random bytes; see [attendance.md](../03-rules/attendance.md) |
| `SUPABASE_DB_URL` | GitHub secret | Backup | Supabase |
| `BACKUP_PUBLIC_KEY` | GitHub variable | Encrypt backups | `age-keygen` |
| `SUPABASE_ACCESS_TOKEN` | GitHub secret, OPTIONAL | Automatic migrations | Supabase account tokens |
| `CLOUDFLARE_API_TOKEN` | GitHub secret, OPTIONAL | Automatic deploys | Cloudflare API tokens, Workers edit only |

## About the old `APP_KEY`

It is needed only to read encrypted error messages in the old database, which need not be moved. Passwords do **not** depend on it: they are bcrypt hashes. Keep it, and a copy of the old settings file, in the owner's password manager until [cutover](cutover-from-hostinger.md) is signed off.
