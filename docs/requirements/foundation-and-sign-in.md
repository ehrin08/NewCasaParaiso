# Foundation and sign-in

- **Status:** Approved by the user on 2026-12-22, with assumptions A1 to A7. Built and tested with stand-ins. On `casa-test`, the database, the test accounts and signing in work; checks with real email are still to come.
- **Date:** 2026-12-22
- **Phase:** first slice of handover phase 1.
- **Design:** [0003](../decisions/0003-foundation-and-sign-in-design.md). AC-11, 13, 18, 27 and 32 use the wording it proposes.

## Sources

| Key | File or origin |
| --- | --- |
| REQ | The request for this feature |
| CL | [CLAUDE.md](../../CLAUDE.md) |
| D1 | [0001: Stack](../decisions/0001-stack.md) |
| D2 | [0002: Decisions before building](../decisions/0002-pre-build-decisions.md) |
| SEC | [Accounts and security](../handover/03-rules/accounts-and-security.md). "SEC t3" means its test case 3 |
| ROL | [Roles and access](../handover/02-product/roles-and-access.md) |
| FEA | [Features](../handover/02-product/features.md) |
| SCR | [Screens](../handover/02-product/screens.md) |
| SET | [Setup](../handover/07-free-stack/setup.md) |
| CFG | [Settings list](../handover/07-free-stack/settings-list.md) |
| **A** | Assumption. Not from any source. Please confirm |

D1 and D2 win over the handover.

## 1. Purpose

Give the spa a working, secure base: people can create an account, prove their email, sign in and reach the right home page for their role. Later features build on it. (REQ)

## 2. Users

| Role | Label on screen | How the account is made | Home page |
| --- | --- | --- | --- |
| `super_admin` | Owner (ROL) | Signs up, then the one-time step | Admin Today |
| `admin` | Administrator (ROL) | Test script for now | Admin Today |
| `receptionist` | Receptionist (A) | Test script for now | Reception Today |
| `therapist` | Spa specialist | Test script for now | Therapist Today |
| `customer` | Customer (A) | Signs up | My appointments |

Home pages are from ROL. Nail staff also use the `therapist` role; "Spa specialist" covers both.

## 3. Scope

### In scope (REQ)

1. React + Vite + TypeScript app and Hono API on one Cloudflare Worker, run locally against `casa-test`, with build, lint, type-check, test and a health check.
2. Tables for profiles, customers and therapists, with direct access refused to everyone.
3. Sign-up, check your email, verification, sign-in, sign-out, forgot and reset password, inactive accounts, 120-minute inactivity sign-out.
4. Five roles, their home pages, and refusal of other roles' pages.
5. One-time super admin step.
6. Shared page shell and error pages.
7. Security headers. Added by the Project Manager from question N3, approved with the plan.

### Out of scope, and the gap each leaves

| Deferred | Gap until built | Must close before |
| --- | --- | --- |
| Privacy policy page | Sign-up collects name, email and phone with **no privacy notice** (SEC, FEA) | Any real customer signs up |
| User accounts page and staff invitations | No way in the app to create staff, change roles or switch an account off. Test script only | Real staff use it |
| Customer account deletion | A customer cannot remove their data (SEC) | Real customers |
| My profile and change password | A person cannot fix their name or phone. Password changes only through "Forgot password?" | Real customers |
| Real email sender (custom SMTP) | Customers cannot receive verification or reset emails (D1, D2) | Launch |
| Real CAPTCHA keys | No real bot protection (SEC, SET) | Launch |
| Google sign-in | Now added, approved on 2026-12-23. See [Google sign-in](google-sign-in.md) | See that file |
| Services, booking, payments, public homepage | Home pages are placeholders. No "Contact us" or "Book" path | Later features |
| Deployment and `casa-prod` | Runs on the developer's PC only. The user approves every deploy (D2) | Launch |

## 4. Business rules

### Accounts

