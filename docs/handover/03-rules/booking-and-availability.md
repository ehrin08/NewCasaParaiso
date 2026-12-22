# Booking and availability

How a visit gets a time, a therapist and a status, and what the app must never allow. Opening times and therapist shifts are in [rosters and operating hours](rosters-and-operating-hours.md); this file uses their result. Column names are those of the [data model](../04-data/data-model.md).

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| Online self-booking, confirmed at once | KEEP | Main purpose of the app |
| Staff booking, editing, cancelling, no-show | KEEP | Phone, Messenger and walk-in visits |
| Automatic therapist assignment | KEEP | Customers need not know who is working |
| Preferred therapist | KEEP | Regulars ask for someone |
| Guest customer made while booking | KEEP | Walk-ins have no account |
| Month availability with capacity per slot | KEEP | Drives both calendars |
| Online booking limits and block | KEEP | Stops fake or repeat bookings without a deposit |
| Status history | KEEP | Shows who changed what |
| Reschedule by staff | KEEP | Frequent need |
| One set of status rules for admin and receptionist | SIMPLIFY | The current app has two paths with different checks (quirk 1) |
| Choose the customer's reward in a staff booking | OPTIONAL | Not in the current app. Needed if guests should be able to use rewards (quirk 5) |
| Online reschedule by the customer | OPTIONAL | Not in the current app. **ASK CLIENT** |

## Times

All dates and times are Manila time.

| Rule | Value |
| --- | --- |
| Start times | On the hour or half hour, zero seconds |
| Earliest start, customer | At least 30 minutes from now. Exactly 30:00 is accepted, 29:59 is refused |
| Earliest start, staff | Any slot later than now |
| Visit length | Service minutes + paid add-on minutes + reward add-on minutes |
| Must fit | The whole visit is inside that date's operating hours and touches no partial closure |
| Finish | May end exactly at closing time |
| Date used | The start date |
| Latest start date | No limit in the current app. **ASK CLIENT** whether to add one, for example 60 days ahead |

Default hours are 1:00 PM to 11:00 PM. In the current menu only the 30-Minute Back Massage add-on adds time (30 minutes). A reward for that add-on adds the same 30 minutes, even though it is free.

Latest starts with the default hours:

| Visit | Minutes | Last start |
| --- | --- | --- |
| 30-Minute Back Massage | 30 | 10:30 PM |
| GAIA TOUCH or TETHYS FLOW | 60 | 10:00 PM |
| HESTIA WARMTH | 90 | 9:30 PM |
| HESTIA WARMTH + back massage add-on | 120 | 9:00 PM |
| AURORA BREEZE | 120 | 9:00 PM |

## Add-ons on a booking

- The customer or staff picks zero or more active add-ons, each at most once.
- The booking stores a copy of the service name and price, and of each add-on's code, name, price and minutes. Later menu changes do not alter it.
- A reward add-on cannot also be picked as a paid add-on on the same visit.

## Who can give the treatment

**Eligible** means all of these: the therapist record exists, "can be booked" is on, the account is active, and the therapist offers the service.

**Available** means eligible, plus:

1. One working window covers the whole visit from start to end. A visit cannot span the gap of a split shift.
2. No other `confirmed` appointment of that therapist overlaps.

Two visits overlap when `existing start < new end` and `existing end > new start`. Back-to-back visits do not overlap. There is no cleaning gap. **ASK CLIENT** if one is wanted.

Only `confirmed` appointments hold time. Cancelled, completed and no-show appointments do not.

## Customer self-booking, step by step

First the app records the attempt (see "Attempt limit" below). If that is allowed, the booking runs as one all-or-nothing save:

1. Refuse if the customer has no recorded attempt in the last 2 minutes, or is over the attempt limit.
2. Check the form: active service, slot rules, active add-ons, and the preferred therapist (if any) offers the service.
3. Check the online limits (next section).
4. Reserve the chosen reward, if any. It must belong to the customer, be available and not expired, and its add-on must be active.
5. Check the slot again with the reward's minutes included.
6. Refuse if the customer already has a confirmed appointment that overlaps.
7. Find the available therapists.
8. If the preferred therapist is available, assign them.
9. Otherwise assign the available therapist with the **fewest confirmed appointments starting from now on**. On a tie, the lowest record id wins.
10. If nobody is available, refuse.
11. Save the appointment as `confirmed`, with `therapist_id`, `preferred_therapist_id` (kept separately), `booked_online` = true, the copies of service and add-ons, and a status history row "Automatically confirmed from customer booking".
12. Notify the therapist and operational users. See [notifications](notifications-and-live-updates.md).

