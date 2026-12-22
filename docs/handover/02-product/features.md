# Features

Every feature of the current app, with a build tag and acceptance criteria. Rules live in [03-rules](../03-rules/booking-and-availability.md); this file says what must exist.

If a tag here differs from one in a rule file, this file decides.

Tags: **KEEP** = part of the app; build it in the phase shown in [start here](../00-START-HERE.md). **SIMPLIFY** = part of the app, built smaller as described in the row. **OPTIONAL** = leave out until asked. Roles are in [roles and access](roles-and-access.md). Screens are in [screens](screens.md).

## 1. Public website

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Homepage: hero, facts, treatments, how it works, add-ons, contact, footer | KEEP | Main way customers find the spa | Shows active services and add-ons with current prices and hours; contact buttons appear only when a link is set; works on phones | [Operating hours](../03-rules/rosters-and-operating-hours.md) |
| Catalog fallback (reference packages) | OPTIONAL | Only matters when no service is bookable | If nothing is bookable, packages show as "reference" with "Ask about availability" | - |
| About: company history | KEEP | Cheap, editable text | Section appears only when history or team exists | - |
| About: public team chart with portrait dialog | OPTIONAL | Needs staff photos and consent | Only active, non-customer accounts marked "show" appear, grouped Owner, Leadership, Team | [Accounts](../03-rules/accounts-and-security.md) |
| Privacy policy page | KEEP | Needed once personal data is collected | Public page reachable without login. ASK CLIENT to approve the text | [Accounts](../03-rules/accounts-and-security.md) |

## 2. Accounts

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Customer sign-up, log in, log out | KEEP | Required for online booking | Name, email, optional phone, password twice; sign-in is throttled by the auth service's per-IP limits and its CAPTCHA option | [Accounts](../03-rules/accounts-and-security.md) |
| Email verification | SIMPLIFY | Use the new host's built-in auth email | No session until the email is verified; the app shows "check your email"; link can be resent. A password reset link also proves the email | [Accounts](../03-rules/accounts-and-security.md) |
| Forgot and reset password | KEEP | Basic need | Same reply whether or not the email exists | [Accounts](../03-rules/accounts-and-security.md) |
| Sign in with Google | OPTIONAL | Convenience; needs provider setup. Easy to add later | Only verified Google emails; inactive accounts refused | [Accounts](../03-rules/accounts-and-security.md) |
| Set a password on a Google-only account | OPTIONAL | Exists only with Google sign-in | Requires fresh Google confirmation | [Accounts](../03-rules/accounts-and-security.md) |
| My profile (name, phone; for customers also address, contact preference, birth month and day) | KEEP | Contact data for bookings | Sign-in email is shown but not editable; birth month and day are optional, with no year; password change signs out other sessions | [Accounts](../03-rules/accounts-and-security.md) |
| Staff profile photo, public title and short bio | OPTIONAL | Used by the team chart and avatars | Photo falls back to initials | - |
| Customer deletes own account | KEEP | Data privacy | Confirm identity; record becomes "Deleted customer" first, then the sign-in is removed; history stays | [Accounts](../03-rules/accounts-and-security.md) |
| User accounts and roles (super admin) | KEEP | Controls staff access | Create, edit, activate, deactivate; owner account protected | [Accounts](../03-rules/accounts-and-security.md) |