| ID | Rule | Source |
| --- | --- | --- |
| R1 | One person has exactly one role and an active or inactive flag | SEC, ROL |
| R2 | Only customers can register themselves. A role sent with sign-up is ignored | SEC, ROL |
| R3 | A new sign-up gets a profile and a customer record with a new customer code | SEC |
| R4 | Sign-up fields: name (required, up to 255), email (required, valid, unique, trimmed, lower case), phone (optional, up to 30), password (required, typed twice, at least 8) | SEC |
| R5 | No session until the email is verified | SEC, FEA |
| R6 | Verification link lasts 60 minutes. Reset link lasts 60 minutes and works once | SEC |
| R7 | At most one email per 60 seconds to the same person | SEC, SET |
| R8 | Never reveal whether an email has an account: sign-up, sign-in, reset | SEC, FEA |
| R9 | Opening a reset link also proves the email | SEC, FEA, SET |
| R10 | After a password reset, all other sessions on every device end | SEC |
| R11 | A switched-off account is refused at once, on the next action | SEC, ROL |
| R12 | Signed out after 120 minutes without activity. Done in the app, because the free plan has no setting for it | SEC, CFG |
| R13 | Access token life is short, such as 15 minutes | SEC |
| R14 | Sign-in protection is Supabase Auth's per-IP limits plus CAPTCHA. There is no "5 tries per email" rule | SEC, SET |

### Roles and protection

| ID | Rule | Source |
| --- | --- | --- |
| R15 | Every signed-in screen needs an active account with a verified email. Another role's screen gives 403. Enforce on the server, not only on screen | ROL, SEC, REQ |
| R16 | Tables are not exposed. Row-level security on, no policies, no table rights. Refused to everyone, admins included | SEC, SET |
| R17 | Only the `api` schema is exposed. Every function a person calls checks: signed in, verified, active, role, own record | SEC, SET |
| R18 | The secret key never reaches the browser or Git | SEC, SET |
| R19 | Exactly one super admin, decided by role only. No screen or function can give the role. No default password | SEC, ROL |
| R20 | The super admin is set up once, from a verified account. The running app never compares email addresses | SEC, SET |
| R21 | Develop and test on `casa-test` with made-up data only. No Docker. Database changes only by hand-written migrations. Database tests run one at a time and clean up | CL, D1 |

## 5. CAPTCHA

The handover requires CAPTCHA on sign-up, sign-in and password reset before launch (SEC, SET). It names Cloudflare Turnstile or hCaptcha. It does not say how to handle it in development.

**Proposed (A), see question B3:**

- Build the CAPTCHA step into these forms in this feature.
- On `casa-test`, use test keys that always pass, so no person solves a puzzle. The Tech Lead must confirm that the provider offers such keys and that Supabase accepts them. Not checked.
- Real keys are added at launch.

## 6. Test email

| Fact | Source |
| --- | --- |
| Built-in email reaches only the Supabase organization's team members | D1, D2 |
| It sends very few emails an hour (the handover says 2) | D1, SET |
| Automated tests use pre-confirmed, made-up accounts and must not need real email | D1, D2 |

- Signing up on `casa-test` with a non-team address may fail, because the email cannot be sent. (A: not tried)
- Automated tests of link flows need a way to get a link without sending it. The Tech Lead chooses it. (A)
- **Auto** criteria about sign-up, resend and reset (such as AC-14 to 18 and 28) must pass without sending an email: use accounts made by the test script, or stand-in replies from Supabase. A stand-in does not prove what the real service sends back. (A)
- Checks a person must do by hand with real email: AC-12, 13, 25, 26 and 27. They need a custom sender on `casa-test`, because Supabase's built-in email cannot carry the app's own links ([0003](../decisions/0003-foundation-and-sign-in-design.md), Q1). The other work does not wait for it.

## 7. Messages

| Where | Text | Source |
| --- | --- | --- |
| Inactive account | "This account is inactive. Please contact an administrator." | SEC |
| Forgot password, always | "If an account exists for that email, a password reset link has been sent." | SEC |
| Resend verification | "Verification link sent." | SCR |
| Screen heading after sign-up | "Check your email" | SEC |
| Resend button | "Send it again" | SEC |
| Wrong email or password | "The email or password is not correct." | **Proposed** |
| Passwords differ | "The passwords do not match." | **Proposed** |
| Password too short | "Use at least 8 characters." | **Proposed** |
| Expired or used link | "This link is no longer valid. Request a new one." | **Proposed** |
| Signed out for inactivity | "You were signed out after 120 minutes without activity. Please sign in again." | **Proposed** |
| Hint on "Check your email" | "No email? Check your spam folder, or try Forgot password." | **Proposed** |

Error page texts (SEC):

| Status | Text |
| --- | --- |
| 401 | Please sign in. |
| 403 | You do not have access to this page. |
| 404 | We could not find that page. |
| 429 | Too many requests were sent. |
| 500 | We could not complete that request. |
| 503 | This service is not available right now. |

