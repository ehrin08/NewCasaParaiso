# Payments and pricing

How a visit is finished, how the amount is worked out, and what may change afterwards. The app records payments that happened at the spa. It never charges anyone. Column names are those of the [data model](../04-data/data-model.md).

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| Finish a visit and record its payment in one step | KEEP | The normal daily flow |
| Preview of benefits and amount due before saving | KEEP | The receptionist reads it to the customer |
| Itemised breakdown saved on the payment | KEEP | Explains every peso later |
| Member discounts and gift vouchers applied automatically | KEEP | Comes with cards and vouchers. See [memberships and gift vouchers](memberships-and-gift-vouchers.md) |
| Referral credit and birthday treat lines | OPTIONAL | Only if the client wants them |
| Payment with no appointment | OPTIONAL | For income that is not a booked visit. **ASK CLIENT** |
| Dated promos (for example ₱50 off) | OPTIONAL | Not in the current app. Staff type a lower amount |
| Paying in parts | OPTIONAL | See "Statuses". **ASK CLIENT** |

**If cards and vouchers are not built yet:** skip "Pricing order". Discount is ₱0.00, and net amount = amount due = gross amount. The test cases say which ones need cards or vouchers.

## Words

| Word | Column | Meaning |
| --- | --- | --- |
| Gross amount | `gross_amount` | What the visit costs before benefits. Staff can change it |
| Discount | `discount_amount` | Total of the discount lines |
| Net amount | `net_amount` | Gross − discount. The service revenue used for commission, reports and customer groups |
| Voucher applied | `gift_voucher_applied` | The part of a gift voucher used on this visit |
| Amount due | `amount_due` | Net − voucher applied. What the customer still pays |
| Payment date | `paid_at` | Date and time the money was received |
| First paid | `first_paid_at` | When the payment was first saved as `paid`. Set once, never cleared |

A gift voucher is a way of paying, so it does **not** lower the net amount or the commission.

## Statuses and methods

| Status | Meaning | Method and payment date |
| --- | --- | --- |
| `unpaid` | Money owed | Empty |
| `paid` | Fully paid | Required |
| `refunded` | Paid, then returned | Required. Keep the original ones |
| `void` | Recorded by mistake | Empty |

- Methods: Cash, GCash, Bank transfer, Other. The form starts with the default method from settings (Cash).
- `paid_at` is a date **and time** in Manila time. It starts as now, can be moved back, and can never be in the future.
- Amount: ₱0.00 to ₱999,999.99. Notes: up to 5,000 characters.
- Any status may be changed to any other on the payment form.
- The current app also has a `partial` status, but it never stored how much was received. The new app does not have it. Old `partial` rows load as `unpaid` with a note.

## Who can do what

| Action | Admin, super admin | Receptionist | Therapist | Customer |
| --- | --- | --- | --- | --- |
| Finish a visit with payment | Yes | Yes | No | No |
| Record or edit a payment, refund, void | Yes | Yes | No | No |
| Preview benefits | Yes | Yes | No | No |
| View payments | All | All | Only for their appointments, or ones they recorded | No |
| Delete a payment | No | No | No | No |

Payments are never deleted. Use `void`.

## Finishing a visit

The completion form suggests a gross amount: the service price stored on the booking plus the stored price of each paid add-on. A reward add-on counts as ₱0.00. Staff may change the amount.

| Check, on the locked appointment | Message |
| --- | --- |
| It is `confirmed` | "Only a confirmed appointment can be finished." |
| Start time has been reached | "This service can be finished once its scheduled start time is reached." |
| It has no payment that is not `void` | "This appointment already has a transaction and cannot be finished again." |
| Method given, if `paid` | "Select the method used to receive this payment." |
| Date given, if `paid` | "Enter the date this payment was received." |

The status here is `unpaid` or `paid`. Then, all in one save:

1. Create the payment.
2. If `paid`, set `first_paid_at` and work out benefits and the voucher (next section).
3. Mark the appointment `completed`, with the history reason "Service finished and transaction recorded".
4. If `paid`, create the [commission](commissions.md).
5. If `paid`, issue a [reward](customer-groups-and-rewards.md) if the customer qualifies.

