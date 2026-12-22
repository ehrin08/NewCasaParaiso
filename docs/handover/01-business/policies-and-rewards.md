# Policies and rewards

The spa's rules in plain words, for the owner to read and confirm. The exact rules and test cases are in the linked rule files.

## Booking

| Topic | Rule |
| --- | --- |
| Confirmation | A successful booking is confirmed at once. No staff approval step |
| Start times | Every 30 minutes, within opening hours |
| Opening hours | 1:00 PM to 11:00 PM daily, unless an admin adds a closure or special hours |
| Online lead time | Customers book at least 30 minutes ahead |
| Therapist | Customer may ask for one. If unavailable, another eligible therapist is assigned |
| Upcoming limit | At most 2 upcoming bookings made by the customer online. Staff-made bookings do not count |
| Repeated attempts | At most 3 booking attempts in 10 minutes |

Details: [booking and availability](../03-rules/booking-and-availability.md).

## Cancellation, no-shows and blocks

| Topic | Rule |
| --- | --- |
| Online cancellation | Allowed any time before the start time. No fee |
| Online rescheduling | Not available. The customer cancels and books again, or asks the staff |
| Deposit or cancellation charge | None. Whether the spa wants one: **ASK CLIENT** |
| No-show | Staff can mark it once the start time is reached |
| Online pause | 2 no-shows in the last 90 days stops online booking |
| Manual block | An admin can block online booking for a customer, with a reason |
| Message shown | "Online booking is paused for your account. Please call or visit the spa to book." |

## Payments

| Topic | Rule |
| --- | --- |
| How money moves | The app only records payments. It never charges anyone |
| Methods | Cash, GCash, Bank transfer, Other |
| Default method | Cash (can be changed in settings) |
| Payment states | Unpaid, paid, refunded, void. The current app also has "partial"; the new app does not |
| Paying in parts | Not supported. Whether the spa needs it: **ASK CLIENT** |
| Where paid | At the spa. There is no online payment |

Details: [payments and pricing](../03-rules/payments-and-pricing.md).

## Therapist commission

The therapist's share is 22% of the net amount of a paid visit, after member discounts. Example: a ₱499.00 visit earns ₱109.78. The spa pays therapists outside the app and then records the payout. Confirm the rate with the owner. Details: [commissions](../03-rules/commissions.md).

## Customer rewards (free add-ons)

Customers are grouped by fixed limits: when they last visited, how many paid visits they have made and how much they have spent in total. No customer is compared with another. Groups are checked from top to bottom, and the first one that fits wins.

| Group | Last visit | Paid visits | Total spent | Free add-on | Card suggested |
| --- | --- | --- | --- | --- | --- |
| High-value customer | Within 90 days | 3 or more | ₱5,000.00 or more | VIP Room | Platinum |
| Loyal customer | Within 60 days | 4 or more | any | 30-Minute Back Massage | Gold |
| At-risk customer | 61 to 180 days ago | 2 or more | any | Ventosa | none |
| Inactive customer | 181 days ago or more | 1 or more | any | Hot Stone | none |
| New customer | Within 30 days | exactly 1 | any | Hot Compress | none |

- These limits are starting numbers, not confirmed by the owner. **ASK CLIENT**.
- A customer who fits no group gets no reward. Example: 2 visits, the latest today, ₱998.00 in total.
- A reward is created after a completed visit is paid. At that moment the last visit is today, so the At-risk and Inactive gifts are never given this way. See [the fix](../03-rules/customer-groups-and-rewards.md).
- A customer holds only one unused or reserved reward at a time.
- It expires after 90 days by default. The admin may choose 30, 60, 90 or 180 days, or no expiry.
- Cancelling the booking that uses a reward gives the reward back.
- The old app ranked customers against each other with scores. That is OPTIONAL and not needed.

Details: [customer groups and rewards](../03-rules/customer-groups-and-rewards.md).

## Membership cards

| Benefit | Gold (3 stars) | Platinum (5 stars) |
| --- | --- | --- |
| Discount on services | 10% | 15% |
| Discount on add-ons | none | 20% on Ventosa, Hot Compress, Hot Stone |
| VIP Room | ₱200.00 | ₱100.00 |
| Birthday month treat, once a year | Free back massage add-on | Full body massage, worth up to the GAIA TOUCH price (₱499.00) |
| Referral | ₱100.00 off the next service for both members | same |
| Valid | 12 months | 12 months |
| Card number | CPBWS-0001 and up | same |

- One active card per customer. Admins and receptionists issue and renew; only admins cancel or change benefits.
- What a card costs and how a customer qualifies: **ASK CLIENT**. The app records no card price or card sale.
- The birthday treat needs the customer's birth month and day (no year, optional). The customer enters it on My profile. An admin or receptionist can enter it on the customer record, only with the customer's agreement. The current app has no screen to enter a birth date, so the treat never applies there.

## Gift vouchers

| Printed term | How it works |
| --- | --- |
| Values | ₱300, ₱500, ₱1,000, or a custom amount |
| Valid until a date | 6 months from sale by default |
| One-time use | Used on one paid visit, then locked |
| No refund, no cash | A refund of the visit does not reopen the voucher |
| Unused balance | Forfeited |
| Bill above the value | The rest is paid another way |
| With other discounts | Not combined by default. An admin can allow it |
| Voiding | Admin only, with a reason |

Details: [memberships and gift vouchers](../03-rules/memberships-and-gift-vouchers.md).

## Feedback

Customers may rate each completed visit once, from 1 to 5 stars, with an optional comment. They may submit anonymously. See [feedback and sentiment](../03-rules/feedback-and-sentiment.md).

## Past promos and closures

| When | What | Source |
| --- | --- | --- |
| 1 to 31 October 2026 | ₱50 off for teaching and non-teaching staff (Teachers' Month), 1:00 PM to 11:00 PM | Facebook |
| 1 and 2 November 2026 | Closed for All Saints' and All Souls' Day | Facebook |

The app has no dated-promo feature. How often promos run and how staff should record them: **ASK CLIENT**.

## Test cases

| Given | When | Then |
| --- | --- | --- |
| Customer with 2 upcoming online bookings | Tries a third | Refused: "You already have 2 upcoming online bookings. You can book again once one is completed or cancelled." |
| Customer with 2 no-shows, 20 and 60 days ago | Tries to book online | Refused with the pause message |
| Gold member, GAIA TOUCH, not birth month, no other benefit | Paid | Net ₱449.10, commission ₱98.80 |
| Visit net ₱499.00 | Paid | Commission ₱109.78 |
| ₱300 voucher on a ₱499.00 visit, no member discount | Paid | ₱199.00 still due |
| ₱500 voucher on a ₱499.00 visit | Paid | ₱0.00 due, ₱1.00 forfeited |
| 5 paid visits, ₱5,200.00 total, last one 20 days ago | Grouped | High-value: VIP Room |
| 4 paid visits, ₱2,396.00 total, last one 10 days ago | Grouped | Loyal: 30-Minute Back Massage |
| 4 paid visits, last one 70 days ago | Grouped | At-risk: Ventosa |
| 2 paid visits, ₱998.00 total, last one today | Grouped | No group, no reward |
