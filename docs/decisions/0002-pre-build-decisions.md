# 0002: Decisions before building

- **Status:** Accepted by the user
- **Date:** 2026-12-22

The handover, the [stack record](0001-stack.md) and the project rules disagreed in places, and some business facts were missing. This record settles them. It wins over the handover files it cites.

The user answered the business questions for the spa. Items marked **Assumption** were not stated by the user directly, but were in the plan they approved.

## How we work

| Topic | Decision | Replaces |
| --- | --- | --- |
| Supabase projects | `casa-test` exists, in Singapore. `casa-prod` does not exist yet. It needs a spa-owned account or a freed project slot before launch. Never touch "ehrin08's Project", which is unrelated | [setup, sections 1 and 3](../handover/07-free-stack/setup.md) |
| Test emails | Automated tests use pre-confirmed, made-up accounts. Before final testing, `casa-test` gets a custom sender: a Gmail account with an app password. Until then Supabase's built-in email applies. The user approved this with [0003](0003-foundation-and-sign-in-design.md), because built-in email cannot carry the app's own links. The launch sender is still open | [settings list, Email](../handover/07-free-stack/settings-list.md), which relied on local Supabase to catch mail |
| Staff's first password | An invitation email with a link to set a password. "Forgot password?" is the backup | [notifications, Emails](../handover/03-rules/notifications-and-live-updates.md). [Accounts and security, Staff accounts](../handover/03-rules/accounts-and-security.md) stands |
| Deployment | Ask the user every time, for test and production. No automatic deploys | [setup, section 3](../handover/07-free-stack/setup.md) |

## Business rules

| Topic | Decision | Handover file |
| --- | --- | --- |
| Payments | One payment with one method per visit. No part payments and no split methods | Confirms [payments](../handover/03-rules/payments-and-pricing.md) and rule P8 |
| VIP Room | There is one. Overlapping bookings that use it are refused | New. [Booking](../handover/03-rules/booking-and-availability.md) has no limit |
| AURORA BREEZE | Includes the VIP Room. It always reserves the room, and the ₱200 VIP Room add-on is not offered with it | Answers part of [services and prices](../handover/01-business/services-and-prices.md) |
| Cleaning gap after a visit | A setting that admins and the super admin can change. **Assumption:** it starts at 0 minutes, and a change affects new bookings only | Replaces "no cleaning gap" in [booking](../handover/03-rules/booking-and-availability.md) |
| Closing time | Never after midnight | Confirms [operating hours](../handover/03-rules/rosters-and-operating-hours.md) |
| Therapist access to customers | Only customers they have treated or are booked to treat | Replaces "every customer" in [roles and access](../handover/02-product/roles-and-access.md) and [accounts and security](../handover/03-rules/accounts-and-security.md) |
| Pedicure | Stays switched off, because it is not on the current nail poster. **Assumption** | [seeds](../handover/04-data/seeds/README.md) |
| Nail services | New. Booked online, done by separate nail staff, no commission. See [nail services](../requirements/nail-services.md) | Not in the handover |

### Public details

From the nail poster the user supplied on 2026-12-22. They fill gaps in the [business profile](../handover/01-business/business-profile.md).

| Detail | Value |
| --- | --- |
| Name | Casa Paraiso Body and Wellness Spa |
| Phone | 0960 6788 539 |
| Email | casaparaisomassage@gmail.com |

## Settled by existing rules

| Conflict | Result |
| --- | --- |
| Start page says to rescue the live data; `CLAUDE.md` says there is none | No rescue |
| Phase 7 lists the past-visit import; [features](../handover/02-product/features.md) marks it OPTIONAL | Left out. Its source files are also off limits |
| Who may see the commission rate setting | Admins and the super admin only, as in [accounts and security](../handover/03-rules/accounts-and-security.md). Rule files decide behaviour |
| Schedule exception times: any minute in [invariants](../handover/04-data/invariants.md) (H6), half hours in [rosters](../handover/03-rules/rosters-and-operating-hours.md) | Half hours. The database check must enforce it too |

## Effect on the design

A starting point for the Tech Lead to confirm before the tables are written in phase 2. It changes the schema in the [data model](../handover/04-data/data-model.md) and the rules in the [invariants](../handover/04-data/invariants.md). Column names are proposals, and nothing here has been run.

| Table | Change |
| --- | --- |
| `services` | Add `category` (`massage` or `nails`), `price_is_from`, `earns_commission` and `includes_vip_room`. `duration_minutes` may be empty only while the service is switched off |
| `addons` | Add `category`, so massage add-ons are not offered with nails, or nail add-ons with massages. Allow an empty duration under the same rule |
| `settings` | Add `turnaround_minutes`, default 0 |
| `appointments` | Store the end time including the gap, whether the visit uses the VIP Room, and whether it earns commission. Copy all three at booking, so later setting changes do not alter the visit |

| Rule | Change |
| --- | --- |
| V1, therapist overlap | Uses the end time including the gap |
| V2, customer overlap | Unchanged: uses the real end time |
| New, VIP Room overlap | No two confirmed visits that use the room may overlap, counting the gap |
| C1, commissions | No commission row for a visit that does not earn one |

- A VIP Room reward uses the room, just like the paid add-on.
- Month availability must count the VIP Room as well as the therapists.
- The gap may run past closing time. The visit itself may not.
- Nail staff use the `therapist` role and tables. Screens that show both need a neutral label, chosen by the UI/UX Designer.

## Still open

None of these blocks phase 1.

| Question | Needed before |
| --- | --- |
| Are Ventosa, Hot Compress and Hot Stone included in TETHYS FLOW, HESTIA WARMTH and AURORA BREEZE, or paid extras? | Phase 4 |
| How long does each nail service take? | Nail services are switched on |
| Do member discounts and rewards apply to nail services? | Phase 8 |
| Who owns `casa-prod`, and which real email sender is used? | Launch |
| Domain renewal, privacy text and final prices | Launch |
| How does the restore drill get a key? See the [stack record](0001-stack.md#not-tested-yet) | Launch |