If any step fails, nothing is saved. Lock in the order given in [booking](booking-and-availability.md): customer, appointment, payment, gift voucher, referral credit, membership.

## One payment per visit

A visit has at most one payment that is not `void`. The database enforces it (rule P8 in [invariants](../04-data/invariants.md)).

- A visit finished as `unpaid` is settled by **editing that payment** to `paid`, not by adding another.
- A separate payment can be linked only to a `completed` appointment whose earlier payment was voided. A `confirmed` appointment is refused there: it must be finished with the completion form.
- When an appointment is linked, the customer and service are copied from it.

In the current app a payment recorded too early made the visit impossible to finish, and a second payment for the same visit was possible.

## Pricing order

Card benefits need a linked appointment and a customer whose card is active on the Manila date of `paid_at`. Follow this order exactly. It changes the result.

| Step | Benefit | Amount taken off |
| --- | --- | --- |
| 1 | VIP Room at member price | Add-on price − member price, if the add-on costs more. The line now costs the member price |
| 2 | Birthday treat (OPTIONAL) | The whole price of the treat add-on, or the service up to the treat service's price. That price drops by the amount |
| 3 | Add-on percentage | Percentage of the **remaining** price of each listed add-on |
| 4 | Service percentage | Percentage of the **remaining** service price |
| 5 | Cap | If the lines add up to more than the gross amount, reduce them. See below |
| 6 | Referral credit (OPTIONAL) | The oldest unused credit, up to what is left of the gross. One more line. No card needed |
| 7 | Discount and net | Discount = sum of all lines. Net = gross − discount |
| 8 | Gift voucher | Applied = the smaller of voucher value and net. The rest is forfeited |
| 9 | Amount due | Net − voucher applied |

Details:

- Round each line to 2 decimals (half up), then add the rounded lines.
- Store money as exact decimals or whole centavos, never as floating-point numbers.
- Percentages use the **prices stored on the booking**, not the gross that staff typed. If staff type a lower gross for a promo, the member percentage is still based on the full service price.
- A reward add-on is not a paid line, so it gives no discount.
- One credit and one voucher per payment.
- If a voucher is used and combining is off (the default), steps 1 to 6 are skipped and the credit and birthday treat stay unused. A booking that used a reward then refuses the voucher.
- Voucher expiry is checked against **today**, not the payment date.

### When the lines are more than the gross

This happens when staff type a low gross. Reduce the **last** line first, then the one before it, until the lines equal the gross. Drop lines that reach ₱0.00. The saved lines always add up to the saved discount.

Example: a Platinum member in her birth month has AURORA BREEZE (₱849), VIP Room, Ventosa and Hot Stone (₱200 each). The prices add up to ₱1,449, but staff type a gross of ₱600.

| Line, in order | Worked out | After the cap |
| --- | --- | --- |
| VIP Room for ₱100.00 | 100.00 | 100.00 |
| Birthday treat, up to ₱499 | 499.00 | 499.00 |
| 20% off Ventosa | 40.00 | 1.00 |
| 20% off Hot Stone | 40.00 | dropped |
| 15% off the remaining ₱350 | 52.50 | dropped |
| **Total** | **731.50** | **600.00** |

The lines are ₱131.50 too high. The last line gives 52.50, Hot Stone 40.00 and Ventosa 39.00. Net amount is ₱0.00.

### Saved lines

Types: `vip_room`, `birthday_treat`, `addon_discount`, `service_discount`, `referral_credit`. Each has a label and an amount. Labels show money with ₱:

- "Gold member: 10% off GAIA TOUCH"
- "Platinum member: VIP Room for ₱100.00"
- "Platinum member: 20% off Ventosa"
- "Birthday treat: Free Back Massage"
- "Referral reward"

### Preview

While staff fill in the form, the app shows gross, each line, net, voucher applied, forfeited value and amount due. An invalid voucher code still shows the rest, with the voucher error beside it. The preview changes nothing. The server works everything out again on save, with the rows locked.