### What the success page needs

The booking returns:

| Value | Use |
| --- | --- |
| Booking number, service, add-ons, reward add-on | Summary |
| Start and end | "Monday, October 5, 5:00 PM to 6:00 PM" |
| Assigned therapist's name | "Your therapist: Therapist B" |
| Preferred therapist's name, or empty | Needed for the notice below |
| Preference met: yes, no, or no preference given | Decides whether the notice shows |

The calendar offers only the preferred therapist's free slots, so a different therapist is assigned only when someone took the slot in the meantime. The booking still succeeds. When "preference met" is **no**, show a notice above the summary, not only small print. Suggested wording:

> Therapist A was no longer free at 5:00 PM, so we booked you with Therapist B.

Under it, offer "View appointment" and "Cancel booking". Never say why the therapist was not free. Show the same line on the appointment detail page. The current app changes the therapist without saying so.

## Online booking limits

These apply only when a customer books online. Staff can always book for the customer.

| Order | Limit | Message |
| --- | --- | --- |
| 1 | An admin blocked online booking | "Online booking is paused for your account. Please call or visit the spa to book." |
| 2 | 2 or more no-shows whose start was in the last 90 days | Same message |
| 3 | 2 or more upcoming confirmed appointments with `booked_online` = true | "You already have 2 upcoming online bookings. You can book again once one is completed or cancelled." |

- Staff bookings are saved with `booked_online` = false and never count towards limit 3. When loading old data, set it to true where the booking was created by the customer's own user.
- A no-show pause ends by itself when the no-shows are older than 90 days, or when fewer than 2 remain.
- Only an admin or super admin can block or unblock. A reason is required (up to 500 characters). Store who and when. Never send the reason to the customer. Receptionists see that a customer is blocked but have no button for it.
- Unblocking removes the admin block only. It does not clear no-shows.
- All numbers here and below (2, 2, 90 days, 3 in 10 minutes, 30 minutes) are fixed settings with no screen to change them.

### Attempt limit

At most **3 attempts in 10 minutes** per customer. A refused booking saves nothing, so the count must be kept outside the booking itself:

1. When the customer presses Confirm, the app first calls a separate function. It locks the customer row and counts their `booking_attempts` rows from the last 10 minutes.
2. With 3 or more, it answers "wait N minutes" and saves nothing. With fewer, it adds a row, commits at once and answers "allowed".
3. Only after "allowed" does the app call the booking function, which checks that the customer has a row from the last 2 minutes and no more than 3 in the last 10 (step 1 above). Calling the booking function directly therefore does not avoid the limit.

- Every allowed attempt counts, whether the booking then succeeds or is refused. An attempt that is told to wait is **not** recorded, so trying again never makes the wait longer.
- N = minutes until the oldest of the 3 recorded attempts is 10 minutes old, rounded up.
- Message: "Too many booking attempts. Please wait N minutes and try again."
- A row exactly 10 minutes old no longer counts. Rows older than one day can be deleted.

## Staff booking

- Staff choose the service, therapist, start, add-ons and notes, and either an existing customer or a new name.
- Staff must choose the therapist. The app lists the available therapists for the chosen start, sorted by name.
- Same checks as online: slot, hours, therapist availability, and one treatment at a time per customer. No 30-minute notice and no online limits.
- **Guest customer:** if no existing customer is chosen, the app creates one from the name (required, up to 255 characters) and phone (optional, up to 50), with a code `CP-` plus 8 random characters. Customer and appointment are saved together. A refused booking leaves no stray customer record.
- Choosing an existing customer never overwrites their contact details.
- Customer search returns at most 15 matches.
- Notes: customer notes and internal notes, up to 5,000 characters each. Customers never see internal notes.

## One treatment at a time

A customer cannot hold two confirmed appointments that overlap, even with different therapists. This applies to online and staff bookings. An appointment being rescheduled ignores itself. Two people who come together therefore need two customer records.

## Statuses

