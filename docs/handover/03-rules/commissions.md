# Commissions

The therapist's share of each paid visit: how it is worked out, when it is earned, and what happens when a payment changes later. The app records commissions and payouts. It never sends money. Column names are those of the [data model](../04-data/data-model.md).

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| One commission per paid visit, made automatically | KEEP | Replaces hand calculation |
| Payout recorded per commission | KEEP | Shows what is still owed |
| Adjustments after payout | KEEP | Corrects mistakes without changing history |
| Therapist sees own commissions | KEEP | Avoids disputes |
| Filters, totals and export | KEEP | Used on pay day. See [reports and exports](reports-and-exports.md) |
| Commission rate as an admin setting | KEEP | The current app has it fixed in configuration |
| Pay many commissions in one action | OPTIONAL | Not in the current app: payouts are marked one at a time. Worth adding |
| A different rate per therapist or service | OPTIONAL | Only imported history can carry its own rate. **ASK CLIENT** |

## The rule

**Commission = net amount × commission rate, rounded to 2 decimals (half up).** The rate is a setting and starts at **22%**.

- The [net amount](payments-and-pricing.md) is after member benefits and referral credit, and **before** the gift voucher is applied. A visit paid with a voucher pays the therapist as if it were cash.
- Reward add-ons are free, so they add nothing.
- The rate applies to services and add-ons alike.
- **ASK CLIENT** to confirm 22% and that it applies to add-ons.

### The rate setting

| Point | Rule |
| --- | --- |
| Where | Settings, `commission_rate`. Shown as a percentage: 22.00% is stored as 0.2200 |
| Who | Admin and super admin only |
| Allowed | 0% to 100%, up to 2 decimals |
| Effect | New commissions only. Each record keeps the rate it was created with, also when it is recalculated |
| Hidden from | Receptionists, therapists and customers. A therapist sees the rate only on their own commission records |

Show a confirmation before saving: "New commissions will use 25.00%. Existing ones keep their rate."

## When it is earned

All three must be true:

1. The appointment is `completed`.
2. It has a therapist assigned.
3. The payment is `paid`.

`unpaid`, `refunded` and `void` earn nothing. A payment with no appointment earns nothing.

- Earned date = the later of the completion time and `paid_at`. Both are a date and time in Manila time.
- Commission follows the payment status every time it changes. It does not depend on `first_paid_at`.
- Each payment has at most one original commission. Saving the payment again never makes a second one. The database enforces it (rule C1 in [invariants](../04-data/invariants.md)).
- If a payment was never eligible, no record exists.

## Record types and statuses

| | Meaning |
| --- | --- |
| Type `earning` | The original commission of a payment |
| Type `adjustment` | A later correction, positive or negative, linked to the original |
| Status `pending` | Not yet paid to the therapist |
| Status `paid` | Payout recorded. Locked forever |

## When the payment changes

### Original still pending

The same record is recalculated on every save of the payment, with its own stored rate.

| Change | Result |
| --- | --- |
| Net amount changes | Basis and commission are updated |
| Payment stops being `paid` | Commission becomes ₱0.00 and stays `pending` |
| Payment is `paid` again | Commission is worked out again on the net amount. The payment itself is not priced again |

### Original already paid out

The original never changes. The app compares what the commission should be now with everything already paid out for that payment (original plus paid adjustments):

`difference = correct commission now − total already paid out`

| Difference | Result |
| --- | --- |
| Not zero | One pending `adjustment` for the difference. If a pending one already exists, it is updated |
| Zero | Any pending adjustment is deleted |

An adjustment keeps the original's therapist and rate. Its earned date is the time of the correction. A paid adjustment is locked too, and later changes make a new one.

Lock the payment first, then its commission records.

## Payouts

- Admin and super admin only. One record at a time.
- Payout date is required and cannot be in the future. Notes are optional, up to 5,000 characters.
- The app stores who recorded it.
- Negative adjustments are marked paid the same way. That records that the amount was taken back.

| Problem | Message |
| --- | --- |
| Already paid | "Paid commissions cannot be changed." |
| Amount is ₱0.00 | "A zero commission does not require payout recording." |

There is no "undo payout". A wrong payout record can only be explained in notes. **ASK CLIENT** if an undo by the super admin is wanted.

## Screens

| Who | Sees |
| --- | --- |
| Admin, super admin | All commissions, filtered by therapist, status and earned dates, with totals and export |
| Therapist | Own commissions and totals only. Another therapist's record is refused |
| Receptionist, customer | Nothing |

Totals: pending, paid, and net (pending + paid, negative adjustments included). Order: newest earned first, 15 per page. Records of therapists who left stay visible to admins.

## Imported history

Imported visits bring their own commission amount and rate, and can be marked already paid out. The app does not recalculate them on import. See [history import](history-import.md).

Where to look: `08-reference-source/app/Services/TherapistCommissionSynchronizer.php`, `08-reference-source/app/Http/Controllers/Admin/CommissionController.php`, `08-reference-source/tests/Feature/TherapistCommissionTest.php`.

## Test cases

Rate 22% unless stated.

| # | Given | When | Then |
| --- | --- | --- | --- |
| 1 | GAIA TOUCH, net ₱499.00 | Finished as `paid` | `earning`, pending, ₱109.78 |
| 2 | HESTIA WARMTH + back massage, Gold, net ₱973.10 | Finished as `paid` | ₱214.08 |
| 3 | TETHYS FLOW ₱649, ₱500 gift voucher, ₱149 cash | Finished as `paid` | ₱142.78 (on ₱649, not ₱149) |
| 4 | Net ₱1,000 | Finished as `unpaid` | No record |
| 5 | Case 4 | Payment changed to `paid` | ₱220.00 pending, at the rate set on that day |
| 6 | Finished December 1, 6:00 PM as `unpaid`; `paid_at` December 3, 2:15 PM | Payment saved as `paid` | Earned December 3, 2:15 PM |
| 7 | Pending ₱220.00 | Net changed to ₱1,200 | Same record, ₱264.00 |
| 8 | Pending ₱220.00 | Payment refunded, or set to `unpaid` | Same record, ₱0.00, pending. Payout refused |
| 9 | Paid out ₱220.00 | Net changed to ₱800 | Original stays ₱220.00. New pending adjustment −₱44.00 |
| 10 | Case 9 | Net changed to ₱1,200 | The same adjustment becomes +₱44.00 |
| 11 | Case 10 | Net changed back to ₱1,000 | Adjustment deleted |
| 12 | Paid out ₱220.00 | Payment refunded | Adjustment −₱220.00 pending |
| 13 | Case 12, adjustment marked paid | Payment set to `paid` again | New adjustment +₱220.00 |
| 14 | Pending ₱220.00 at 22% | Rate setting changed to 25%, then net changed to ₱1,200 | ₱264.00, still at 22% |
| 15 | Paid out | Admin records payout again | Refused |
| 16 | Payout date tomorrow | Save | Refused |
| 17 | Payment saved three times without changes | Any | One record |
| 18 | Payment with no appointment, ₱1,000 | Saved as `paid` | No record |
| 19 | Therapist A opens a record of Therapist B | Any | Refused |
| 20 | Pending 109.78, paid 220.00, pending adjustment −44.00 | Totals are read | Pending 65.78, paid 220.00, net 285.78 |
| 21 | Rate setting is 25% | New visit, net ₱499.00, finished as `paid` | ₱124.75 at 25% |
| 22 | Receptionist or therapist | Opens or changes the rate setting | Refused, no access |
| 23 | Any | Rate 101% or −1% is saved | Refused |
