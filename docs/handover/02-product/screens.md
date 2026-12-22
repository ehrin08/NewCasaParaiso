# Screens

Every screen by role: what it shows, what you can filter, what you can do, and what it says when empty or wrong. Looks are in [page layouts](../05-design/page-layouts.md); sample pictures are in [screenshots](../05-design/screenshots/README.md).

## Common behaviour

- Lists show **15 records per page**, with "Showing first-last of total". No page-size selector. Filters and sorting survive page changes.
- "Clear filters" appears only when a filter is active. Below 1024 px wide, filters hide behind a Filters button with an active count.
- All dates and times are Manila time. Weeks start on Sunday on every screen. Calendar hours run from the earliest opening to the latest closing in the week shown.
- Money is shown with ₱ everywhere, including labels such as "VIP Room for ₱100.00".
- Open screens and the unread badge refresh every 30 seconds while the page is visible.
- Success messages are toasts for 6 seconds; errors 8 seconds. Booking success has its own pop-up.
- Destructive actions ask for confirmation. The keep button names what is kept, for example "Keep booking".
- A failed save keeps the entered values and reopens the same form with field errors.

Common success messages: "Appointment created.", "Appointment updated.", "Appointment cancelled.", "Service finished and transaction recorded.", "Transaction created.", "Transaction updated.", "Service created.", "Therapist record created.", "Feedback submitted.", "Settings updated.", "Profile updated.", "Password updated.", "Gift voucher recorded.", "Membership card issued."

## Public and sign-in

| Screen | Content and actions | Messages |
| --- | --- | --- |
| Homepage | See [page layouts](../05-design/page-layouts.md). Buttons: Log in, Book an appointment, Explore treatments. Signed-in visitors see "Open workspace" | No prices: "Contact us for prices" |
| Log in | Email, password, Google button (optional feature), forgot link | Inactive: "This account is inactive. Please contact an administrator." |
| Sign up | Name, email, optional phone, password, confirm | Field errors |
| Check your email | Shown after sign-up; no session until verified. Resend | "Verification link sent." |
| Forgot password | Email | "If an account exists for that email, a password reset link has been sent." |
| Reset password | New password twice | Field errors |
| Privacy policy | Static text | - |
| Error pages | Not found, forbidden, expired, server error | Offer a way home |

## Customer

| Screen | Content | Filters and actions | Empty and error states |
| --- | --- | --- | --- |
| My appointments | Heading "A little time for yourself."; counts Upcoming, Cancelled, Completed; month calendar (Sunday first); Your next visit card; feedback card; active membership and unused referral credit | Month arrows, status filter; Book appointment; View history | "No completed appointments are waiting for feedback." |
| Book appointment (3 steps) | 1 Treatment (cards with photo, duration, price, description), add-ons, therapist preference, reward choice. 2 Month calendar of open days and start time. 3 Summary and notes. Running total | Next, Back, Cancel, Confirm booking | "Selected calendar slot is no longer available. Choose another date or time." "You already have an appointment that overlaps this time. Choose another time." "Customer bookings must be made at least 30 minutes before the appointment." "This add-on voucher is no longer available. Choose another voucher or continue without one." |
| Booking success | Treatment, date, time, therapist, booking number. When the preferred therapist was not free, a notice above the summary, for example "Therapist A was no longer free at 5:00 PM, so we booked you with Therapist B." with View appointment and Cancel booking under it. The same line shows on appointment detail | Done, View booking | - |
| Booking paused | Shown instead of booking when a limit applies | - | "You already have 2 upcoming online bookings. You can book again once one is completed or cancelled." "Online booking is paused for your account. Please call or visit the spa to book." "Too many booking attempts. Please wait N minutes and try again." |
| History | Cards: status, number, service, date, therapist. Upcoming first, then past newest first | Status, from and to date | "No appointments found" / "Try adjusting the filters or book a new visit when you are ready." |
| Appointment detail | Service, time, therapist, add-ons, reward, notes, status | Cancel booking (upcoming confirmed only) | "Only an upcoming confirmed appointment can be cancelled online." "This appointment can no longer be cancelled online because its start time has passed." |
| My feedback | Waiting visits beside past reviews | Search, sentiment, sort; Leave feedback | "No feedback found" |
| Leave feedback | Stars (none preselected), comment, "anonymous" checkbox | Submit, Later | "Feedback is available only for completed appointments." "Feedback was already submitted for this appointment." |
| My profile | Name, phone, address, contact preference, birth month and day (optional, no year), password, Delete account | Save; confirm to delete | See [accounts](../03-rules/accounts-and-security.md) |

## Receptionist