## 8. Acceptance criteria

**Auto** = an automated test passes. **Manual** = a person checks it.

### Foundation

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-1 | After install and local keys, `npm run dev` serves the app and the API from one local address, using `casa-test`, with Docker not running | Manual | REQ, D1 |
| AC-2 | The build, lint, type-check and test commands each finish with no errors. Each fails when an error of its kind is put in on purpose | Manual | REQ |
| AC-3 | `/api/health` returns success only after a real answer from the database | Auto | REQ, SET, FEA |
| AC-4 | With the database unreachable (wrong address in a test), `/api/health` returns 503. Neither answer contains keys, addresses or database error text | Auto | SEC, A |
| AC-5 | Reloading the browser on any app address shows that page, not a server 404 | Auto | SET |
| AC-6 | `.dev.vars*` and `.env*` are ignored by Git. No secret key is in Git or in the built browser files | Auto | SEC, SET |
| AC-7 | All tables and functions of this feature come from migration files. `supabase link` and `supabase db push` work on `casa-test` with Docker not running | Manual | D1, CL |

### Data protection

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-8 | Direct read, add, change and delete on profiles, customers and therapists are refused with no token, and with a token of each of the five roles | Auto | SEC t5, SET |
| AC-9 | Only the `api` schema is exposed. A request through the `public` or `app` schema is refused | Auto | SEC, SET |
| AC-10 | A person asking for their own details gets only their own. With no token, an unverified account or an inactive account, the answer is a refusal | Auto | SEC |

### Sign-up and verification

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-11 | The form has name, email, optional phone, password and confirm password. It blocks, with a message by the field: empty name, email or password; bad email; name over 255; phone over 30; password under 8 characters or over 72 bytes (72 plain letters; fewer with accents or emoji); passwords that differ. Entered name, email and phone stay in the form | Auto | SEC, SCR |
| AC-12 | A valid sign-up with a team member's address shows "Check your email", creates no session, and the email arrives | Manual | SEC t1, D2 |
| AC-13 | Opening that email's link within 60 minutes shows "Confirm your email". Entering the account's email and password there verifies the account, signs the person in and opens My appointments. Opening the link alone changes nothing | Manual | SEC |
| AC-14 | A new account made as `Ana@Example.com` is saved as `ana@example.com`, role customer, with one customer record and a unique code | Auto | SEC t1 |
| AC-15 | An account created with `role: admin` (or `super_admin`) in its sign-up data becomes a customer | Auto | SEC t2 |
| AC-16 | Signing up with an email already in use shows the same "Check your email" screen as a new email. The existing name, phone, role and password do not change | Auto | SEC |
| AC-17 | "Send it again" shows "Verification link sent." for any address. Pressing it again within 60 seconds does not send a second email and does not reveal whether the account exists | Auto | SCR, SEC |
| AC-18 | Submitting a link that is expired or already used, for an account that is still unverified, shows the "no longer valid" message and a way to get a new one, and makes no session. If the account is already verified, the right password signs the person in as usual | Auto | SEC, A |

### Sign-in and sign-out

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-19 | A verified, active person with the right password reaches their role's home page | Auto | SEC, ROL |
| AC-20 | A wrong password for a real email and any password for an unknown email show the same message | Auto | SEC |
| AC-21 | An unverified person with the right password gets no session, sees "Check your email" and can resend. With a wrong password they see only the message in AC-20 | Auto | SEC t3, A |
| AC-22 | An inactive person with the right password gets no usable session and sees the inactive message. With a wrong password they see only the message in AC-20 | Auto | SEC, A |
| AC-23 | Sign-out ends the session in this browser. The Back button and a typed home address show no signed-in content | Auto | FEA, A |
| AC-24 | When Supabase's try limit is hit, the person sees "Too many requests were sent." and no technical text. Sign-up, sign-in and reset send a CAPTCHA token when a site key is set | Auto | SEC, SET |

### Forgot and reset password

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-25 | "Forgot password?" for a team member's address sends a link that opens a page asking for the new password twice | Manual | SEC, SCR |
| AC-26 | After saving, the old password fails, the new one works, and the person is signed in on their home page | Manual | SEC t15 |
| AC-27 | Saving a new password from a reset link that was already used changes nothing and shows the "no longer valid" message | Manual | SEC |
| AC-28 | Known, unknown, unverified and inactive emails all show the same "If an account exists..." message, also when asked twice within 60 seconds or when the email limit is reached | Auto | SEC t13 |
| AC-29 | An unverified person who completes a reset is then verified | Auto | SEC, FEA |
| AC-30 | An inactive person who completes a reset is still refused with the inactive message | Auto | SEC, A |
| AC-31 | With the same account signed in on two browsers, after a reset in one the other is signed out no later than the access token's life | Auto | SEC, SEC t24 |
| AC-32 | Saving from an expired link shows the "no longer valid" message and saves nothing | Auto | SEC, A |