| From | Allowed to |
| --- | --- |
| New | `confirmed` only |
| `confirmed` | `confirmed` (edit), `completed`, `cancelled`, `no_show` |
| `completed`, `cancelled`, `no_show` | Nothing. Final |

| Action | Who | When | What else happens |
| --- | --- | --- | --- |
| Cancel online | The customer, own appointment | Until the start time. No minimum notice | Reason "Cancelled by customer" |
| Cancel | Admin, super admin, receptionist | Any time while `confirmed` | Optional reason, up to 500 characters |
| Mark no-show | Admin, super admin, receptionist | Once the start time is reached, on every screen | Counts towards the online pause |
| Finish (`completed`) | Admin, super admin, receptionist | After the start time, only through the payment form | Creates the payment. See [payments](payments-and-pricing.md) |
| View | Therapist, own appointments | Always | Therapists cannot change appointments |

- Cancel and no-show free the time slot and give back a reserved reward with its old expiry date.
- `completed` and `no_show` need a therapist and a scheduled time.
- Every change writes a history row: from, to, who, reason, time.

## Editing and rescheduling

| Situation | What staff may change |
| --- | --- |
| Confirmed, start in the future | Everything |
| Confirmed, start already passed | Notes and status only |
| Completed, cancelled or no-show | Notes only |

- Changing the service, therapist, start or add-ons is a reschedule. It runs every check again and excludes the appointment's own reservation.
- If none of those changed, no availability check runs and the end time stays as stored. Notes can be saved even if the service or an add-on was retired or the therapist has left.
- If only the therapist or start changes, the stored length and prices stay. If the service changes, take its price and minutes from today's menu. Add-ons that stay keep their stored price and minutes.
- The customer cannot be changed while a reward is attached, because the reward belongs to the first customer.
- A retired service or departed therapist stays on the appointment if unchanged. Neither can be newly chosen.
- A schedule change and an outcome cannot be saved in one step.
- A preferred therapist is checked only when the preference changes.
- If the edit form sends no add-on list, the existing add-ons stay. An explicit empty list removes them.

## Month availability output

One request returns a month for a service, optional preferred therapist, add-ons and reward. Staff requests may name an appointment being edited.

| Field | Content |
| --- | --- |
| `month`, `service_id`, `preferred_therapist_id` | The request, echoed back |
| `dates` | For each date, only slots with at least one available therapist |
| `store_dates` | For each open date: opening, closing, and every half-hour slot, including those with zero therapists |
| `closed_dates` | Date and reason, from today onward |

Each slot has: start, end, 24-hour time ("13:00"), label ("1:00 PM") and the number of available therapists.

- Past days are left out. Closed days appear only in `closed_dates`.
- Slots inside the 30-minute notice show zero for customers. Staff see them as open.
- If the customer chose a preferred therapist, only that therapist's free slots are offered.
- When editing, the appointment's own time counts as free and its reward minutes are included.
- An open day with no one on shift is still shown as open, with zero capacity.
- The customer response carries counts, not who is free.
- Read the month's shifts, exceptions, rules and appointments once, then compute slots in memory. Do not query per slot.

## Booking numbers

`APT-0001`, `APT-0002` and so on, at least 4 digits, unique. The current app picks the lowest unused number and retries up to 5 times on a clash, then says "The appointment number could not be allocated. Please submit the appointment again." In the new app use a database sequence. Gaps are fine.

## Messages

| When | Message |
| --- | --- |
| Start not in the future | "Choose a future appointment time." |
| Customer notice too short | "Customer bookings must be made at least 30 minutes before the appointment." |
| Not on a half hour | "Appointment times must start on a 30-minute interval." |
| Too long for the day | "The full service must fit inside business hours (1:00 PM to 11:00 PM)." |
| Slot just taken | "Selected calendar slot is no longer available. Choose another date or time." |
| Customer overlap, online | "You already have an appointment that overlaps this time. Choose another time." |
| Customer overlap, staff | "This customer already has an appointment that overlaps this time." |
| Therapist not free, staff | "Selected therapist is not available for this schedule." |
| Bad add-on list | "Select valid add-ons without duplicates." |
| Reward also paid | "A voucher add-on cannot also be selected as a paid add-on." |
| Reward gone | "This add-on voucher is no longer available. Choose another voucher or continue without one." |
| Bad preference, staff | "The preferred therapist must be active, bookable, and eligible for this service." |
| Bad preference, online | "Preferred staff must be eligible for the selected service." |
| Edit of a final record | "Completed, cancelled, and no-show appointment details are historical. Only notes may be edited." |
| Edit after the start | "Historical booking details are read-only. Only notes and permitted status changes may be saved." |
| Schedule and outcome together | "Save schedule or therapist changes before recording the appointment outcome." |
| Finish without the payment form | "Finish the service from its completion form so the transaction is recorded with the outcome." |
| Cancel after the start | "This appointment can no longer be cancelled online because its start time has passed." |
| Early no-show | "A no-show can be recorded once the scheduled start time is reached." |

