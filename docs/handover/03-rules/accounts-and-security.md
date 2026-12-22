# Accounts and security

Who can sign in, how accounts are made and closed, and what protects the app and its data. Rules are for the new app unless a line says "the current app". Tables are in the [data model](../04-data/data-model.md). Setup steps are in [setup](../07-free-stack/setup.md).

Where to look: `08-reference-source/routes/auth.php`, `08-reference-source/app/Services/GoogleIdentity.php`, `08-reference-source/app/Http/Controllers/Admin/UserManagementController.php`, `08-reference-source/app/Http/Middleware/AddSecurityHeaders.php`.

## Tags

| Feature | Tag | Reason |
| --- | --- | --- |
| Email and password sign-in, sign-up, reset | KEEP | Basic access |
| Verified email before any workspace | SIMPLIFY | Keep the rule, but use Supabase Auth's own email and link |
| Staff accounts made by the super admin | KEEP | Nobody can sign up as staff |
| Protected super admin | KEEP | The owner cannot be locked out |
| Role and ownership checks inside every database function | KEEP | Core protection |
| Customer deletes own account | KEEP | Privacy |
| Google sign-in | OPTIONAL | A convenience that needs a Google Cloud setup. Without it, people whose old account used Google set a password with "Forgot password?" |
| Set a first password after a Google re-check | OPTIONAL | An emailed reset link gives the same result |
| Built-in error inbox | OPTIONAL | A free hosted error tracker does this |
| Public team chart and own team card | OPTIONAL | Only if the owner wants portraits on the website |

## Roles

One person has exactly one role, stored in `profiles.role`: `super_admin`, `admin`, `receptionist`, `therapist` or `customer`.

| Role | Signs in to | Can do |
| --- | --- | --- |
| Super admin | Admin dashboard | Everything an admin can, plus user accounts, creating therapists, system errors |
| Admin | Admin dashboard | Everything except the three items above |
| Receptionist | Reception dashboard | Appointments, customer contact details, payments, cards, gift vouchers, attendance code screen |
| Therapist | Therapist dashboard | Own published shifts, own visits, own commissions, attendance scan |
| Customer | My appointments | Own bookings, feedback, profile |

The full matrix is in [roles and access](../02-product/roles-and-access.md). These limits are easy to miss:

- **Admins and the super admin edit only a customer's internal notes and birth month and day.** They do not edit name, phone, address or contact preference. A receptionist edits phone, address, contact preference, notes, and birth month and day. Nobody on the staff changes a customer's name or email.
- A birth month and day is entered by staff only with the customer's agreement.
- A therapist can **view** own visits and their payments but not change them.
- A therapist can look up **every** customer, with phone, address, visit history and non-anonymous feedback. **ASK CLIENT** if that is wanted. Showing only their own customers is safer.
- A receptionist can issue and renew cards but not cancel them, and can sell vouchers but not void them.

## How data access is protected

Anyone can copy the public key and the address of the database from the website, and call the database without the website. So the database itself must refuse. The screens and the Worker only make things convenient.

| Layer | Rule |
| --- | --- |
| Tables | All in schema `app`, which the API does not expose. Row-level security is on for every table, with **no policies** and no table rights for `anon` or `authenticated`. Direct access is refused to everyone, admins included |
| Working functions | In `app`. They run with the owner's rights (`security definer`, `set search_path = ''`), so each one must check everything itself |
| Exposed functions | In `api`, the only exposed schema. Each is a thin `security invoker` function that calls the `app` function of the same name |
| Rights | Execute is taken away from everyone first, then given function by function, on both halves |
| Path | Browser, then Worker, then `api` function, always with the person's own access token. The browser talks to Supabase directly only to sign in |

Because nobody reaches a table, there is no list of policies per table. The table below takes its place.

**Every `app` function that a person calls starts with these checks, in this order:**

1. `auth.uid()` is not empty.
2. The profile exists, and the sign-in's email is verified.
3. The profile is active.
4. The role is allowed.
5. For a customer or therapist: the record is their own. If not, answer as if it does not exist.
6. Return only the columns that role may see.