## 3. Catalog, team and hours

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Services: create, edit, activate, deactivate | KEEP | Core catalog | Name, description, duration 15-480 min, price; inactive services cannot be booked | [Booking](../03-rules/booking-and-availability.md) |
| Service photo upload | OPTIONAL | Sample images work | The browser shrinks and converts to WebP before upload; size and dimension limits apply to the result; originals over 20 MB are refused; removing a photo restores the sample | - |
| Add-ons | KEEP | Affect price and duration | Duration 0-480 min; code fixed after creation | [Booking](../03-rules/booking-and-availability.md) |
| Therapist profiles and service assignment | KEEP | Drives who can be booked | Bookable flag; changes that would break a future booking are blocked | [Booking](../03-rules/booking-and-availability.md) |
| Dated schedule exceptions per therapist | KEEP | Leave, sickness, extra hours | Extra or blocked time on one date; blocked if it would strand a confirmed booking | [Rosters](../03-rules/rosters-and-operating-hours.md) |
| Team roster: weekly draft and publish | SIMPLIFY | The only base source of working hours | Weeks run Sunday to Saturday; draft changes nothing; publish is blocked when confirmed bookings would be affected; no published roster means nobody can be booked, so publish the first one during setup | [Rosters](../03-rules/rosters-and-operating-hours.md) |
| Therapist sees own published shifts | KEEP | Therapists need to know when they work | Own published shifts only, never drafts | [Rosters](../03-rules/rosters-and-operating-hours.md) |
| Copy last week's roster | SIMPLIFY | Saves weekly retyping | Review before it replaces the draft | [Rosters](../03-rules/rosters-and-operating-hours.md) |
| Bulk set and bulk clear of shifts | OPTIONAL | Time saver for larger teams | Up to 15 therapists and 7 dates, with review before saving | [Rosters](../03-rules/rosters-and-operating-hours.md) |
| Default operating hours | KEEP | Controls all booking | Start and end on half hours | [Hours](../03-rules/rosters-and-operating-hours.md) |
| Dated closures and special hours | KEEP | Holidays and emergencies | Reason required; blocked while bookings fall outside new hours | [Hours](../03-rules/rosters-and-operating-hours.md) |
| Partial closure | KEEP | Staff meetings, short breaks in the day | Same conflict check as other closures | [Hours](../03-rules/rosters-and-operating-hours.md) |
| Changes "until further notice" | KEEP | Open-ended closures happen | No end date; can be ended later | [Hours](../03-rules/rosters-and-operating-hours.md) |

## 4. Booking

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Customer online booking, 3 steps | KEEP | Main value | Confirms at once; therapist reserved; no double booking under simultaneous submits | [Booking](../03-rules/booking-and-availability.md) |
| Therapist preference and automatic assignment | KEEP | Expected by customers | Preferred therapist used only if eligible and free | [Booking](../03-rules/booking-and-availability.md) |
| Booking success pop-up | KEEP | Clear confirmation | Shows treatment, date, time, therapist, booking number; says so when the assigned therapist is not the one asked for; appears once | [Booking](../03-rules/booking-and-availability.md) |
| Customer calendar, next visit, history, detail, cancel | KEEP | Self-service | Cancel only an upcoming confirmed visit | [Booking](../03-rules/booking-and-availability.md) |
| Online booking limits (rate, upcoming cap, no-shows, manual block) | KEEP | Stops abuse | See rule file for numbers and messages | [Booking](../03-rules/booking-and-availability.md) |
| Front-desk and admin booking, including new guest | KEEP | Walk-ins and phone calls | Type a name, pick a match or create a guest | [Booking](../03-rules/booking-and-availability.md) |
| Edit, reschedule, reassign, cancel, no-show | KEEP | Daily work | Finished records allow note changes only; status changes are logged | [Booking](../03-rules/booking-and-availability.md) |
| Staff week calendar (bookings and availability modes) | SIMPLIFY | A day or week list per therapist is enough at first | Weeks start Sunday; hours run from the earliest opening to the latest closing in the week; shows therapist, time, duration, status text | [Booking](../03-rules/booking-and-availability.md) |
| Searchable appointment records | KEEP | Look up past visits | Search number or customer; filter status, therapist, dates | - |