## Applied once

Benefits, the voucher and the reward are considered **only while `first_paid_at` is empty**, at the moment the payment is saved as `paid`. That save sets `first_paid_at`. Nothing ever clears it.

| Later change | Result |
| --- | --- |
| Gross edited | Lines stay. Net = new gross − discount. Amount due = max(0, net − voucher applied). If the new gross is below the discount, the lines are reduced as above |
| `paid` → `unpaid` | Method and payment date are cleared. Lines, voucher and `first_paid_at` stay |
| `paid` → `refunded` or `void` | Amounts and lines stay on record |
| Back to `paid` | The saved lines are kept. It is **not** priced again, even if the first time gave no benefit. No second reward |
| Voucher code added later | Refused: "A gift voucher can only be redeemed when the payment is first recorded as paid." |

- The [commission](commissions.md) follows every change.
- A refund or void does **not** give back the voucher, referral credit or birthday treat, and does not remove an issued reward.
- To correct a forgotten voucher or card, void the payment and record a new one for the visit. The new payment is priced as new. It gives no second reward for the same visit.
- The edit form shows the gross amount, not the net.
- When loading old data, set `first_paid_at` to `paid_at` for `paid` and `refunded` rows. For any other row that already has a discount line, a voucher or a commission, use the created time, so it is never priced twice.

## Payment without an appointment (OPTIONAL)

- A customer is required. A service is optional.
- No card benefit, referral credit, commission or reward applies. A gift voucher may be used.

## Payment numbers

`TRX-0001`, `TRX-0002` and so on, at least 4 digits, unique. Use a database sequence. The current app picks the lowest unused number and retries on a clash.

## Still open

- **Part payments.** If customers pay part now and the rest later, the app needs a list of amounts received per visit. **ASK CLIENT.**
- **Partial refunds.** A refund is all or nothing. **ASK CLIENT.**

Where to look: `08-reference-source/app/Services/PaymentPricing.php`, `08-reference-source/app/Services/AppointmentCompletion.php`, `08-reference-source/app/Services/TransactionWorkflow.php`, `08-reference-source/tests/Feature/PaymentPricingTest.php`.

## Test cases

Prices: GAIA TOUCH ₱499, TETHYS FLOW ₱649, HESTIA WARMTH ₱749, AURORA BREEZE ₱849, back massage add-on ₱299, VIP Room, Ventosa and Hot Stone ₱200 each. Gold: 10% off services. Platinum: 15% off services, 20% off Ventosa, Hot Compress and Hot Stone, VIP Room ₱100. Commission 22%.

"Needs" says what must be built first. A first version without cards and vouchers runs only the rows marked "nothing".

### Amounts

| # | Needs | Given | Discount lines | Net | Commission |
| --- | --- | --- | --- | --- | --- |
| 1 | nothing | HESTIA WARMTH ₱749 | none | ₱749.00 | ₱164.78 |
| 2 | nothing | GAIA TOUCH + back massage, suggested gross ₱798 | none | ₱798.00 | ₱175.56 |
| 3 | nothing | GAIA TOUCH, staff typed ₱449 (₱50 promo) | none | ₱449.00 | ₱98.78 |
| 4 | cards | Gold, HESTIA WARMTH + back massage, gross ₱1,048 | 10% of 749 = 74.90 | ₱973.10 | ₱214.08 |
| 5 | cards | Platinum, AURORA BREEZE + VIP Room + Ventosa + Hot Stone, gross ₱1,449 | 100.00, 40.00, 40.00, 15% of 849 = 127.35. Total 307.35 | ₱1,141.65 | ₱251.16 |
| 6 | cards | Gold, GAIA TOUCH, staff typed ₱449 | 10% of 499 = 49.90 | ₱399.10 | ₱87.80 |
| 7 | cards | Card expired yesterday, GAIA TOUCH | none | ₱499.00 | ₱109.78 |
| 8 | cards, birthday | Case 4 in the birth month | 299.00, 74.90. Total 373.90 | ₱674.10 | ₱148.30 |
| 9 | cards, birthday | Case 5 in the birth month | 100.00, 499.00, 40.00, 40.00, 15% of 350 = 52.50. Total 731.50 | ₱717.50 | ₱157.85 |
| 10 | cards, birthday | Case 9, staff typed ₱600 | 100.00, 499.00, 1.00. Total 600.00 | ₱0.00 | ₱0.00 |
| 11 | cards, birthday | Gold, birth month, GAIA TOUCH + back massage, staff typed ₱300 | 299.00, and 49.90 cut to 1.00. Total 300.00 | ₱0.00 | ₱0.00 |
| 12 | cards, referral | Case 5 with a ₱100 credit | 307.35 + 100.00 = 407.35 | ₱1,041.65 | ₱229.16 |
| 13 | referral | No card, ₱100 credit, gross ₱60 | 60.00. Credit is used up | ₱0.00 | ₱0.00 |
| 14 | cards, birthday, referral | Case 10 with a ₱100 credit | As case 10. Nothing is left, so the credit stays unused | ₱0.00 | ₱0.00 |

