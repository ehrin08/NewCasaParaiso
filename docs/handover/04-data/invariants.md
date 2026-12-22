# Data invariants

Rules the stored data must always satisfy, and the best place to enforce each one. Names are those of the new schema in the [data model](data-model.md).

**These rules and SQL examples were checked by reading the code, not by running a database.** Run each example on an empty test project before relying on it.

The SQL here goes on top of the script in the [data model](data-model.md#postgres-definition). Rules marked "already in the script" need nothing more. When you load old data, load it first, run the checks in section 14, and only then add these constraints.

Where to look: `08-reference-source/app/Services/AppointmentWorkflow.php`, `08-reference-source/app/Console/Commands/AuditCrudIntegrity.php`.

## How to choose where a rule lives

| Kind of rule | Put it in | Example |
| --- | --- | --- |
| True of one row | `check` constraint | Rating is 1 to 5 |
| Two rows must not clash | Unique index or exclusion constraint | One therapist, two bookings at once |
| Depends on several tables or on today's date | A database function, in one transaction | Therapist can do the service and is on shift |
| Text the user sees | The function raises it, the screen shows it | "Choose another time." |

The current app enforces most clashes only with row locks in code. The new app must have both: the function checks first and gives a friendly message, and the constraint catches what the function misses. When a constraint fails, show the same friendly message. Below, "Code" means a database function.

**A check that works out to "unknown" passes.** In Postgres, comparing with an empty (null) value gives neither true nor false, and a check only fails on false. So `applied_amount + forfeited_amount = value` passes when either amount is empty. If a value must be there, say `is not null` in the check. Every check below was read with this in mind:

| Check | Empty value | Meant? |
| --- | --- | --- |
| Lower limit up to upper limit (R5), end after start on a `closed` rule (H6), end of birthday month | Passes | Yes. Empty means "no limit" or "not used", or another check requires the pair |
| Voucher amounts when redeemed (G2) | Would pass | **No.** The check names both columns as required |
| Method and dates on a payment (P3) | Would pass if written as a comparison | **No.** Written with `is null` and `is not null` only |

## 1. Visits

| # | Rule | Enforce with |
| --- | --- | --- |
| V1 | A therapist never has two confirmed visits that overlap. A visit ending at 3:00 PM and one starting at 3:00 PM do not overlap | Exclusion constraint |
| V2 | A customer never has two confirmed visits that overlap, whichever therapist | Exclusion constraint |
| V3 | A confirmed, completed or no-show visit has a therapist, a start and an end | Check, and `not null` in the script |
| V4 | End is after start. End = start + service minutes + add-on minutes, at the time of booking | Already in the script for the order, code for the sum |
| V5 | New visits start on a 30-minute mark in Manila time. Imported history may not | Code on booking |
| V6 | Status is `confirmed`, `completed`, `cancelled` or `no_show`. Only `confirmed` may change, and the other three are final | Check for the list, code for the change |
| V7 | `confirmed` has `confirmed_at`, `completed` has `completed_at`, `cancelled` has `cancelled_at` | Check |
| V8 | A new visit is on shift, inside operating hours, and with an active, bookable therapist who does that service | Code, in a transaction |
| V9 | A roster, exception, closure, therapist or service change may not strand a future confirmed visit | Code, in a transaction |
| V10 | An add-on appears at most once on a visit | Already in the script |
| V11 | `booked_online` is true only when the customer booked it on the website, and never changes later | Code |
| V12 | An online booking needs a `booking_attempts` row from the last 2 minutes, and at most 3 in the last 10. The attempt is saved by its own function first, so it stays when the booking is refused | Code |

Booking details are in [booking and availability](../03-rules/booking-and-availability.md). Schedule details are in [rosters and operating hours](../03-rules/rosters-and-operating-hours.md).

```sql
-- The script already adds the btree_gist extension, which V1 and V2 need.

-- V1
alter table app.appointments add constraint appointments_therapist_no_overlap
  exclude using gist (therapist_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
  where (status = 'confirmed');

-- V2
alter table app.appointments add constraint appointments_customer_no_overlap
  exclude using gist (customer_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
  where (status = 'confirmed');

-- V3 and V7
alter table app.appointments add constraint appointments_status_fields check (
  (status = 'cancelled' or therapist_id is not null)
  and (status <> 'confirmed' or (confirmed_at is not null and completed_at is null and cancelled_at is null))
  and (status <> 'completed' or completed_at is not null)
  and (status <> 'cancelled' or cancelled_at is not null)
);
```

`'[)'` means the start counts and the end does not. That is what lets visits run back to back.

Imported history is stored as `completed`, so overlaps there do not break V1 or V2.

These two overlap constraints are defined only here. Other files link to this section.

### One lock order everywhere

Two requests that lock the same rows in a different order can block each other. Always lock in this order, and skip the kinds you do not need:

1. Customer
2. Appointment
3. Reward
4. Therapists
5. Payment
6. Gift voucher
7. Referral credit
8. Membership

When you need several rows of one kind, lock them in id order.

| Action | Locks |
| --- | --- |
| Book a visit | Customer, reward if used, candidate therapists |
| Move or edit a visit | Customer, appointment, reward if any, old and new therapist |
| Cancel or mark no-show | Customer, appointment, reward if any |
| Finish and take payment | Customer, appointment, payment if it exists, gift voucher, referral credit, membership |
| Issue a card with a referrer | Both customers, then the membership |
| Give a reward by hand | Customer |
| Change a roster or opening hours | All therapists, and nothing else |
| Change one therapist's exceptions, services or booking switch | That therapist |

Rules:

- **Starting from an appointment:** read its customer id first without a lock. Then lock the customer, lock the appointment, and check that the customer id and status are still what you read.
- After the locks, read rosters, exceptions, hours and existing visits again. Never decide on data read before the locks.
- Save the visit, its add-ons and the first status log together.

## 2. Hours and rosters

| # | Rule | Enforce with |
| --- | --- | --- |
| H1 | `closed` has no times. `special_hours` and `partial_closure` have both | Check |
| H2 | `ends_on` is empty or not before `starts_on` | Check |
| H3 | Two special-hours rules never cover the same date | Exclusion constraint |
| H4 | `week_start_date` is a Sunday, one row per week | Check. Unique is already in the script |
| H5 | A shift's date is inside its week. Shifts of one therapist, date and version do not overlap | Code |
| H6 | Shift times and hour-rule times are on the hour or half hour. Exception times may be any whole minute. End is after start, or `00:00` for midnight | Check |
| H7 | An `available` exception has both times. An `unavailable` one has both or none | Check |
| H8 | Saving a roster needs the revision number the editor loaded. If it changed, refuse and ask to reload | Code |
| H9 | With no published roster for a week or before it, nobody can be booked | Code |

```sql
-- H1, H2, H3. H6 passes on a "closed" rule because its times are empty, and H1 requires them elsewhere.
alter table app.operating_hour_rules
  add constraint hour_rules_times check (
    (type = 'closed') = (start_time is null) and (start_time is null) = (end_time is null)),
  add constraint hour_rules_dates check (ends_on is null or ends_on >= starts_on),
  add constraint hour_rules_end_after_start check (end_time > start_time or end_time = time '00:00'),
  add constraint hour_rules_half_hours check (
    extract(minute from start_time) in (0, 30) and extract(minute from end_time) in (0, 30)),
  add constraint special_hours_no_overlap
    exclude using gist (daterange(starts_on, ends_on, '[]') with &&) where (type = 'special_hours');

-- H4 (0 = Sunday)
alter table app.roster_weeks add constraint roster_weeks_sunday
  check (extract(dow from week_start_date) = 0);

-- H6
alter table app.roster_shifts
  add constraint roster_shifts_end_after_start check (end_time > start_time or end_time = time '00:00'),
  add constraint roster_shifts_half_hours check (
    extract(minute from start_time) in (0, 30) and extract(minute from end_time) in (0, 30));

-- H6 and H7
alter table app.schedule_exceptions
  add constraint exceptions_both_times check (
    (start_time is null) = (end_time is null)
    and (exception_type = 'unavailable' or start_time is not null)),
  add constraint exceptions_end_after_start check (end_time > start_time or end_time = time '00:00');
```

An empty `ends_on` gives a range with no upper end, which is what "until further notice" means.

## 3. Payments

| # | Rule | Enforce with |
| --- | --- | --- |
| P1 | `net_amount` = `gross_amount` - `discount_amount`, never below 0 | Check |
| P2 | `amount_due` = `net_amount` - `gift_voucher_applied`, never below 0 | Check |
| P3 | `paid` and `refunded` have a method and a paid date. `unpaid` and `void` have neither. There is no "partly paid" status | Check |
| P4 | `paid_at` is a date and time, Manila, now by default, and never in the future | Code |
| P5 | A payment for a visit has the same customer and service as the visit | Code (copy them from the visit) |
| P6 | Discount lines always add up to `discount_amount`, and never to more than the gross | Code, same transaction. See below |
| P7 | Benefits, voucher and reward are considered only while `first_paid_at` is empty. It is set once, when the payment first becomes paid, and never cleared. A payment set back and paid again is **not** priced again | Check for "paid needs it", code for "never cleared" |
| P8 | A visit has at most one payment that is not `void`. **New rule:** the current app checks this only when finishing a visit | Partial unique index |
| P9 | `recorded_by` stays the first recorder | Code |
| P10 | An import reference loads once, ignoring upper and lower case | Already in the script |

**P6, when the lines are more than the gross:** take the excess off the last line first, then the line before it, until the lines equal the gross. Do the same if someone later lowers the gross below the discount. Example: gross ₱250.00 with lines ₱100.00, ₱120.00 and ₱80.00 (₱300.00). The last line becomes ₱30.00. The total is ₱250.00 and the net is ₱0.00. Remove a line that reaches ₱0.00.

```sql
-- P1, P2, P3, P7
alter table app.payments
  add constraint payments_net check (net_amount = greatest(gross_amount - discount_amount, 0)),
  add constraint payments_discount_cap check (discount_amount <= gross_amount),
  add constraint payments_due check (amount_due = greatest(net_amount - gift_voucher_applied, 0)),
  add constraint payments_method_and_date check (
    (payment_status in ('paid','refunded') and payment_method is not null and paid_at is not null)
    or (payment_status in ('unpaid','void') and payment_method is null and paid_at is null)),
  add constraint payments_first_paid check (payment_status <> 'paid' or first_paid_at is not null);

-- P8
create unique index payments_one_live_per_visit on app.payments (appointment_id)
  where appointment_id is not null and payment_status <> 'void';
```

Old data may break P8. Look for visits with two payments before adding the index. **ASK CLIENT:** can one visit be paid in parts, or by two methods? If yes, that needs its own design; do not just drop P8. See [payments and pricing](../03-rules/payments-and-pricing.md).

## 4. Commissions

| # | Rule | Enforce with |
| --- | --- | --- |
| C1 | A payment produces at most one `earning` | Partial unique index |
| C2 | An `earning` corrects nothing. An `adjustment` points at the commission it corrects | Check |
| C3 | A `paid` commission has a payout date and never changes again | Check, code or trigger |
| C4 | At most one pending adjustment per paid commission. Update it, do not stack more | Partial unique index |
| C5 | The rate is copied onto the row | Code |

```sql
create unique index commissions_one_earning on app.commissions (payment_id)
  where commission_type = 'earning';
create unique index commissions_one_open_adjustment on app.commissions (adjusts_commission_id)
  where commission_type = 'adjustment' and status = 'pending';
alter table app.commissions
  add constraint commissions_adjustment_link check ((commission_type = 'adjustment') = (adjusts_commission_id is not null)),
  add constraint commissions_paid_date check ((status = 'paid') = (paid_at is not null));
```

Amounts and timing: [commissions](../03-rules/commissions.md).

## 5. Rewards and customer groups

| # | Rule | Enforce with |
| --- | --- | --- |
| R1 | One payment creates at most one reward. A reward given by hand has no payment, and stores who gave it | Already in the script. Code for the second part |
| R2 | A customer has at most one reward that is available or reserved | Exclusion constraint for available, code for reserved, with the customer row locked |
| R3 | One reward is attached to at most one confirmed or completed visit | Partial unique index |
| R4 | `available` has no applied or dismissed date. `applied` has only the applied date. `dismissed` has only the dismissed date | Check |
| R5 | A group's lower limit is never above its upper limit. Score limits, if used, are 1 to 5 | Check |
| R6 | A group that has issued rewards cannot be deleted, only switched off | Foreign key `restrict` |
| R7 | The shared walk-in record never gets a score or a reward | Code |
| R8 | Group names are unique, ignoring upper and lower case | Already in the script |

```sql
-- R2: an expired reward stops blocking because its range has ended
alter table app.rewards add constraint rewards_one_available
  exclude using gist (customer_id with =, tstzrange(created_at, expires_at, '[)') with &&)
  where (status = 'available');

-- The range above is refused when its end is before its start, so say it clearly here.
alter table app.rewards add constraint rewards_expire_after_creation
  check (expires_at is null or expires_at > created_at);

-- R3
create unique index appointments_one_reward on app.appointments (reward_id)
  where reward_id is not null and status in ('confirmed','completed');

-- R4
alter table app.rewards add constraint rewards_dates_fit_status check (
  (status = 'available' and applied_at is null and dismissed_at is null)
  or (status = 'applied' and applied_at is not null and dismissed_at is null)
  or (status = 'dismissed' and dismissed_at is not null and applied_at is null)
);

-- R5
-- An empty limit passes, which is right: it means "no limit".
alter table app.customer_groups
  add constraint groups_days_order check (min_days_since_visit <= max_days_since_visit),
  add constraint groups_visits_order check (min_visits <= max_visits),
  add constraint groups_spent_order check (min_total_spent <= max_total_spent);

-- R5 for ranking (OPTIONAL), repeat for f and m
alter table app.customer_groups add constraint groups_r_scores check (
  coalesce(r_score_min, 1) between 1 and 5
  and coalesce(r_score_max, 5) between coalesce(r_score_min, 1) and 5
);
```

**When loading old rewards, keep the old `created_at`.** If the load gives them today's date, an expired reward has an end before its start, and Postgres refuses the row ("range lower bound must be less than or equal to range upper bound"). A valid one would seem to start today and hide a real overlap.

What the status means: `available` is Available, or Expired once `expires_at` has passed. `applied` is Reserved while its visit is confirmed, and Used once the visit is completed. `dismissed` is Dismissed.

Cancelling a visit or marking it no-show gives the reward back: status `available`, applied date cleared, **same expiry date**. See [customer groups and rewards](../03-rules/customer-groups-and-rewards.md).

## 6. Memberships and gift vouchers

| # | Rule | Enforce with |
| --- | --- | --- |
| M1 | A customer has at most one active card on any date | Exclusion constraint |
| M2 | Card numbers and tier names are unique, ignoring upper and lower case | Already in the script |
| M3 | Nobody refers themselves | Already in the script |
| M4 | One birthday treat per card per Manila calendar year | Already in the script |
| M5 | A referral credit is used once, one payment uses at most one credit, and a used one has both a payment and a date | Check. Unique is already in the script |
| M6 | A cancelled card has a date and a reason, and is never renewed or reactivated | Check for the date, code for the rest |
| M7 | Every renewal adds a `membership_renewals` row with the old and new end dates | Code, same transaction |
| M8 | A birthday is a real month and day, or empty. 29 February is allowed | Already in the script |
| G1 | A gift voucher is redeemed once, by one payment | Already in the script (`payments.gift_voucher_id` is unique) |
| G2 | A redeemed voucher has a date and **both** amounts, and applied + forfeited = value | Check |
| G3 | Only an active voucher can be voided. A void one has a date | Check and code |
| G4 | Codes are stored trimmed and in upper case | Already in the script |
| G5 | "Expired" is never stored. It is worked out from the date | Code |

```sql
-- M1
alter table app.memberships add constraint memberships_one_active
  exclude using gist (customer_id with =, daterange(issued_at, valid_until, '[]') with &&)
  where (status = 'active');

-- M5
alter table app.referral_credits add constraint credits_payment_and_date check ((used_payment_id is null) = (used_at is null));

-- G2, G3
alter table app.gift_vouchers add constraint vouchers_fields_fit_status check (
  (status = 'redeemed') = (redeemed_at is not null)
  and (status <> 'redeemed' or (
    applied_amount is not null
    and forfeited_amount is not null
    and applied_amount + forfeited_amount = value))
  and (status = 'void') = (voided_at is not null)
);

-- M6. Old cancelled cards have no reason, so the reason is required by the function only.
alter table app.memberships add constraint memberships_cancel_date
  check ((status = 'cancelled') = (cancelled_at is not null));
```

Benefit amounts: [memberships and gift vouchers](../03-rules/memberships-and-gift-vouchers.md).

## 7. Feedback and attendance

| # | Rule | Enforce with |
| --- | --- | --- |
| F1 | One feedback per visit | Already in the script |
| F2 | Rating is 1 to 5 | Already in the script |
| F3 | Feedback only for the customer's own completed visit | Code |
| F4 | An anonymous name is hidden from every staff role, including admin. The function must not return the customer or the visit | Code |
| A1 | One attendance record per therapist per date | Already in the script |
| A2 | Time out needs a time in, and is not earlier. Both fall on the record's date in Manila | Check and code |
| A3 | One therapist uses a code minute once | Already in the script |
| A4 | Every scan and correction writes one history row in the same transaction | Code |

```sql
-- A2
alter table app.attendance_days add constraint attendance_out_after_in check (
  time_out_at is null or (time_in_at is not null and time_out_at >= time_in_at)
);
```

## 8. Accounts

| # | Rule | Enforce with |
| --- | --- | --- |
| U1 | Email is unique, ignoring upper and lower case | Already in the script |
| U2 | Every sign-in has a profile with the same id. New ones are always customers | Trigger in the script |
| U3 | A customer record has a profile **or** a guest name, never both. Only a deleted record may have neither | Check |
| U4 | A person with role `therapist` has a live therapist record. A person with role `customer` has a live customer record. Other roles have neither | Code, in the same transaction as the role change |
| U5 | There is at most one super admin | Already in the script |
| U6 | A role change away from customer deletes an unused customer record and soft-deletes a used one. Used means it has a visit, payment, card, reward, voucher or feedback | Code |

```sql
-- U3
alter table app.customers add constraint customers_profile_or_guest check (
  (user_id is null or guest_name is null)
  and (user_id is not null or guest_name is not null or deleted_at is not null)
);
```

See [accounts and security](../03-rules/accounts-and-security.md).

## 9. Snapshots

These values are copied when the event happens. Later edits to the menu or settings must not change them.

| Copied value | Stored on | Copied when |
| --- | --- | --- |
| Add-on name, price, minutes | `appointment_addons` | Booking is made or edited |
| Visit end time | `appointments` | Same |
| Service name and price | `appointments` (**new**) | Same. The current app reads today's menu price at payment time |
| Discount labels and amounts | `payment_discounts` | Payment first becomes paid (`first_paid_at`) |
| Commission rate and basis | `commissions` | Payment is paid |
| Group name, totals and offer text | `rewards` | Reward is created |
| Card expiry | `memberships` | Card is issued or renewed. Changing a tier's months later does not move it |
| Voucher expiry | `gift_vouchers` | Voucher is sold |

## 10. Deleting and keeping

| Thing | What "delete" means |
| --- | --- |
| Customer | Soft delete with personal fields cleared. Visits, payments and rewards stay |
| Therapist | Soft delete when the role changes. Old visits still show the name |
| Profile | Never deleted. Switched off. When a customer deletes the account, the personal fields are cleared and the Supabase sign-in is really deleted |
| Guest customer | Same clearing, done by an admin |
| Service, add-on, tier, group | Switched off |
| Visit | Never deleted. Cancelled |
| Payment | Never deleted. Marked void or refunded |
| Commission | Only a pending adjustment that is no longer needed may be removed |
| Schedule exception, hours rule, draft shift, old booking attempt | Really deleted. The first two after the conflict check |
| Published shift | Replaced as a whole week when a new roster is published |

Rules for reading soft-deleted rows:

- Lists and pickers leave them out. History, receipts and reports include them.
- A soft-deleted therapist never holds a future confirmed visit (V9).
- Unique values such as `customer_code` stay taken after a soft delete.

## 11. History rows

- `appointment_status_logs`, `attendance_events`, `membership_renewals` and paid commissions are append-only. No screen edits them.
- Write a status log only when the status changes. The first log has an empty "from".
- Write history in the same transaction as the change.
- A date-and-person pair (such as `cancelled_at`, `cancelled_by`) is set together. The person may later become empty; the date may not.

## 12. Time

- Store moments as `timestamptz`. Store business dates as `date` in Manila time.
- "Today", birthday years, card expiry and report ranges use the Manila date, not the server's date.
- Weeks start on Sunday.
- `valid_until` and `expires_at` on vouchers are the last good day. `expires_at` on a reward is an exact moment.

```sql
select (now() at time zone 'Asia/Manila')::date as business_today;
```

## 13. Numbers people see

Take `APT-`, `TRX-` and card numbers from a database sequence. Show at least 4 digits.

**Do not use `lpad(n::text, 4, '0')` alone.** It also cuts: 12345 becomes 1234, which is already taken. Never let the width be smaller than the number:

```sql
select 'APT-' || lpad(n::text, greatest(4, length(n::text)), '0');
-- 7 gives APT-0007, 12345 gives APT-12345
```

The script has this as `app.pad4`. Sequences may leave gaps. That is fine.

## 14. Checks to run after moving old data

Each query should return 0 rows. The current app has a similar audit.

| Check | Rule |
| --- | --- |
| Confirmed visits whose therapist is soft-deleted | V9 |
| Confirmed visits that overlap for one therapist or one customer | V1, V2 |
| Visits, other than imported ones, that do not start at minute 0 or 30 | V5 |
| Paid payments missing a method, a date or `first_paid_at` | P3, P7 |
| Unpaid or void payments that still have a method or date | P3 |
| Visits with more than one payment that is not void | P8 |
| Payments whose discount lines do not add up to the discount, or are more than the gross | P6 |
| Redeemed vouchers missing an amount | G2 |
| Rewards whose dates do not fit their status, or that expire before they were created | R4, R2 |
| Customers with more than one available reward | R2 |
| Emails, codes, card numbers, group or tier names equal except for letter case | U1, M2, R8 |

Load the data first, fix what these find, then add the constraints.

## Test cases

| Given | When | Then |
| --- | --- | --- |
| Therapist A confirmed 1:00 PM to 2:00 PM | Another customer is booked with A at 2:00 PM | Accepted |
| Therapist A confirmed 1:00 PM to 2:00 PM | Another customer is booked with A at 1:30 PM | Rejected by V1 |
| Two requests book Therapist A at 3:00 PM at the same moment | Both reach the database | Exactly one is saved. The other sees a friendly message |
| Ana confirmed 1:00 PM to 2:30 PM with Therapist A | Ana books Therapist B at 2:00 PM | Rejected by V2 |
| Ana's 1:00 PM visit is cancelled | Someone books the same therapist at 1:00 PM | Accepted |
| Gross ₱699.00, discount ₱49.90 | Saved with net ₱649.10 | Accepted. Net ₱650.00 is rejected by P1 |
| Payment `paid` | Saved with no method | Rejected by P3 |
| Payment paid on 3 May, then set back to unpaid | Paid again on 5 May with a new Gold card | `first_paid_at` stays 3 May. No new discount (P7) |
| Lines ₱100.00, ₱120.00, ₱80.00, gross ₱250.00 | First paid | Last line becomes ₱30.00, net ₱0.00 (P6) |
| Ana's visit has a paid payment | A second payment for the same visit is saved | Rejected by P8 |
| Payment 10 already has an earning | A second earning is inserted | Rejected by C1 |
| Ana has an available reward expiring 31 December at midnight | A new reward is issued on 15 December | Rejected by R2 |
| The same reward | A new one is issued on 2 January | Accepted |
| Old reward created 1 March, expired 30 May | Loaded in December with its old date | Accepted. With `created_at` set to the load date it is refused |
| Ana's card is valid to 30 June | A second card is issued on 30 June | Rejected by M1. On 1 July it is accepted |
| Voucher worth ₱500.00 used on a net of ₱499.00 | Redeemed | Applied ₱499.00 + forfeited ₱1.00. A split that does not add up to ₱500.00 is rejected by G2 |
| The same voucher | Marked redeemed with an empty forfeited amount | Rejected by G2 |
| Therapist A has time in 12:55 PM and no time out | Time out 12:30 PM is saved | Rejected by A2 |
| Special hours 24 to 26 December | Special hours for 26 December are added | Rejected by H3 |
| Special hours 6:00 PM to 3:00 PM | Saved | Rejected by H6. 6:00 PM to 12:00 AM is accepted |
| `Ana@example.com` exists | `ana@example.com` signs up | Rejected by U1 |
| A super admin exists | A second profile gets that role | Rejected by U5 |
| 9,999 visits exist | Two more are booked | `APT-10000` and `APT-10001` |
| Birthday 31 April | Saved | Rejected by M8 |