The [data model](../04-data/data-model.md#one-complete-function) has one complete pair, `cancel_my_appointment`, to copy.

### Function by role

Y = may run it. "Own" = own records only. A dash means refused. The super admin may run everything in the Admin column. "Key" is the Worker using the secret key, with no person signed in.

| Function | Not signed in | Customer | Therapist | Receptionist | Admin | Super admin | Key |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `get_public_site`, `get_public_catalogue` | Y | Y | Y | Y | Y | Y | - |
| `get_public_team` (OPTIONAL) | Y | Y | Y | Y | Y | Y | - |
| `get_me`, `update_my_profile` | - | Own | Own | Own | Own | Own | - |
| `delete_my_account` | - | Own | - | - | - | - | - |
| `get_booking_options`, `get_online_slots` | - | Y | - | - | - | - | - |
| `record_booking_attempt`, `book_online` | - | Own | - | - | - | - | - |
| `list_my_appointments`, `get_my_appointment`, `cancel_my_appointment` | - | Own | - | - | - | - | - |
| `list_my_rewards`, `get_my_membership` | - | Own | - | - | - | - | - |
| `submit_feedback`, `list_my_feedback` | - | Own | - | - | - | - | - |
| `list_my_shifts`, `list_my_visits`, `get_my_visit` | - | - | Own | - | - | - | - |
| `list_my_visit_payments`, `list_my_visit_feedback`, `list_my_commissions`, `get_my_attendance` | - | - | Own | - | - | - | - |
| `get_dashboard` | - | - | Own | Y | Y | Y | - |
| `list_notifications`, `mark_notification_read` | - | - | Own | Own | Own | Own | - |
| `search_customers`, `list_customers`, `get_customer` | - | - | Y | Y | Y | Y | - |
| `create_guest_customer` | - | - | - | Y | Y | Y | - |
| `update_customer_contact` (phone, address, preference, notes, birthday) | - | - | - | Y | - | - | - |
| `update_customer_notes` (internal notes, birthday) | - | - | - | - | Y | Y | - |
| `set_online_booking_block`, `delete_guest_customer` | - | - | - | - | Y | Y | - |
| `get_staff_slots`, `list_appointments`, `get_appointment` | - | - | - | Y | Y | Y | - |
| `create_appointment`, `update_appointment`, `cancel_appointment`, `mark_no_show` | - | - | - | Y | Y | Y | - |
| `finish_appointment`, `quote_payment`, `create_payment`, `update_payment`, `list_payments`, `get_payment` | - | - | - | Y | Y | Y | - |
| `list_gift_vouchers`, `sell_gift_voucher`, `list_memberships`, `issue_membership`, `renew_membership` | - | - | - | Y | Y | Y | - |
| `void_gift_voucher`, `cancel_membership`, `save_membership_tier` | - | - | - | - | Y | Y | - |
| `list_lapsed_customers`, `give_reward` | - | - | - | Y | Y | Y | - |
| `list_rewards`, `dismiss_reward`, `save_customer_group` | - | - | - | - | Y | Y | - |
| `save_service`, `save_addon`, `get_settings`, `update_settings` | - | - | - | - | Y | Y | - |
| `list_hour_rules`, `save_opening_hours`, `save_hour_rule`, `end_hour_rule` | - | - | - | - | Y | Y | - |
| `get_roster`, `save_roster_draft`, `copy_last_roster`, `publish_roster` | - | - | - | - | Y | Y | - |
| `list_therapists`, `update_therapist`, `save_schedule_exception`, `delete_schedule_exception` | - | - | - | - | Y | Y | - |
| `list_commissions`, `pay_commission` | - | - | - | - | Y | Y | - |
| `list_feedback`, `get_report`, `export_rows` | - | - | - | - | Y | Y | - |
| `list_attendance`, `correct_attendance` | - | - | - | - | Y | Y | - |
| `list_accounts`, `update_account` | - | - | - | - | - | Y | - |
| `record_attendance_scan` | - | - | - | - | - | - | Y |
| `list_unfinished_sign_in_jobs`, `mark_sign_in_deleted`, `delete_old_rows`, `heartbeat` | - | - | - | - | - | - | Y |

- In the database, all signed-in roles share one database role, `authenticated`. The grant only says "signed in". The function's own role check does the rest.
- `anon` gets only the first two rows. `service_role` gets only the last two.
- `export_rows` and long lists are read page by page, because the API returns at most 1,000 rows a call.
- `search_customers` needs at least 2 characters and returns at most 15 customers.
- Storage rules for photo uploads cannot read `app.profiles`. Give them a small function, `app.can_manage_photos()`, that answers yes or no for the signed-in person. It is not in `api`.
- A new function gets a row here before it gets a grant.

### Hidden columns

| Column | Never returned to |
| --- | --- |
| `appointments.internal_notes`, `customers.notes` | Customers |
| `customers.online_booking_block_reason` | Customers. Receptionists and therapists see only that online booking is paused |
| `memberships.cancel_reason` | Customers |
| `settings.commission_rate` | Everyone except admins and the super admin. A therapist sees the rate stored on own commissions |
| Customer name, code and links on anonymous feedback | **Every** role, including admin. Searching by name must not find it |
| Therapist and customer emails | Customers. The therapist picker returns only an id, a name and a photo |
| Other customers' data of any kind | Customers. A taken slot is just "not available" |

### Where the secret key is used

The secret key passes every check, so only the Worker holds it, and only for these jobs:

| Job | Before using the key |
| --- | --- |
| Create or ban a staff sign-in, or change its email | Call `get_me` with the person's token. Go on only if the answer is an active super admin |
| Delete a sign-in | Only for a profile the database already lists as anonymised |
| Record an attendance scan | Check the person's token and the code's signature. Pass on only the verified user id |
| Scheduled jobs | No person involved |

## Customer sign-up

| Field | Rule |
| --- | --- |
| Name | Required, up to 255 characters |
| Email | Required, valid, unique. Trimmed and saved in lower case |
| Phone | Optional, up to 30 characters |
| Password | Required, typed twice, at least 8 characters |

1. Supabase Auth creates the sign-in and sends the verification email.
2. A database trigger creates the profile, **always with the role `customer`**, and the customer record with a new code. A role sent with the sign-up is ignored.
3. The person gets **no session yet**. Show "Check your email" with a "Send it again" button.
4. The link lasts 60 minutes. After it is opened, they can sign in.

If the email is already used, show the same "Check your email" page. Do not reveal that an account exists.

## Signing in

- Email and password. Wrong details give one message for both cases, so nobody learns which emails exist.
- An unverified person gets no session. Show "Check your email" and offer to send the link again.
- A switched-off person gets: "This account is inactive. Please contact an administrator."

### Google sign-in (OPTIONAL)

| Case | Result |
| --- | --- |
| The Google email matches a verified account | Google is added to that account. Role and name do not change |
| Nobody has that email | A new customer |
| The account is switched off | Refused with the inactive message |
| Anything fails | "Google sign-in could not be completed. Please try again." |

- **The name is taken from Google only when the account is created.** The current app replaces it at every sign-in and undoes names people edited.
- **An account that never verified its email must not survive the link with its old password.** Otherwise someone could sign up first with another person's email and keep access after the real owner arrives through Google. The current app has this weakness. Supabase documents that it removes unverified sign-in methods when linking ([identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)). Test it.

## Staff accounts

Only the super admin makes them, on the user accounts page.

1. Enter name, email and role. Roles offered: admin, receptionist, therapist, customer. Never super admin.
2. The Worker checks that the caller is the super admin, then creates the sign-in and sends an invitation email. The trigger makes a customer profile, as for everyone.
3. The app then calls `update_account` with the super admin's own token to set the name, role and active state. If this step fails, the person is only a customer. Show the error and let the super admin try again.
4. The person opens the link and sets a password. **Opening an invitation or reset link also proves the email**, so no second verification is needed. If the invitation is lost, "Forgot password?" does the same.

The current app sends no invitation. Staff there had to be told in person.

| Rule | Message or effect |
| --- | --- |
| The super admin cannot be edited here | 403: "The protected super administrator cannot be changed." |
| Role becomes therapist | A therapist record is created or restored, and is bookable |
| Role leaves therapist | The therapist record is soft-deleted |
| Role leaves customer | An **unused** customer record is deleted. A **used** one is soft-deleted. Used means it has a visit, payment, card, reward, voucher or feedback |
| Role becomes customer | A customer record is created or restored |
| A therapist with a future confirmed visit loses the role or is switched off | Refused: "Change blocked because this therapist has a future confirmed appointment. Reschedule or cancel the affected visit first." List the visits |
| Staff email is wrong or has changed | The super admin types the new one. The Worker changes the sign-in with the secret key, ends the person's sessions, and the person confirms with a reset link sent to the new address. Their history stays on the same account |
| Email belongs to a customer or to the super admin | It cannot be changed here |

A new therapist also needs services and roster shifts before anyone can book them. See [rosters and operating hours](rosters-and-operating-hours.md).

## The super admin

- The super admin is the one profile with the role `super_admin`. A unique index allows only one. **The running app never compares email addresses.** (The current app also compares the email with a server setting on every request.)
- No screen and no `api` function can give this role.
- Setup, once: the owner signs up and verifies the email. Then run this as the database owner, with the address from the `SUPER_ADMIN_EMAIL` setting. It has not been run:

```sql
begin;
update app.profiles p
set role = 'super_admin'
from auth.users u
where u.id = p.id
  and lower(u.email) = lower('owner@example.com')  -- the SUPER_ADMIN_EMAIL value
  and u.email_confirmed_at is not null;            -- must report 1 row
delete from app.customers c
using app.profiles p
where c.user_id = p.id and p.role = 'super_admin';  -- the empty customer record
commit;
```

- To hand the role to another person, change the old owner to `admin` first, then repeat the step. Do both in one transaction.
- Do not ship a default password.
- **ASK CLIENT:** which person and email is the owner's account? Keep the answer out of this package.

## Passwords and email

| Action | Rules |
| --- | --- |
| Forgot password | Always answer "If an account exists for that email, a password reset link has been sent." Never reveal whether it exists |
| Reset link | Valid 60 minutes, one use, at most one email per minute to the same person. It also proves the email |
| After a reset | End **all** other sessions on every device |
| Change password | Type the current password again first. Ends all other sessions |

People cannot change their own sign-in email in the app. It is shown on the profile page but not editable. For staff, the super admin can change it (see above). A technical person could still ask Supabase Auth directly to change it, which needs a confirmation by email. The trigger in the data model then keeps the copy in `profiles` right.

## Switching an account off

1. `update_account` sets `is_active` to false. This works **at once**, because every function checks it.
2. The Worker then bans the sign-in, so no new session can start. If this fails, the scheduled job tries again. The person has no access in the meantime.

Records stay as they are. Switching on again reverses both steps.

## Sessions

| Setting | Value |
| --- | --- |
| Signed out after | 120 minutes without activity, as today. How to do it on the free plan is in the [settings list](../07-free-stack/settings-list.md) |
| Access token life | Choose a short one, such as 15 minutes. After "end all sessions", a token already given out works until it expires |
| Where kept | By the Supabase library in the browser. A malicious script could read it, so the content security policy below is required, not optional |
| Forged requests from other sites | The app sends its token in a header, not in a cookie, so other sites cannot use it |

## Limits on tries

Sign-in protection is Supabase Auth's own: limits per IP address, plus a CAPTCHA that you turn on for sign-up, sign-in and password reset. The numbers are in [setup](../07-free-stack/setup.md). **There is no "5 tries per email" rule in the new app.**

| Action | New app | Current app, for reference |
| --- | --- | --- |
| Sign-in | Supabase limits per IP address, and CAPTCHA | 5 wrong tries per email and IP, then one minute |
| Sign-up, reset, Google | Same | 10 per minute per email and IP, 30 per hour per IP |
| Emails to one person | One per 60 seconds | 6 per minute |
| Online booking | At most 3 tries in 10 minutes, counted in `booking_attempts`. See [booking and availability](booking-and-availability.md) | Same number, counted in memory |

The Worker must not keep counters in memory, because its copies do not share memory.

## Security headers

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Camera, microphone and location off. Camera allowed for the attendance scan page only |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` |
| `Strict-Transport-Security` | One year with subdomains, only after HTTPS works everywhere |
| `Content-Security-Policy` | **New; the current app has none.** Allow only your own scripts, the Supabase project, the CAPTCHA provider, and nothing inline |

- **The attendance page must be opened with a full page load.** The browser reads the camera permission when a page loads. Moving there inside the app keeps the "camera off" rule of the page before.
- The browser sends the scanned code to the Worker. The Worker checks the signature and calls `record_attendance_scan` with the secret key. See [attendance](attendance.md).
- Force HTTPS. Send private data as "private, no-store".

## Photos and files

| Rule | Service photo | Staff portrait |
| --- | --- | --- |
| Person may pick | JPG, PNG or WebP, up to 20 MB. Larger ones are refused in the browser | Same |
| Browser makes | WebP, longest side up to 1200 pixels | WebP, square crop, up to 480 pixels |
| Limit on that result | 2 MB, and 4000 by 4000 pixels | Same |
| Worker checks | The file's first bytes say WebP, and the size | Same |
| Who can upload | Admin, super admin | The person, or an admin |

- Never enlarge a small photo. Converting to WebP in the browser also removes location data.
- Use random file names. Never use the uploaded name.
- Delete the old file only after the new one is saved. Delete the new file if saving the record fails.
- On failure: "The photo could not be saved. Please select another image or try again."
- These photos are public by design. Everything else is private: history import files are deleted after use (see [history import](history-import.md)), and exports are made in the browser, not stored.

### Team card (OPTIONAL)

Staff edit their own photo, title (up to 80 characters) and short bio (up to 280). An admin decides who is shown, the level (owner, leadership, team) and the order. A level is needed to show someone. The public page shows only name, role label, photo, title and bio. Only the super admin edits the super admin's card. Get each person's agreement first.

## Errors

Friendly error pages show a short text, a way back and a reference code. They never show technical details.

| Status | Text |
| --- | --- |
| 401 | Please sign in. |
| 403 | You do not have access to this page. |
| 404 | We could not find that page. |
| 429 | Too many requests were sent. |
| 500 | We could not complete that request. |
| 503 | This service is not available right now. |

### Error inbox (OPTIONAL)

The current app records every 4xx and 5xx response for the super admin. If you use a hosted tracker instead, keep these outcomes:

- Same errors are grouped, with a count and first and last time. A resolved group reopens when it happens again.
- Remove passwords, tokens, keys and sign-in headers before storing. Do not store query strings, form values or database values.
- Single events are kept 30 days.
- Recording an error must never break the page the user sees.

## Customer deletes their account

Only customers can do this. Staff accounts are switched off by the super admin.

**Before:** the person types the password again (or signs in to the same Google account again). `delete_my_account` refuses unless that sign-in is less than 10 minutes old, judged from the sign-in time inside the access token, not from anything the browser says.

**Step 1, in the database, in one transaction:**

| Cleared or changed | Kept |
| --- | --- |
| Profile name becomes "Deleted customer". Email becomes `deleted-customer-` plus the profile id plus `@accounts.invalid` | Visits, payments, commissions |
| Phone, birth month and day, address, contact preference, notes, booking-pause reason | Feedback rating |
| Customer notes and internal notes on their visits | Cards and gift vouchers, without the buyer's typed name |
| Profile switched off, `anonymized_at` set, customer record soft-deleted | Rewards already used |
| Future confirmed visits are **cancelled**, reason "Account deleted" | |
| Available rewards are dismissed | |

Lock in the usual order, and save. From this moment the person has no access.

**Step 2, by the Worker with the secret key:** delete the sign-in at Supabase, then call `mark_sign_in_deleted`. If this fails, the scheduled job tries again until `sign_in_deleted_at` is filled. The profile row stays, because history points at it.

After step 2 the same email can sign up again as a new customer.

The current app clears less: it leaves future visits, visit notes and buyer names in place.

**Guest customers** have no account. An admin clears one with `delete_guest_customer`: same table, without the sign-in step. This is new.

**ASK CLIENT:** keep or clear the text of old feedback comments? They may name people. Until answered, clear the comment and keep the rating.

## Privacy policy page

Public page, linked from sign-in. Cover these topics in plain words:

1. What is collected: contact details, birth month and day if given, visits, notes, payments (never card numbers), feedback, sign-in data.
2. Why it is used.
3. Who can see it, by role, and which outside companies are used: hosting, database, email, CAPTCHA, and Google if offered.
4. Whether feedback comments go to an outside AI service. If they do, say that the provider's free plan may keep them, that emails, phones, links and booking numbers are removed first, and that **names are not**. See [feedback and sentiment](feedback-and-sentiment.md).
5. How to see, correct or delete data.
6. Contact details for questions.

**Missing today:** how long data is kept, and who is responsible for privacy requests. **ASK CLIENT** for both.

The policy text is a starter, not legal advice. The spa handles personal data and visit notes that may mention health, so ask a professional what the Philippine Data Privacy Act of 2012 (Republic Act 10173) requires. Ask about consent, registration, a data protection officer, retention, breach notices and data stored outside the country.

## Before launch

- Every secret is in the host's settings. Names only are in the [settings list](../07-free-stack/settings-list.md). Make new keys; do not reuse old ones.
- No demo accounts in production.
- For each row of "Function by role", a test shows that every other role is refused, and that a customer or therapist cannot reach another person's record.
- A direct call to a table is refused for every role.
- A backup has been restored once as a test.

## Test cases

| # | Given | When | Then |
| --- | --- | --- | --- |
| 1 | New customer Ana signs up with `Ana@Example.com` | Account is saved | Email is `ana@example.com`, role customer, customer code made, no session, "Check your email" |
| 2 | Someone adds `role: admin` to the sign-up data | Account is saved | Role is customer |
| 3 | Ana has not verified | Signs in with the right password | No session. "Check your email" |
| 4 | Ana's verified token | Calls `api.list_customers` directly, without the website | Refused, 403 |
| 5 | Any token, or none | Asks the API for the table `customers` | Refused. The table is not exposed |
| 6 | Nobody signed in | Calls `api.book_online` | Refused. No right to run it |
| 7 | Therapist A's token | Calls `api.record_attendance_scan` directly | Refused. Only the Worker's key may run it |
| 8 | Ana's token | Cancels Ben's appointment by its number | "We could not find that appointment." Nothing changes |
| 9 | Therapist A | Opens Therapist B's visit | Same answer as a visit that does not exist |
| 10 | Therapist A | Opens the week | Own published shifts only. No draft |
| 11 | Ana opens her visit | It has internal notes | The answer does not contain them, also not hidden in the data |
| 12 | Anonymous review by Ana | The super admin opens it, or searches for "Ana" | "Anonymous customer". Not found by name |
| 13 | Unknown email | Uses "Forgot password?" | Same message as a known email |
| 14 | Super admin makes an account for Therapist A | A opens the invitation and sets a password | Signed in as a therapist. No second verification |
| 15 | The same, but the invitation is lost | A uses "Forgot password?" | Gets a link, sets a password, signed in |
| 16 | A new therapist account | Role changes from customer to therapist | The empty customer record is deleted |
| 17 | Ana has 3 past visits | Super admin makes her a receptionist | Her customer record is soft-deleted. The 3 visits stay |
| 18 | Admin | Calls `update_account` | 403 |
| 19 | Super admin | Tries to edit the super admin account, or give someone that role | Refused |
| 20 | Therapist A has a confirmed visit tomorrow | Super admin switches A off | Refused, visit listed |
| 21 | Receptionist is signed in | Super admin switches the account off | The very next action is refused, even if the sign-in ban failed |
| 22 | Receptionist | Saves a customer with a new phone and a new name | Phone changes, name does not |
| 23 | Admin | Sends a new phone for a customer | Refused. Notes and birth month and day are accepted |
| 24 | Ana is signed in on a phone and a laptop | Changes the password on the laptop | Phone is signed out no later than the token's life. Laptop stays signed in |
| 25 | Ana signed in 3 hours ago | Calls `delete_my_account` | Refused until she types the password again |
| 26 | Ana has 3 past visits and 1 tomorrow | Deletes the account | Tomorrow's visit is cancelled. Past visits show "Deleted customer". Revenue is unchanged |
| 27 | Case 26, but Supabase does not answer in step 2 | The scheduled job runs | The sign-in is deleted then. Ana had no access in between |
| 28 | Admin picks an 8 MB photo, 6000 by 4000 pixels | Uploads | Saved as WebP, 1200 by 800 pixels |
| 29 | Admin picks a 25 MB photo | Uploads | Refused in the browser |
| 30 | A PDF renamed to `.webp` | Sent straight to the Worker | Refused. The first bytes are not WebP |
| 31 | Therapist goes from the dashboard to the scan page | The page opens | Full page load, and the camera prompt appears |
| 32 | Any other page | Asks for the camera | Blocked by the browser |
| 33 | OPTIONAL: someone signed up with Ana's email and never verified it | Ana signs in with Google | Ana gets in. The other person's password no longer works |
| 34 | OPTIONAL: Ana edited her name here | Signs in with Google again | Her edited name stays |