## 5. Money

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Finish service with payment | KEEP | Closes the visit and records money | Only after start time; once only; appointment and payment saved together | [Payments](../03-rules/payments-and-pricing.md) |
| Record, view and edit payments | KEEP | Books of the spa. The app never charges anyone | Statuses unpaid, paid, refunded, void; methods Cash, GCash, Bank transfer, Other. Old partial rows load as unpaid with a note. ASK CLIENT whether paying in parts is needed | [Payments](../03-rules/payments-and-pricing.md) |
| Price preview with discounts and voucher | KEEP | Avoids wrong totals | Shows each adjustment and voucher errors before saving | [Payments](../03-rules/payments-and-pricing.md) |
| Therapist commissions and payout recording | KEEP | Therapist pay | Created only on fully paid completed visits; paid rows cannot change; corrections add adjustment rows | [Commissions](../03-rules/commissions.md) |
| Gift vouchers: sell, redeem, void | KEEP | The spa has printed vouchers. ASK CLIENT whether they are still sold | One-time use; void is admin only | [Vouchers](../03-rules/memberships-and-gift-vouchers.md) |
| Gift voucher settings | SIMPLIFY | Fixed values are enough | Value list and expiry months; combining with other discounts stays off | [Vouchers](../03-rules/memberships-and-gift-vouchers.md) |
| Membership cards: issue, renew, cancel, with discounts at payment | KEEP | The spa has printed cards. ASK CLIENT whether the program is live | One active card per customer; cancel is admin only | [Memberships](../03-rules/memberships-and-gift-vouchers.md) |
| Editable membership tiers | SIMPLIFY | Two tiers with editable numbers are enough | New tiers can wait | [Memberships](../03-rules/memberships-and-gift-vouchers.md) |
| Birthday treat | OPTIONAL | Needs birth month and day. ASK CLIENT | Once a year, in the birth month | [Memberships](../03-rules/memberships-and-gift-vouchers.md) |
| Referral credit | OPTIONAL | Extra money rule | Credit to referrer and new member when the tier sets one | [Memberships](../03-rules/memberships-and-gift-vouchers.md) |
| Card recommendations list | OPTIONAL | Sales aid | Lists customers who may want a card; issues nothing by itself | [Memberships](../03-rules/memberships-and-gift-vouchers.md) |
| Five customer groups with fixed limits and automatic rewards | KEEP | The spa's thank-you to customers | Fixed limits on last visit, number of visits and total spent; a paid completed visit can issue one free add-on voucher | [Rewards](../03-rules/customer-groups-and-rewards.md) |
| Edit the five groups: limits, reward, on/off | SIMPLIFY | The owner must be able to tune them | Changes affect new rewards only | [Rewards](../03-rules/customer-groups-and-rewards.md) |
| Add or reorder groups (templates) | OPTIONAL | Power feature | Groups with issued rewards cannot be deleted | [Rewards](../03-rules/customer-groups-and-rewards.md) |
| Ranking customers by scores | OPTIONAL | How the current app sorts customers; hard to explain with few customers | Not built unless asked | [Rewards](../03-rules/customer-groups-and-rewards.md) |
| Lapsed customers list with "Give reward" (new) | SIMPLIFY | Win-back rewards almost never happen on their own. ASK CLIENT | Admin and receptionist see lapsed customers and can give the group's reward; the one-open-reward limit still applies | [Rewards](../03-rules/customer-groups-and-rewards.md) |
| CSV import of past services | OPTIONAL | One-time migration tool | Preview first; errors block the whole import; re-import skips existing rows | [Import](../03-rules/history-import.md) |

## 6. Operations and insight

| Feature | Tag | Reason | Acceptance criteria | Rules |
| --- | --- | --- | --- | --- |
| Customer records | KEEP | Front desk needs them | Search; history of visits, payments, feedback | [Accounts](../03-rules/accounts-and-security.md) |
| Feedback submit and lists | KEEP | Quality signal | 1-5 stars, optional comment, optional anonymous; once per completed visit | [Feedback](../03-rules/feedback-and-sentiment.md) |
| Feedback prompt pop-up | OPTIONAL | Nudge only | "Later" hides it for the session | [Feedback](../03-rules/feedback-and-sentiment.md) |
| Sentiment labels and experience topics, manual review | OPTIONAL | Needs a classifier; stars already rank reviews | Manual override is kept | [Feedback](../03-rules/feedback-and-sentiment.md) |
| Attendance by rotating QR | SIMPLIFY | A front-desk time in/out button may be enough. ASK CLIENT | One time in and one time out per day; every change logged | [Attendance](../03-rules/attendance.md) |
| Attendance correction | KEEP | Missed scans happen | Reason required | [Attendance](../03-rules/attendance.md) |
| In-app booking notifications and unread badge | KEEP | Staff must learn of online bookings | Opening an alert marks it read | [Notifications](../03-rules/notifications-and-live-updates.md) |
| Live refresh without reload | SIMPLIFY | Short polling is enough | Lists and badge refresh every 30 seconds while the page is visible (the current app uses 15) | [Notifications](../03-rules/notifications-and-live-updates.md) |
| Role dashboards | KEEP | Daily starting point | Today's numbers per role | - |
| Reports: totals, charts, record tabs | SIMPLIFY | Totals and one chart first | Date ranges in Manila time | [Reports](../03-rules/reports-and-exports.md) |
| CSV export | KEEP | Spreadsheet handoff | Same filters as the screen; contains every matching row (read page by page past 1,000); safe against formula injection | [Reports](../03-rules/reports-and-exports.md) |
| Excel, PDF and print export | OPTIONAL | CSV covers the need | PDF and print stop at 1,000 rows | [Reports](../03-rules/reports-and-exports.md) |
| Business settings | KEEP | Public details editable | Name, contacts, address, landmarks, links, history, default payment method | - |
| System issues (error log) | OPTIONAL | Use hosting or an error service instead | Super admin only; 30-day retention | [Accounts](../03-rules/accounts-and-security.md) |
| Health check address | KEEP | Uptime monitoring | Returns success when the app is up | - |

