# Nail services

"Nails by Paraiso" is a nail menu sold beside the massages. It is not in the handover.

**Sources:** the poster and answers the user gave on 2026-12-22, recorded in [decision 0002](../decisions/0002-pre-build-decisions.md). This file holds the facts and rules. The Business Analyst writes numbered acceptance criteria when the feature is planned.

## Menu

| Item | Price | Sold as |
| --- | --- | --- |
| Gel Polish Plain | From ₱499.00 | Service |
| Soft Gel Extension Plain | ₱599.00 | Service |
| Removal, other's art | ₱200.00 | Service, and add-on to a nail service |
| Removal, own art | ₱150.00 | Service, and add-on to a nail service |

The poster prints "price starts at" above the gel polish price only.

## Foot spa, manicure and pedicure

The user confirmed on 2026-12-22 that the spa offers all three. The prices are from the [April 2026 poster](../design/photos/facebook/foot-spa-prices-122159133158977334.jpg).

| Item | Price | Duration |
| --- | --- | --- |
| Foot spa | ₱399.00 | Not known |
| Manicure | ₱189.00 | Not known |
| Pedicure | ₱189.00 | 30 minutes, from the [old live site](../handover/01-business/services-and-prices.md) |

Nail staff do all three, so they are nail services and every rule below covers them. **Assumption:** that includes no commission, although one past pedicure earned 20%. They load switched off until each has a confirmed duration.

## Rules

| Topic | Rule |
| --- | --- |
| Booking | Customers book online, the same way as massages. Staff can book too |
| "From" price | The website and booking pages show "from ₱499.00". Staff enter the final price when they finish the visit |
| Who does nails | Separate nail staff, with their own sign-in and shifts |
| Commission | None |
| Duration | Entered by an admin on the Services page. An item without a duration cannot be switched on |
| At first | Every nail item is loaded switched off, because the durations are not known |
| Add-ons | Nail add-ons go only with nail services. Massage add-ons go only with massages |

All other booking and payment rules are the same as for massages: [booking](../handover/03-rules/booking-and-availability.md) and [payments](../handover/03-rules/payments-and-pricing.md).

## Open questions

- How long does each item take? The pedicure's 30 minutes needs confirming.
- Do member discounts and rewards apply to nail services?
- Does a removal booked as an add-on make the visit longer, and by how much?

## Not included

- A price list for nail art. Staff type the final price.