### Sessions

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-33 | After 120 minutes without activity the person is signed out, sees the sign-in screen with the inactivity message, and must enter the password again. Tests may shorten or fake the clock | Auto | SEC, CFG |
| AC-34 | Activity before 120 minutes (click, key, touch, scroll or page change) restarts the count | Auto | A |
| AC-35 | Activity in one tab keeps every tab of that browser signed in. An idle tab does not sign out an active one | Auto | A |
| AC-36 | Sign-out, by button or inactivity, takes effect in all tabs of that browser by their next action at the latest. No tab keeps working | Auto | A |
| AC-37 | A browser closed or asleep for over 120 minutes is signed out when reopened | Auto | SEC, A |
| AC-38 | When a signed-in account is switched off, its next page change, reload or server request is refused. The person is signed out and sees the inactive message, even though the Supabase sign-in is not banned | Auto | SEC t21, ROL |

### Roles and home pages

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-39 | Each role lands on the home page in section 2 | Auto | ROL |
| AC-40 | Every home page shows navigation for that role only, the person's name, their role label and a sign-out button | Auto | REQ |
| AC-41 | Opening another role's home address shows the 403 page. Allowed: super admin and admin on Admin Today; receptionist on Reception Today; therapist on Therapist Today; customer on My appointments. All other pairs are refused | Auto | ROL |
| AC-42 | Calling the server for another role's home data directly, without the website, returns 403 and no data. With no token or a bad token it returns 401 | Auto | ROL, SEC t4, REQ |
| AC-43 | A signed-out visitor opening a home address sees the 401 page with a link to sign in | Auto | SEC, A |
| AC-44 | A signed-in person opening Sign in or Sign up goes to their home page. Exception: when someone came from an email link on a device where another person is signed in ([screen spec](../design/foundation-and-sign-in.md), 5.3) | Auto | A |
| AC-45 | Changing data kept in the browser (stored role, sign-up metadata) does not open another role's page | Auto | SEC, SET |

### Super admin step

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-46 | Run on a verified test account, the step makes it `super_admin`, removes its empty customer record and reports 1 account changed | Auto | SEC, REQ |
| AC-47 | Run on an unverified or unknown email, it changes nothing and says 0 accounts changed | Auto | SEC |
| AC-48 | A second super admin is refused by the database | Auto | SEC, ROL |
| AC-49 | The email is given only when the step is run. It is not written in any committed file and the running app does not read it | Manual | SEC, CFG |
| AC-50 | Written instructions let a person run the step. No default password exists | Manual | SEC, REQ |

### Shell and error pages

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-51 | The 401, 403, 404, 429, 500 and 503 pages show the text in section 7, a way back and a reference code, with no technical details | Auto | SEC |
| AC-52 | An unknown address shows the 404 page. A forced app or server error shows the 500 page, not a blank screen | Auto | SEC, SCR |
| AC-53 | Sign-in, sign-up, password, home and error screens use one shared shell with the business name "Casa Paraiso Body and Wellness Spa" | Manual | REQ, D2 |
| AC-54 | Those screens are usable on a 360 px wide phone and by keyboard only, and every field has a label | Manual | A |

### Security headers

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-59 | A production build served locally sends the headers in SEC, "Security headers", on pages and API answers, except `Strict-Transport-Security`, which waits for HTTPS at deployment. The content security policy allows only the app's own scripts, the Supabase project and the CAPTCHA provider, with nothing inline, and every screen still works | Auto | SEC |
| AC-60 | API answers that contain personal data are sent as "private, no-store" | Auto | SEC |

### Test accounts

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-55 | A test setup script creates made-up, pre-confirmed accounts on `casa-test`: admin, receptionist, therapist, customer, one inactive and one unverified, plus what AC-46 needs. It can run twice without duplicates or a second super admin | Auto | REQ, D1, A |
| AC-56 | Staff test accounts have no customer record. The therapist has a therapist record | Auto | SEC |
| AC-57 | Database tests run one at a time and remove the records they create | Auto | CL, D1 |
| AC-58 | The script and tests refuse to run against any project other than `casa-test` | Auto | CL, A |