## Guarantees when two people act at once

| Must always be true | Example |
| --- | --- |
| A therapist never has two overlapping confirmed appointments | Two customers tap the last 7:00 PM slot. One wins, one gets the "no longer available" message |
| A customer never has two overlapping confirmed appointments | Two tabs, or a customer and a receptionist |
| The limit of 2 upcoming cannot be passed by double-submitting | Two quick taps |
| A reward is used at most once | Two tabs with the same reward |
| A shift, exception or opening-hours change and a booking cannot both succeed if they conflict | Admin closes Friday while someone books Friday |

The current app locks rows inside one transaction and retries up to 3 times, but online and staff bookings lock in a different order. The new app uses one order everywhere.

### One lock order

Always lock in this order, and skip what you do not need:

**customer → appointment → reward → therapists (lowest id first) → payment → gift voucher → referral credit → membership**

| Action | Locks |
| --- | --- |
| Online booking | Customer, reward, every therapist who can do the service |
| Staff booking | Customer (if not a new guest), chosen therapist |
| Edit or reschedule | Customer, appointment, reward if any, old and new therapist. If the customer changes, both customers, lowest id first |
| Cancel, no-show | Customer, appointment, reward |
| Finish or change a payment | See [payments and pricing](payments-and-pricing.md) |
| Schedule exception, therapist's services or booking switch | That therapist only |
| Roster publish, opening-hours change | All therapists only |

When an action starts from an appointment, first read its customer id **without** a lock. Then lock the customer, lock the appointment, and check that the customer and status are still what you read. If not, start again.

After the locks, read shifts, exceptions, opening hours and appointments again. Never decide on data read before the locks.

### With Postgres

Run each booking as one database function. The database also refuses overlaps by itself, through two exclusion constraints defined in [invariants](../04-data/invariants.md) (rules V1 and V2). Back-to-back visits are allowed, and appointments that are not `confirmed` are ignored.

| Database error | Meaning | Do this |
| --- | --- | --- |
| `23P01` | Overlap refused | Roll back, run the whole booking once more so another therapist can be tried, then show the "no longer available" message |
| `23505` | Duplicate number or key | Roll back and retry |
| `40P01`, `40001` | Deadlock or serialization failure | Roll back and retry, up to 3 times |

A retry does not add a new attempt row.

The constraints do **not** know about shifts, exceptions or opening hours. That is why changes to those lock the therapists, then check confirmed appointments, then save.

## Quirks in the current app: do not copy

1. The no-show time check exists only on the admin outcome button. The receptionist button and the general edit form can record a no-show early. Use one rule for all.
2. The end time is recalculated from today's menu on every save, even for a note. If a service's minutes change later, an old appointment's end can move.
3. Saving an appointment that has a since-retired add-on is refused, even for a note.
4. The preferred therapist is replaced silently.
5. Rewards can only be used in online booking. Staff forms have no reward field, so guest customers receive rewards they cannot use.
6. Two people cannot share one customer record at the same time. Keep the rule, but tell staff to add the second person as a guest.
7. The upcoming limit looks at who created the booking. `booked_online` says it directly.

Where to look: `08-reference-source/app/Services/AppointmentWorkflow.php`, `08-reference-source/app/Services/AppointmentAvailability.php`, `08-reference-source/app/Services/AppointmentManagement.php`, `08-reference-source/app/Services/CustomerBookingGuard.php`, `08-reference-source/tests/Feature/OperationalBookingAvailabilityTest.php`.

## Test cases

Default hours, 1:00 PM to 11:00 PM. Therapists A (id 1) and B (id 2) both offer GAIA TOUCH (60 minutes) and work the whole day unless stated.