| Screen | Content | Filters and actions | Empty and error states |
| --- | --- | --- | --- |
| Today | Today's bookings, Upcoming, Customers, Payments today; booking queue (8) | Open calendar | "No visits today" |
| Appointments | Week calendar, Bookings and Availability modes | Week arrows, therapist; Add appointment; open a booking | "No appointments scheduled this week. Choose another week or add an appointment." "The schedule could not be loaded. Try refreshing this week." |
| Booking form | Customer name with suggestions (name, phone, code, guest or enrolled), optional phone, service, add-ons, date, start time, therapist, internal notes, review | Save | "No matching profiles. Continue to book this name as a new guest." Unavailable times are listed as "Unavailable" |
| Appointment detail | Customer, treatment, notes, activity log, status, payment | Edit, Finish service, No-show, Cancel | "This service can be finished once its scheduled start time is reached." |
| Finish service | Amount preview, payment status (unpaid or paid), method, date and time paid (default now, never future), gift voucher code, notes | Confirm, then a read-only "Appointment completed" summary | "Select the method used to receive this payment." "Enter the date this payment was received." |
| Customers | Sorted by customer code | Search | "No customers found" |
| Customer detail | Contacts, birth month and day, last 12 appointments and payments, "Online booking paused" badge | Edit phone, address, preference, notes, birth month and day (with the customer's agreement) | "No appointments." "No payments." |
| Lapsed customers (new, SIMPLIFY, ASK CLIENT) | Name, phone, last visit date, days since, visits, total spent, group, gift, reward status. Highest total spent first. Excludes customers with an upcoming confirmed appointment | Filter by group; "Give reward" (with confirmation). Where there is no button: "Has a reward until March 22, 2027" (real date), "No reward set for this group", "No account" | "No lapsed customers." |
| Payments | List of payments | Search, status; Record payment | "No payments yet" |
| Payment form and detail | Customer, linked appointment or service, amount, status, method, date | Save, edit | See [payments](../03-rules/payments-and-pricing.md) |
| Memberships | Cards, search, tier, status | Issue, renew | "No membership cards issued yet." |
| Gift vouchers | Vouchers with status | Search, status; Sell | "No gift vouchers recorded yet." |
| Staff attendance | Large QR, countdown, "Refreshes every minute" | None | "The live QR could not refresh." |
| Notifications | See below | | |

## Therapist

| Screen | Content | Filters and actions | Empty states |
| --- | --- | --- | --- |
| Today | Assigned today, Upcoming, Completed today; commission pending, paid, net; today's 6 visits | Customer lookup, My appointments | "No appointments assigned today" |
| My appointments | Own week calendar | Week arrows; open detail (read only) | As calendar above |
| My shifts | Own published shifts by week; never drafts | Week arrows | Empty: no shifts that week |
| My attendance | Today's status, scanner | Scan QR; camera permission prompt | "This browser cannot access a camera. Ask an administrator to record a correction." |
| Customers and detail | All customers; last 10 appointments, 8 named feedback | Search, sort | "No customers found" |
| Payments and detail | Own-related payments, read only | - | "No transactions yet" |
| My commissions and detail | Service, payment number, basis, rate, commission, earned, status, payout date; totals | - | "No commissions yet" / "Fully paid completed services will appear here." |
| Feedback and detail | Reviews of own visits | Search (never matches anonymous names), sentiment | "No related feedback yet" |

Attendance scan messages: "Attendance time in recorded automatically.", "Attendance time out recorded automatically.", "This attendance QR code is invalid.", "This attendance QR code has expired.", "This attendance QR code was already scanned. Wait for the next live code before scanning again.", "Your attendance is already complete for today.", "Only active therapists can use attendance scanning."

## Admin (and super admin)

| Screen | Content | Filters and actions | Empty and error states |
| --- | --- | --- | --- |
| Today | Confirmed visits, Paid revenue, New feedback, Upcoming visits; "Needs attention" (overdue visits, new reviews); next 5 visits; latest feedback; quick actions; weekly visits bar | Add appointment | "No upcoming confirmed visits"; "No overdue visits" |
| Appointments | Today counts (confirmed, completed, cancelled); "Next visits to serve" (today plus unfinished older, 15 per page) with View, Finish, No-show; week calendar | Therapist, service, status; Add appointment; View all | "The service queue is clear"; Finish and No-show show "Available once the visit starts." |
| All appointments | Full history | Number or customer, status, therapist, from, to | "No matching appointments" |
| Customers | List; detail dialog with last 8 of each related record, birth month and day | Search, active or inactive, sort; edit note, birth month and day; Block or Unblock online booking (reason required to block) | "No customers found" |
| Lapsed customers (new, SIMPLIFY, ASK CLIENT) | Same list as reception | Give reward | Empty: "No lapsed customers." |
| Memberships and tiers | Counts (active, expiring in 30 days, expired, unused referral credit), 10 recommended customers, cards; tier list and form | Search, tier, status; issue, renew, cancel; create and edit tiers | "No membership tiers yet." "No customers to recommend right now." |
| Therapists | List with side panel tabs Profile, Services, Schedule, Availability (dated exceptions) | Search, account status, bookable; Edit; Add (super admin only) | "No therapists found"; "Change blocked because it would conflict with a confirmed appointment. Reschedule or cancel the affected visit first." (exceptions); "Change blocked because it would make a therapist ineligible for a future confirmed appointment. Reschedule or cancel the affected visit first." |
| Therapist schedules (roster) | Week grid Sunday to Saturday; live shifts, scheduled therapists, conflicts. The only base source of working hours: no published roster means nobody can be booked | Week picker, search; Start editing, Copy last week, add, edit, remove shift, bulk edit (optional), Publish | "Team schedule published. These hours now drive booking availability." "Publishing would leave confirmed appointments outside therapist hours." Past weeks: "Past weeks are view-only. Choose the current week or a future week." |
| Services and add-ons | Name, description, duration, price, status | Search, status; add, edit, deactivate, activate | "No services yet" / "No services found"; same pattern for add-ons |
| Payments | Paid total, Unpaid total (follow filters), table | Search, status, visit month, sort; Record, Import CSV, Export | "No transactions yet" / "No transactions found" |
| Import CSV | Template download, upload, preview (new and skipped rows, errors), "commissions already paid" option | Import | "Upload the CSV file again." "Imported N services; X already existed." |
| Commissions | Pending, Paid, Net total; table and payout panel | Therapist, status, earned from and to; Mark as paid (date required, not future; note); Export | "No commissions found"; "Paid commissions cannot be changed."; "A zero commission does not require payout recording." |
| Gift vouchers | Outstanding, redeemed, forfeited, expired totals; list; settings (denominations, expiry months, combinable) | Search, status; Sell, Void (reason required) | "Only an unredeemed voucher can be voided." "No vouchers match these filters." |
| Attendance | Records table and selected record with correction form and history | Date (default today), all dates, therapist, open or closed | "No attendance records" |
| Reports | Date range and category; total revenue, therapist commission, net after commission, completed appointments, unique customers, each compared with the previous period; charts; top services; customers by group; record tabs | Range (This month default, Last month, Last 30 days, All history, Custom), search, status; Export (every matching row) | "No paid transactions in this period." "No report rows"; "No prior activity" |
| Feedback and detail | Positive, Neutral, Negative counts; by service; topics; reviews | Search, service, sentiment, topic, dates; Manual review (label, language, up to 6 topics, notes) | "No feedback yet" / "No feedback found" |
| Customer rewards and detail | Available, Reserved, Used, Expired, Dismissed; history; settings summary | Search, status, issued dates; Dismiss an available reward | "No customer rewards yet"; "Only an available customer reward can be dismissed." |
| Customer groups and rewards settings | The five groups in order, each with fixed limits (last visit, visits, total spent), reward, on/off and match count; reward validity | Edit limits, reward, on/off. Adding, moving and deleting groups is optional | "This rule has issued rewards, so it is kept for history. Deactivate it instead." |
| Operating hours | Default hours, month calendar (open, special, partial, closed), list of changes | Save defaults; add change; End (started) or Remove (future) | "No changes"; "Choose a time on the hour or half hour."; "This change leaves 2 confirmed appointments outside opening hours. Move or cancel them first." (with the real count) and the list |
| Settings | Business identity, public links, company history, default payment method | Save | Links must be facebook.com, m.me and google.com/maps addresses |
| Website team page | Staff accounts with photo, title, bio, show flag, chart level, order | Search, level, visibility; edit | "No staff accounts found"; "Choose a chart level before showing this person on the website." |
| User accounts (super admin) | Table and add/edit form | Search, role, status | "No user accounts found"; "Change blocked because this therapist has a future confirmed appointment. Reschedule or cancel the affected visit first." |
| System issues (super admin) | Open and resolved errors, occurrences | State, family, status, category, dates, search; Resolve, Reopen | "No error reports" |

## Notifications (all operational roles)

- List with All and Unread tabs, search by customer, service or booking number, and a detail panel.
- Actions: open (marks read and goes to the booking), mark all read, View booking, View in calendar.
- Empty: "No matching notifications", "No unread notifications" / "You are caught up on your booking alerts.", "No notifications yet" / "New customer bookings will appear here."