## 9. Edge cases

| Case | Expected | Source |
| --- | --- | --- |
| Email typed with capitals or spaces, at sign-up, sign-in or reset | Treated as the same account | SEC, A |
| Someone calls Supabase sign-up directly, skipping the form | Still a customer. Field limits still hold on the server | SEC, A |
| Link opened on another device or browser | It still works | A |
| An email scanner opens the link first | The person can get a new link. Tech Lead to check the risk | A |
| Sign-up again with an unverified email, or with another person's email | Same screen. Security Reviewer to check that a stranger's password cannot survive the owner's verification. The handover raises this only for Google (SEC) | A |
| Network or Supabase down on a form | 503 text. Typed name and email stay | A |
| `casa-test` paused | Health check returns 503. A person resumes it | D1 |
| Many people on the spa Wi-Fi | They share one IP limit and may see the 429 message | SET |
| Account is signed in but its profile is missing | Refused. No page opens | SEC |
| Role changes while signed in | New role applies on the next action; old pages give 403 | SEC, A |
| Token already issued when sessions are ended | Works until it expires | SEC |
| Inactivity sign-out | Enforced by the app. It does not stop a token copied out of the browser; only expiry and switching off do | CFG, A |

## 10. Dependencies on the user

Secrets go in local files that Git ignores. Never paste them into chat.

| # | Needed | Why |
| --- | --- | --- |
| U1 | `casa-test` URL, publishable key and secret key in local files | App and test script (CFG, SET). The secret key is for tests and setup only here |
| U2 | `casa-test` database password, and one Supabase sign-in for the command line | Migrations and the one-time step (CFG, SET) |
| U3 | `casa-test` dashboard settings, set by the user or with their permission: expose only `api`; turn off automatic table exposure; email confirmation on; password minimum 8; link life 60 minutes; short access token; local site and redirect addresses; CAPTCHA | SEC, SET |
| U4 | A current LTS Node.js on the PC (not checked) | SET |
| U5 | One or two team member email addresses and about an hour of manual checking | D2, section 6 |

The test setup script (AC-55) is a dependency for all role testing, because staff accounts cannot yet be made in the app. (REQ)

## 11. Assumptions

All accepted by the user, again on 2026-12-23.

| # | Assumption |
| --- | --- |
| A1 | Labels "Receptionist", "Spa specialist", "Customer", and the proposed messages in section 7 |
| A2 | "Activity" means click, key, touch, scroll or page change. Background requests do not count. No warning before sign-out |
| A3 | The Sign out button signs out this browser only, not other devices |
| A4 | Admin cannot open the Reception or Therapist home pages (strict reading of ROL) |
| A5 | A signed-out visitor sees the 401 page, not an automatic jump to sign-in |
| A6 | Screens work from 360 px wide and by keyboard. English only (CFG says English only) |
| A7 | There is no page only the super admin can open yet, so admin and super admin differ only by label |

## 12. Open questions

### Blocks building

| # | Question | Suggested answer |
| --- | --- | --- |
| B1 | Will you provide U1 and U2 in local files? | Yes, before building starts |
| B2 | Who makes the dashboard settings in U3? | The user, following a short checklist |
| B3 | Build CAPTCHA now with test keys, or leave it for a later feature? | Now, with test keys. Forms are cheaper to build once |

### Does not block building

| # | Question | Needed before |
| --- | --- | --- |
| N1 | Which team email addresses will receive test emails? | QA of manual checks |
| N2 | Accept assumptions A1 to A7? **Answered 2026-12-23: yes** | QA |
| N3 | Security headers: added as AC-59 and AC-60, subject to the user's approval of the plan | Plan approval |
| N4 | D1 lists stack checks for "the first build feature". Only link and push are covered here (AC-7). Seeds, reset, overlap extension, parallel booking and backup are left to later features. Agreed? The Tech Lead may add the extension check | Booking feature |
| N5 | The health check needs a public database function that is not in SEC's role table. Tech Lead to add it there in design | Design |
| N6 | Who is the owner's account (person and email)? Keep it out of committed files (SEC) | Launch |
| N7 | Privacy text, data retention and who handles privacy requests (SEC: ask client) | Privacy page, before real customers |
| N8 | Which real email sender, and who owns `casa-prod` (D2) | Launch |
