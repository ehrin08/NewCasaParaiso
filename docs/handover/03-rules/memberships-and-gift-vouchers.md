# Memberships and gift vouchers

Gold and Platinum cards with their benefits, and prepaid gift vouchers. How they change the amount to pay is in [payments and pricing](payments-and-pricing.md). Column names are those of the [data model](../04-data/data-model.md).

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| Issue, renew and cancel cards | KEEP | The spa has printed Gold and Platinum cards |
| Card discounts applied at payment | KEEP | Removes hand calculation |
| Editable tiers | SIMPLIFY | Two tiers with editable numbers are enough. New tiers can wait |
| Record each renewal and the reason for a cancellation | KEEP | The current app keeps neither |
| Birthday treat | OPTIONAL | Needs the birth month and day. **ASK CLIENT** |
| Referral credit | OPTIONAL | Extra money rule. It is printed on the cards, so **ASK CLIENT** |
| Suggested cards from customer groups | OPTIONAL | See [customer groups](customer-groups-and-rewards.md) |
| Sell and redeem gift vouchers | KEEP | The spa has printed vouchers |
| Void a voucher | KEEP | Lost or wrong vouchers |
| Allow vouchers with other discounts (switch) | OPTIONAL | Off by default. The printed terms say no combining |

If the client drops cards or vouchers, remove this whole file's features together with the matching pricing steps.

## Membership tiers

| Benefit | Gold | Platinum |
| --- | --- | --- |
| Rank (higher is better) | 10 | 20 |
| Stars on the card | 3 | 5 |
| Service discount | 10% | 15% |
| Add-on discount | none | 20% on Ventosa, Hot Compress, Hot Stone |
| VIP Room price | menu price (₱200.00) | ₱100.00 |
| Birthday treat (OPTIONAL) | "Free Back Massage": the 30-minute back massage add-on | "Full Body Massage": worth up to the GAIA TOUCH price (₱499.00) |
| Referral credit (OPTIONAL) | ₱100.00 each | ₱100.00 each |
| Valid for | 12 months | 12 months |

- Card price and how a customer qualifies: **ASK CLIENT**. The app records neither, and does not record a card sale.
- Admins and super admins can edit every benefit, add a tier or switch one off. Tiers are not deleted.
- Edits apply **at once** to every existing card of that tier, not only new ones.
- A switched-off tier cannot be issued. Existing cards keep working.
- Limits: percentages 0 to 100, stars 0 to 5, rank 0 to 1000, validity 1 to 120 months, name unique.
- The VIP Room price works only on the add-on with the fixed code `vip-room`.

## Issuing a card

Admin, super admin or receptionist.

| Field | Rule |
| --- | --- |
| Customer | Required. Guests are allowed |
| Tier | Required, active |
| Card number | Required, unique, up to 40 characters. Suggested: the highest number + 1, like `CPBWS-0001`. Staff may type the printed number |
| Issue date | Required. Starts as today. Past dates are allowed |
| Valid until | Optional, not before the issue date. Blank = issue date + tier months − 1 day |
| Referred by | Only with referral credit. Optional customer, not the same person: "A customer cannot refer themselves." |
| Notes | Up to 2,000 characters |

- **One active card per customer.** Refused if a card that is not cancelled is still valid on the new issue date: "This customer already has an active membership card. Renew or cancel it instead."
- An upgrade from Gold to Platinum means: an admin cancels Gold, then a Platinum card is issued.
- Lock the customer row while checking and saving, so two staff cannot issue two cards. With a referrer, lock both customer rows, lowest id first.

## Card states

| State | Rule |
| --- | --- |
| Active | Not cancelled, and today is from the issue date to the valid-until date, both included |
| Expiring | Active with 30 days or less left |
| Expired | Not cancelled, valid-until is before today |
| Cancelled | Final |

All dates are Manila dates. For a payment, the date of `paid_at` decides whether the card counts.

### Renewing

Admin, super admin or receptionist.

- New valid-until = the later of the old valid-until and today, + tier months.
- A lapsed card can be renewed, unless the customer now has another active card. A cancelled one cannot: "A cancelled card cannot be renewed. Issue a new card instead."
- Each renewal adds one row to `membership_renewals`: old date, new date, who and when. The card page lists them, newest first. Rows are never edited or deleted.
- Renewal gives no referral credit.

### Cancelling

Admin and super admin only. It takes effect at once.

- **A reason is required**, up to 255 characters. Store it with who and when, and show it on the card page to staff. Customers do not see it.
- Referral credits already given stay usable.

Both actions lock the customer first, then the card. The one lock order for the whole app is in [booking](booking-and-availability.md).

## Birthday treat (OPTIONAL)

Applied automatically at payment when all are true:

1. The card is active on the date of `paid_at`.
2. The customer's `birth_month` is the month of `paid_at` in Manila.
3. The card has not had a treat in that calendar year.
4. The treat is on this visit.

