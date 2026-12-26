# Setting up on a Windows PC

`casa-test` is the Supabase project used for development. It holds made-up data only. `casa-prod`, the live one, does not exist yet.

Run every command in PowerShell, in the project folder.

## 1. What you need

- **Node.js 24.15 or newer** ([nodejs.org](https://nodejs.org)). Check with `node --version`.
- **Git**.
- **Microsoft Edge**, which comes with Windows. The browser tests use it.
- **No Docker.** Do not use `supabase start` or any command that needs Docker.

## 2. Install and daily commands

Copy the project from GitHub with Git, then:

```powershell
npm ci
```

To run the app you also need the local files in part 3. Then:

```powershell
npm run dev
```

Open `http://localhost:5173`. Press Ctrl+C to stop. **The app uses the real `casa-test`**: what you do in it is saved there, and sign-up and password reset can send real email.

| Command | What it does | Needs | Touches `casa-test` |
| --- | --- | --- | --- |
| `npm run dev` | App and API on port 5173 | `.env.local`, `.dev.vars` | Yes |
| `npm run build` | Checks types, builds into `dist`, looks for secrets | `.env.local`, `.dev.vars` | No |
| `npm run preview` | Serves the last build on port 4173 | A build | Yes |
| `npm run lint`, `npm run typecheck` | Check the code | Nothing | No |
| `npm test` | Unit and API tests | Nothing | No |
| `npm run test:e2e:standin` | Browser tests in Edge on ports 4173 and 4174, with outside services faked | Edge | No |
| `npm run check:secrets` | Looks for secrets in the files staged for a commit. Run before every commit | Git | No |
| `npm run test:db` | Database tests | `.env.casa-test.local` | **Yes** |
| `npm run try:first` | Trials of how Supabase sign-in behaves | `.env.casa-test.local` | **Yes** |
| `npm run test:link` | Opens a confirm or reset page without sending email. Keep `npm run dev` running | `.env.casa-test.local` | **Yes** |
| `npm run db:push` | Applies database changes (part 5) | `.env.casa-test.local` | **Yes** |
| `npm run accounts:test` | Makes or resets the test accounts (part 6) | `.env.casa-test.local` | **Yes** |
| `npm run admin:make` | Makes an account the owner (part 7) | `.env.casa-test.local` | **Yes** |
| `npm run test:e2e` | Builds, then runs 23 browser tests of the finished app against `casa-test`: every role, password reset, the confirm link, the Services pages and Opening hours. It fails if the real menu or opening hours change while it runs, so do not edit them meanwhile. Sends no email. Needs the accounts from `npm run accounts:test`. A third run within 5 minutes may pause, because Supabase limits sign-ins | All three files, port 4173 | **Yes** |

Run only one database command or test at a time.

The Google trials script, `scripts/try-google.ts`, also changes `casa-test`, and one of its cases sends a real email. Read the top of the file before using it.

## 3. The three local files

Create them in the project folder. They are not in Git, so a new PC does not get them. Write one `NAME=value` per line, without quotes.

**`.env.local`** is built into the app, so anyone using the app can see these values.

| Name | Where to get it |
| --- | --- |
| `VITE_SUPABASE_URL` | The project URL of `casa-test`, shown by the **Connect** button in the Supabase dashboard |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Settings > API Keys, publishable key |
| `VITE_TURNSTILE_SITE_KEY` | The test **site** key in [design 0003, section 8](decisions/0003-foundation-and-sign-in-design.md#8-captcha) |
| `VITE_GOOGLE_SIGN_IN` | Leave this line out. Google stays off until row 24 of the [dashboard checklist](decisions/0003-foundation-and-sign-in-design.md#12-dashboard-checklist-for-casa-test) |

**`.dev.vars`** is read by the API. Keep this file present, even if you only work on the screens.

| Name | Where to get it |
| --- | --- |
| `SUPABASE_URL` | Same project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Same publishable key |

**`.env.casa-test.local`** holds the secrets. Only the scripts and database tests read it.

| Name | Where to get it |
| --- | --- |
| `SUPABASE_URL` | Same project URL, with no `/` at the end |
| `SUPABASE_PUBLISHABLE_KEY` | Same publishable key |
| `SUPABASE_SECRET_KEY` | Settings > API Keys, secret key. **Never put it in another file** |
| `DATABASE_URL` | **Connect** button, **Session pooler** (port 5432), with the database password filled in. In the password, write special characters in web form (`@` is `%40`). Remove any `?` and what follows it |
| `TEST_ACCOUNT_PASSWORD` | The test account password from your password manager: 32 to 72 plain characters, random, used nowhere else. On a second PC use the same one |

**Never do this with these files:**

- never commit them, or copy their contents into code or documents;
- never paste them, or anything in them, into chat, email, an issue or a screenshot;
- never share the folder with them inside.

The publishable key is not a password, but keep it out of Git too: while `casa-test` uses test CAPTCHA keys, anyone with it could send email through our sender. If a secret gets out, replace it in the Supabase dashboard straight away.

The database certificate, `certs/supabase-ca.crt`, is already in the project. It is not secret.

Once on each PC, before the first `npm run db:push`, sign in to the Supabase command line:

```powershell
npx supabase login
```

## 4. Dashboard settings

Only for a new Supabase project, or to check the settings. Follow [design 0003, section 12](decisions/0003-foundation-and-sign-in-design.md#12-dashboard-checklist-for-casa-test), and check that the project name says `casa-test` before every change. The order it was really done in:

1. Rows 1 to 14: sign-in settings, certificate, keys and local files.
2. Push the database changes (part 5).
3. Row 15, the Data API setting. It can only be done **after the first migration**, which creates the `api` schema.
4. Later, **rows 16 to 18 in one sitting**: create the Gmail app password, turn on custom SMTP, then set every [email template](design/email-templates.md). Between these steps Supabase's default templates are active, so do not stop halfway. The app password goes into the Supabase SMTP page only.
5. Rows 19 to 24 are for Google sign-in, which is off.

## 5. Database changes

Change the database only with a new SQL file, written by hand, in `supabase/migrations/`. Name it like the others: date and time, then a short name. **Never edit a file that has been pushed.** Fix a mistake with a new file.

```powershell
npm run db:push
```

It first does a dry run, then asks you to confirm. Before saying yes, check that:

- the `Target:` line shows `casa-test` (its project ref is in `scripts/lib/guard.ts`);
- the files listed are only the new ones you expect.

If either looks wrong, answer no. Never reset a database without the owner's approval, and never reset `casa-prod`.

## 6. Test accounts

```powershell
npm run accounts:test
```

It makes what is missing and sets the seven accounts back to their password, role and state. No email is sent.

| Email | Account |
| --- | --- |
| `owner@casa-test.invalid` | Owner (super admin) |
| `admin@casa-test.invalid` | Admin |
| `reception@casa-test.invalid` | Receptionist |
| `therapist@casa-test.invalid` | Therapist |
| `customer@casa-test.invalid` | Customer |
| `inactive@casa-test.invalid` | Switched-off customer |
| `unverified@casa-test.invalid` | Email not confirmed |

All seven share one password, `TEST_ACCOUNT_PASSWORD`. This line copies it to the clipboard without showing it:

```powershell
((Get-Content .env.casa-test.local | Where-Object { $_ -like 'TEST_ACCOUNT_PASSWORD=*' }) -replace '^TEST_ACCOUNT_PASSWORD=', '').Trim() | Set-Clipboard
```

Paste it into the sign-in form only, then copy something else. If Windows clipboard history is on (Win+V), remove it from there too.

## 7. Making the owner account (super admin)

A person does this once per project. There is no default password.

On `casa-test` it is already done: `owner@casa-test.invalid` holds the role, so trying another account says "There is already an owner account."

To run the step on a project with no owner yet:

1. The future owner creates an account in the app and confirms the email.
2. Run `npm run admin:make`.
3. Type that account's email when asked. It is not saved or printed.
4. "1 account changed." means done. "0 accounts changed." means the email is unknown, not confirmed, or the account is switched off.

**`casa-prod`:** the script refuses to run there. It needs a separate reviewed change at launch, and a set order (email templates first, then sign-up and a password reset, then this step). Follow [design 0003, section 10](decisions/0003-foundation-and-sign-in-design.md#10-super-admin-step-test-accounts-and-the-guard).

## 8. Problems seen

**"status 0", "the connection dropped" or "This service is not available right now."** Usually the connection dropped. One home network used for this project drops about half of new connections to Cloudflare addresses, which includes Supabase. This check opens ten fresh connections:

```powershell
1..10 | ForEach-Object { curl.exe -s -o NUL -m 10 -w "%{http_code}\n" https://www.cloudflare.com/cdn-cgi/trace }
```

Ten lines of `200` are good. Any `000` is a dropped connection: use another network, such as a phone hotspot, and run again. If all are `200` and the app still says the service is not available, check `.dev.vars` and that `casa-test` is not paused in the dashboard.

**"Refused: this is not casa-test."** `SUPABASE_URL` or `DATABASE_URL` in `.env.casa-test.local` is missing or wrong. Check them against part 3.

**"Port 5173 is already in use."** The app is probably running in another window; stop it there. To see which program holds the port:

```powershell
Get-Process -Id (Get-NetTCPConnection -LocalPort 5173 -State Listen).OwningProcess
```

**"The app is not set up yet" or "Missing VITE_..."** Add the named setting to `.env.local`, then restart the app.

**"node: .env.casa-test.local: not found"** Create the file (part 3).

**Two passwords get mixed up.** The **database password** goes only inside `DATABASE_URL`. `TEST_ACCOUNT_PASSWORD` is what the seven test accounts type to sign in. They are different.

**Trial accounts left behind** (`t-...@casa-test.invalid`) after a broken run are removed by the next `npm run test:db` or `npm run try:first` that runs at least an hour after they were made. Do not delete users only in the dashboard: the leftover record blocks that email. Accounts from the Google trials are removed with that script's `remove` command.