| # | Given | When | Then |
| --- | --- | --- | --- |
| 1 | Now is 7:00 PM, October 4 | Customer books 7:30 PM | Accepted |
| 2 | Now is 7:00:01 PM | Customer books 7:30 PM | Refused, 30-minute notice |
| 3 | Now is 7:00 PM | Staff books 7:30 PM | Accepted |
| 4 | Now is 7:30 PM | Staff books 7:30 PM | Refused, must be in the future |
| 5 | Any day | Someone books 2:15 PM | Refused, 30-minute interval |
| 6 | Any future day | GAIA TOUCH at 10:00 PM | Accepted, ends 11:00 PM |
| 7 | Any future day | GAIA TOUCH at 10:30 PM | Refused, does not fit |
| 8 | Any future day | HESTIA WARMTH + 30-minute add-on at 9:30 PM | Refused. 9:00 PM is the last start |
| 9 | Customer has a back massage reward | Books GAIA TOUCH with it at 10:00 PM | Refused. At 9:30 PM accepted, ends 11:00 PM |
| 10 | A has a visit 2:00–3:00 PM | Staff books A at 3:00 PM | Accepted, back to back |
| 11 | A has a visit 2:00–3:00 PM | Staff books A at 2:30 PM | Refused, therapist not available |
| 12 | A has 3 future confirmed visits, B has 1, both free at 5:00 PM | Customer books 5:00 PM, no preference | B is assigned |
| 13 | A and B have 2 each | Customer books | A is assigned (lowest id) |
| 14 | Customer prefers A; A was just booked for 5:00 PM, B is free | Customer submits 5:00 PM | Confirmed with B. `preferred_therapist_id` stays A. Preference met = no, and the success page names both |
| 15 | A works 1:00–5:00 PM and 6:00–11:00 PM | Staff books A, 60 minutes, at 4:30 PM | Refused |
| 16 | Customer has a visit 2:00–3:00 PM with A | Staff books same customer with B at 2:30 PM | Refused, customer overlap |
| 17 | Customer has 2 upcoming online bookings | Books a third online | Refused, limit message |
| 18 | Customer has 1 online and 1 staff-made upcoming booking | Books online | Accepted |
| 19 | No-shows 20 and 89 days ago | Books online | Refused, paused |
| 20 | No-shows 20 and 91 days ago | Books online | Accepted |
| 21 | Customer in case 19 | Receptionist books for them | Accepted |
| 22 | Attempts at 5:00, 5:01 and 5:02 PM, all refused because the slots were taken | Fourth attempt at 5:03 PM | Refused, "wait 7 minutes" (the 5:00 attempt is 10 minutes old at 5:10). Nothing is recorded |
| 23 | Visit starts 5:00 PM, now 4:59 PM | Customer cancels | Cancelled, slot free, reward returned |
| 24 | Visit starts 5:00 PM, now 5:00 PM | Customer cancels | Refused, start time passed |
| 25 | Completed visit | Staff changes the start | Refused. Changing the internal note is accepted |
| 26 | New guest name, therapist already booked at that time | Staff saves | Refused, and no guest record exists afterwards |
| 27 | One free therapist at 7:00 PM | Two customers submit at the same moment | Exactly one confirmed appointment |
| 28 | Customer already has 1 upcoming online booking | Submits two different times at the same moment | Exactly one is accepted |
| 29 | A works 1:00 PM–12:00 midnight, spa closes 11:00 PM | Month availability is read | Last slot for 60 minutes is 10:00 PM |
| 30 | Visit booked with a 60-minute service; menu later changed to 90 | Staff edits only the note | End time stays the same (new app rule) |
| 31 | Case 22 | Next attempt at 5:11 PM | Allowed |
| 32 | No attempt recorded | The booking function is called directly | Refused, nothing saved |
| 33 | Customer has 1 online booking and another one that staff made for them | Limit 3 is checked | Counts 1 |
| 34 | Customer gave no preference | Booking saved | Preference met = no preference given. No notice |
| 35 | Visit starts 5:00 PM, now 4:50 PM | Receptionist marks no-show, from any screen | Refused |
| 36 | GAIA TOUCH booked at ₱499; menu price later ₱549 | Staff moves the start by one hour | Stored price stays ₱499 |