| Tier | "On this visit" means | Worth |
| --- | --- | --- |
| Gold | The visit has the back massage add-on as a **paid** add-on | Its price, ₱299.00 |
| Platinum | Any service is booked | The smaller of the booked service's price and the GAIA TOUCH price |

- It is not carried over or given as cash.
- If a tier had both an add-on and a service set, only the add-on would count.
- If the customer has no birth month saved, there is no treat.

### Birth month and day

| Point | Rule |
| --- | --- |
| Fields | `birth_month` and `birth_day`. Both or neither. **No year** |
| Check | A real date. February 29 is allowed |
| Who enters it | The customer on My profile, or an admin or receptionist on the customer record, only with the customer's agreement |
| Label | "Birthday (month and day, optional). Used only for your birthday treat." |
| Removing it | The customer can clear it at any time |

The current app stores a full birth date but has no screen to enter it, so nobody gets the treat there.

## Referral credit (OPTIONAL)

- When a card is issued with "Referred by", both people get one credit of the tier's amount (₱100.00 each).
- **Only for a first card.** If the new member has ever held a card before, including a cancelled or lapsed one, "Referred by" is not offered and no credit is given. The current app has no such limit, so cancelling and issuing again gives new credits each time.
- A credit is used automatically on the owner's next paid visit, oldest first, one per visit.
- If the visit costs less than the credit, the rest is lost.
- Credits do not expire. The owner does not need an active card, and neither does the referrer.
- A refund does not give a credit back.

## Gift vouchers

### Selling

Admin, super admin or receptionist.

| Field | Rule |
| --- | --- |
| Value | ₱1.00 to ₱999,999.99. Buttons for ₱300, ₱500, ₱1,000, or a custom amount |
| Code | Letters, numbers and dashes, up to 60, unique. Saved in capitals without outer spaces. Blank = generated, `CPGV-` + 6 characters |
| Expiry date | Optional, today or later. Starts as today + 6 months. Blank = never expires |
| Buyer | Optional name or existing customer |
| Payment method | Required: Cash, GCash, Bank transfer, Other |
| Notes | Up to 2,000 characters |

- A sale is not a payment record and not service revenue. It becomes revenue when redeemed on a visit, so it is never counted twice. The sale records no commission.
- A voucher cannot be edited after the sale. Void it and sell again.
- Anyone holding the code can use it. It is not tied to the buyer.

### Redeeming

Staff type the code on the completion or payment form. It is used only when the payment is **first saved as `paid`** (`first_paid_at` is still empty).

| Problem | Message |
| --- | --- |
| Unknown code | "No gift voucher has this code." |
| Already used | "This gift voucher was already redeemed. Vouchers are for one-time use only." |
| Voided | "This gift voucher was voided." |
| Past its date | "This gift voucher expired on Jun 22, 2027." |
| Booking used a reward, combining off | "This booking already uses a customer reward. Gift vouchers cannot be combined with other promos." |
| Payment not first becoming `paid` | "A gift voucher can only be redeemed when the payment is first recorded as paid." |

- The expiry date itself is still valid. Expiry is checked against today.
- One voucher per payment, one payment per voucher.
- Value above the bill is forfeited. Value below the bill leaves an amount due.
- The code is not case-sensitive.
- Lock the voucher row while redeeming, after the payment row, so it cannot be used twice at once.
- A refund or void of the visit does **not** make the voucher usable again.

### With other discounts

| Setting | Member benefits and referral credit | Booking with a reward |
| --- | --- | --- |
| Off (default) | Skipped. The credit and birthday treat are kept for later | Voucher refused |
| On | Applied first, then the voucher covers what is left | Both allowed |

With combining off, a member pays the full price when using a voucher. The preview shows this. Tell the customer before saving.

### States, voiding and totals

| State | Meaning |
| --- | --- |
| Active | Not used, not voided, not past its date |
| Redeemed | Used. Stores the visit, applied and forfeited values |
| Expired | Not used and past its date |
| Void | Cancelled by an admin or super admin, with a reason (up to 255 characters). "Only an unredeemed voucher can be voided." |

Totals on the list: outstanding (value of active vouchers), redeemed (value applied), forfeited, and expired.

### Settings (admin and super admin)

| Setting | Default | Allowed |
| --- | --- | --- |
| Button amounts | 300, 500, 1000 | Whole numbers separated by commas |
| Default expiry | 6 months | 1 to 60 months, or blank for none |
| Combine with other discounts | Off | On or off |

When adding months, stop at the last day of a shorter month: August 31 + 6 months = the last day of February. The current app spills into March.

## Still open

1. **Tier edits are retroactive.** Existing members can lose a benefit without notice. **ASK CLIENT** whether benefits should be fixed when the card is issued.
2. **Voucher money.** A voucher sale records the value and method but is not a payment. Include voucher sales in the daily cash count. See [reports](reports-and-exports.md).

