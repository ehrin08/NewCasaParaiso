# Services and prices

The treatment menu and add-ons as the current app ships them. These are starting values: the admin can edit them in the app, so confirm the live menu with the owner before launch.

Seed data for the new app is in [04-data/seeds](../04-data/seeds/README.md).

## Services (bookable on their own)

| Service | Identifier | Price | Duration | Public description | Listed inclusions |
| --- | --- | --- | --- | --- | --- |
| GAIA TOUCH | `gaia-touch` | ₱499.00 | 60 min | Signature Full Body Massage with Swedish, Shiatsu, and Traditional Hilot techniques. | Signature Full Body Massage, Swedish, Shiatsu, Traditional Hilot |
| TETHYS FLOW | `tethys-flow` | ₱649.00 | 60 min | Signature Full Body Massage with Ventosa or Hot Compress add-on options. | Signature Full Body Massage, Ventosa, Hot Compress |
| HESTIA WARMTH | `hestia-warmth` | ₱749.00 | 90 min | Full Body Massage with warming add-on options for deeper body relief. | Full Body Massage, Ventosa, Hot Stone, Hot Compress |
| 30-Minute Back Massage | `back-massage` | ₱299.00 | 30 min | A focused 30-minute massage for the back, shoulders and neck. | Back Massage, Shoulders and Neck |
| AURORA BREEZE | `aurora-breeze` | ₱849.00 | 120 min | Extended Full Body Massage package with add-ons and VIP Room access. | Full Body Massage, Ventosa, Hot Compress, Hot Stone, VIP Room |

The "Listed inclusions" come from the app's configuration. The homepage shows only name, description, duration and price. The app does not enforce inclusions: it never adds or removes an add-on because of the service chosen.

**ASK CLIENT:** for TETHYS FLOW, HESTIA WARMTH and AURORA BREEZE, are the listed Ventosa, Hot Compress, Hot Stone and VIP Room included in the price, a choice of one, or paid extras? The descriptions say "add-on options", which can be read either way.

### Also on the live menu: Pedicure

The live homepage on 5 December 2026 also sold one service that the app's built-in menu does not have. The owner's team added it in the admin screens.

| Service | Price | Duration | Public description | Status |
| --- | --- | --- | --- | --- |
| Pedicure | ₱189.00 | 30 min | None | On the live menu on 5 December 2026. **ASK CLIENT** if it stays |

The starting data includes it switched off. It makes the lowest price ₱189, not ₱299. In the past service records its commission was 20%, not the usual 22%. **ASK CLIENT** which rate applies, because the app has one rate for every service.

## Add-ons (extras on a booking)

| Add-on | Code | Price | Extra time |
| --- | --- | --- | --- |
| Ventosa | `ventosa` | ₱200.00 | none |
| Hot Compress | `hot-compress` | ₱200.00 | none |
| Hot Stone | `hot-stone` | ₱200.00 | none |
| 30-Minute Back Massage | `back-massage-30` | ₱299.00 | +30 min |
| VIP Room | `vip-room` | ₱200.00 | none |

The back massage exists twice on purpose: once as a bookable service (`back-massage`) and once as an add-on (`back-massage-30`). Keep the two identifiers distinct.

An add-on can be paid, or free through a customer reward. See [customer groups and rewards](../03-rules/customer-groups-and-rewards.md). Member prices are in [memberships and gift vouchers](../03-rules/memberships-and-gift-vouchers.md).

## Rules that affect price and time

| Rule | Detail |
| --- | --- |
| Total before benefits | Service price plus paid add-ons |
| Appointment length | Service duration plus add-on minutes (a reward add-on also adds its minutes) |
| Latest start | Closing time minus the appointment length. AURORA BREEZE (120 min) can start no later than 9:00 PM with 11:00 PM closing |
| Price snapshot | A booking keeps the add-on names and prices it was made with |
| Catalog changes | Services and add-ons are switched off, not deleted |
| Photos | Admin may upload one photo per service; otherwise a sample image is shown |

## Sources compared

| Source | What it says | Date | Matches the app? |
| --- | --- | --- | --- |
| App configuration and data setup | The tables above | December 2026 | Reference |
| Live homepage casaparaiso.site ([screenshot](../05-design/screenshots/live-treatments.png)) | AURORA BREEZE ₱849, GAIA TOUCH ₱499, HESTIA WARMTH ₱749 as above, plus Pedicure ₱189. The capture does not show the rest of the menu | 5 December 2026 | Yes, plus Pedicure |
| Live homepage today | Not read: the site was not being served | 22 December 2026 | **Unverified** |
| Facebook posts | Price starts at ₱299; open daily 1PM to 11PM | September to November 2026 | Yes. ₱299 is the back massage |
| Facebook post | ₱50 off for teaching and non-teaching staff, 1 to 31 October 2026 | October 2026 | The app has no dated promo feature |
| Older research note | The app booked until midnight and could not sell the ₱299 massage alone | November 2026 | Both fixed since: closing is 11:00 PM and the massage is a service |
| Photo of the reception display | Printed gift vouchers of ₱300, ₱500, ₱1,000 and Gold and Platinum cards | November 2026 | Matches the voucher and card setup |

## Test cases

| Given | When | Then |
| --- | --- | --- |
| GAIA TOUCH with Ventosa and VIP Room | Booked | Total ₱899.00, length 60 min |
| GAIA TOUCH with the back massage add-on | Booked | Total ₱798.00, length 90 min |
| AURORA BREEZE, closing 11:00 PM | Start 9:00 PM chosen | Allowed (ends 11:00 PM) |
| AURORA BREEZE, closing 11:00 PM | Start 9:30 PM chosen | Rejected (would end 11:30 PM) |
| 30-Minute Back Massage, closing 11:00 PM | Start 10:30 PM chosen | Allowed |