## Coverage of current routes

| Route group | Feature |
| --- | --- |
| `/` (homepage) | Public website |
| `privacy-policy` | Privacy policy page |
| `dashboard` | Redirect to the role's home |
| `profile.edit`, `profile.update` | My profile |
| `profile.team-card.update` | Staff photo, title, bio |
| `profile.destroy`, `profile.deletion.google(.callback)` | Delete own account |
| `profile.password.google(.callback)` | Set password on Google account |
| `admin.dashboard` | Role dashboards |
| `admin.attendance.index`, `.correct` | Attendance records and correction |
| `admin.attendance.station` | QR station |
| `admin.appointments.*` (index, calendar, records, create, store, show, edit, update, availability, available-therapists, complete, outcome, calendar.store) | Booking and finish service |
| `admin.staff-roster.*` | Roster draft, publish, copy, bulk |
| `admin.customers.lookup`, `.index`, `.show`, `.update` | Customer records |
| `admin.customers.online-booking.block`, `.unblock` | Online booking limits |
| `admin.staff.weekly-schedules.*` | Dropped: the roster replaces it |
| `admin.staff.schedule-exceptions.*` | Dated schedule exceptions |
| `admin.staff.*` | Therapist profiles |
| `admin.services.*` | Services |
| `admin.addons.*` | Add-ons |
| `admin.transactions.index`, `create`, `store`, `show`, `edit`, `update`, `quote` | Payments and price preview |
| `admin.transactions.export` | Exports |
| `admin.transactions.import.*` | CSV history import |
| `admin.commissions.*` | Commissions |
| `admin.gift-vouchers.*` | Gift vouchers |
| `admin.membership-tiers.*`, `admin.memberships.*` | Memberships |
| `admin.promotions.*` (including `settings` and `segments`) | Customer groups and rewards |
| `admin.feedback.*` | Feedback and manual review |
| `admin.reports.index`, `.export` | Reports and exports |
| `admin.reports.insights` | Dropped: a data feed for the same report numbers; the new app needs no separate address |
| `admin.team.*` | Public team chart |
| `/admin/closed-dates` | Dropped: old address that redirects to Operating hours |
| `admin.operating-hours.*` | Default hours, closures, special hours |
| `admin.settings.*` | Business settings |
| `admin.users.*` | User accounts and roles |
| `admin.system-errors.*` | System issues |
| `staff.dashboard` | Role dashboards |
| `staff.attendance.show`, `.scan` | QR attendance |
| `staff.appointments.*` | Own calendar and appointment detail |
| `staff.customers.*` | Customer records (view) |
| `staff.transactions.*` | Payments (view) |
| `staff.commissions.*` | Own commissions |
| `staff.feedback.*` | Own feedback |
| `reception.dashboard` | Role dashboards |
| `reception.attendance.station` | QR station |
| `reception.appointments.*` | Booking and finish service |
| `reception.customers.*` | Customer records |
| `reception.transactions.*` | Payments and price preview |
| `reception.memberships.*` | Memberships |
| `reception.gift-vouchers.*` | Gift vouchers |
| `attendance-station.qr` | QR refresh for the station |
| `notifications.*` | Notifications |
| `live.state` | Live refresh |
| `customer.appointments.*` | Customer booking, calendar, history, cancel |
| `customer.feedback.*` | Feedback and prompt |
| `customer.profile.edit` | Dropped: redirect to My profile |
| `register`, `login`, `logout` | Sign-up and login |
| `auth.google.redirect`, `.callback` | Sign in with Google |
| `password.request`, `.email`, `.reset`, `.store` | Forgot and reset password |
| `password.confirm`, `password.update` | Re-enter password; change password |
| `verification.notice`, `.verify`, `.send` | Email verification |

Where to look: `08-reference-source/routes/web.php`, `08-reference-source/routes/auth.php`.