Where to look: `08-reference-source/app/Http/Controllers/MembershipController.php`, `08-reference-source/app/Http/Controllers/GiftVoucherController.php`, `08-reference-source/app/Models/CustomerMembership.php`, `08-reference-source/app/Models/GiftVoucher.php`, `08-reference-source/app/Services/PaymentPricing.php`, `08-reference-source/tests/Feature/MembershipTest.php`, `08-reference-source/tests/Feature/GiftVoucherTest.php`.

## Test cases

### Cards

| # | Given | When | Then |
| --- | --- | --- | --- |
| 1 | Ana has no card | Gold issued November 1, 2026 | Valid until October 31, 2027 |
| 2 | Highest card is CPBWS-0041 | Issue form opens | Suggests CPBWS-0042 |
| 3 | Ana's Gold is valid until October 31, 2027 | Platinum issued December 1, 2026 | Refused, already has a card |
| 4 | Same card | Paid visit on October 31, 2027 | Discount applies |
| 5 | Same card | Paid visit on November 1, 2027 | No discount |
| 6 | Card valid until October 31, 2027 | Renewed September 15, 2027 | Valid until October 31, 2028 |
| 7 | Card lapsed October 31, 2026 | Renewed November 10, 2026 | Valid until November 10, 2027. One renewal row: October 31, 2026 to November 10, 2027 |
| 8 | Cancelled card | Renew | Refused |
| 9 | Receptionist | Cancels a card | Refused, no access |
| 10 | Admin, no reason typed | Cancels a card | Refused. With a reason it is cancelled at once |
| 11 | Case 6 renewed again September 2028 | Card page opens | Two renewal rows, newest first |
| 12 | Card has 30 days left | List opened | Counted as expiring. With 31 days left it is not |

### Referral credit (OPTIONAL)

| # | Given | When | Then |
| --- | --- | --- | --- |
| 13 | Ana refers Ben, who never had a card | Gold issued to Ben | One ₱100 credit each for Ana and Ben |
| 14 | Ana as her own referrer | Issue | Refused |
| 15 | Case 13, Ana has no card | Ana pays for GAIA TOUCH ₱499 | Net ₱399.00, credit used |
| 16 | Ben's card is cancelled | New card for Ben, referred by Ana | Card issued, no new credits |

### Birthday treat (OPTIONAL)

| # | Given | When | Then |
| --- | --- | --- | --- |
| 17 | Gold, birth month March | March 5: HESTIA WARMTH + back massage, gross ₱1,048 | Treat 299.00 + 10% of 749 = 74.90. Net ₱674.10 |
| 18 | Case 17 | March 20, same visit again | Only 74.90 off. Net ₱973.10 |
| 19 | Gold, birth month March | March visit without the add-on, ₱749 | Only 74.90 off. The treat is still available |
| 20 | Platinum, birth month | GAIA TOUCH ₱499 | Treat 499.00. Net ₱0.00 |
| 21 | Platinum, birth month | 30-Minute Back Massage service ₱299 | Treat 299.00. Net ₱0.00 |
| 22 | Platinum, birth month | AURORA BREEZE ₱849 | Treat 499.00 + 15% of 350 = 52.50. Net ₱297.50 |
| 23 | No birth month saved | Any month | No treat |
| 24 | Birthday February 29 | Paid visit on February 10, 2027 | Treat applies |
| 25 | Month March, no day | Save | Refused, both or neither |
| 26 | April 31 | Save | Refused, not a real date |

### Gift vouchers

| # | Given | When | Then |
| --- | --- | --- | --- |
| 27 | Today is December 22, 2026 | Sell form opens | Expiry shows June 22, 2027 |
| 28 | Voucher expires June 22, 2027 | Used on June 22 | Accepted. On June 23 refused |
| 29 | Code saved as CPGV-AB12CD | Staff type " cpgv-ab12cd " | Found |
| 30 | ₱500 voucher, GAIA TOUCH ₱499 | Paid | Applied 499.00, forfeited 1.00, due 0.00 |
| 31 | ₱300 voucher, TETHYS FLOW ₱649 | Paid | Applied 300.00, due 349.00 |
| 32 | Gold, TETHYS FLOW ₱649, ₱300 voucher, combining off | Paid | Net 649.00, due 349.00, no member discount |
| 33 | Same, combining on | Paid | Discount 64.90, net 584.10, due 284.10 |
| 34 | Used voucher | Used on another visit | Refused, already redeemed |
| 35 | Used voucher, visit refunded | Used again | Refused, already redeemed |
| 36 | Used voucher | Admin voids it | Refused |
| 37 | Receptionist | Voids a voucher | Refused, no access |
| 38 | Two staff enter one code at the same moment | Both save | One succeeds, the other is refused with no payment saved |
| 39 | Active vouchers of ₱300 and ₱500, one expired ₱1,000 | Totals read | Outstanding 800.00, expired 1,000.00 |