### Vouchers

| # | Needs | Given | When | Then |
| --- | --- | --- | --- | --- |
| 15 | vouchers | ₱500 voucher, TETHYS FLOW ₱649 | Paid | Net 649.00, applied 500.00, due 149.00, commission 142.78 |
| 16 | vouchers | ₱1,000 voucher, HESTIA WARMTH ₱749 | Paid | Net 749.00, applied 749.00, forfeited 251.00, due 0.00, commission 164.78 |
| 17 | cards, vouchers | Gold, GAIA TOUCH ₱499, ₱300 voucher, combining off | Paid | No discount. Net 499.00, due 199.00 |
| 18 | cards, vouchers | Same, combining on | Paid | Discount 49.90, net 449.10, due 149.10 |
| 19 | vouchers, rewards | Booking used a reward, combining off | Voucher entered | Refused |
| 20 | vouchers | Payment `unpaid` with a voucher code | Save | Refused, voucher still unused |

### Flow

| # | Needs | Given | When | Then |
| --- | --- | --- | --- | --- |
| 21 | nothing | Visit starts 2:00 PM, now 1:59 PM | Finish | Refused |
| 22 | nothing | Visit started 30 minutes ago | Finish as `paid`, Cash | Appointment completed, one payment, one commission, `first_paid_at` set |
| 23 | nothing | Case 22 | Finish again | Refused, still one payment |
| 24 | nothing | Finish as `paid` with no method | Save | Refused. Appointment stays `confirmed`, no payment |
| 25 | nothing | Finished as `unpaid`, ₱499 | Edited to `paid`, GCash | Same payment. Commission ₱109.78. `first_paid_at` set now |
| 26 | nothing | Paid by GCash on December 1 | Changed to `unpaid` | Method and payment date empty. `first_paid_at` stays |
| 27 | nothing | Now December 5, 3:00 PM | Payment date December 5, 3:01 PM | Refused. 2:59 PM is accepted |
| 28 | nothing | Therapist account | Opens the finish form or a payment edit | Refused, no access |
| 29 | nothing | Visit has an `unpaid` payment | Someone adds another | Refused |
| 30 | nothing | Visit is still `confirmed` | A separate payment is linked to it | Refused |
| 31 | nothing | Visit's payment was voided | New payment is linked | Accepted |
| 32 | nothing | Any | Status `partial` is sent | Refused, not a valid status |
| 33 | cards | Gold, TETHYS FLOW, gross 649.00, discount 64.90, net 584.10 | Gross edited to ₱749 | Discount still 64.90, net ₱684.10 |
| 34 | cards | GAIA TOUCH paid with no card, then Gold is issued | Payment set to `unpaid`, then `paid` | Still no discount, net ₱499.00 |
| 35 | cards | Case 33 at 649.00 | Set to `unpaid`, card cancelled, then `paid` | Discount 64.90 is kept |
| 36 | cards, birthday | Paid with a birthday treat | Voided, new payment in the same year | No second treat |
| 37 | rewards | Payment gave a reward | Set to `unpaid`, then `paid` | No second reward |
