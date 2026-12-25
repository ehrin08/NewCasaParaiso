# Catalogue: services, packages and add-ons

- **Status:** Approved by the user on 2026-12-25, with the suggested answers: price changes are recorded, new items start off, foot spa, manicure and pedicure earn no commission, and the front desk gets no price list yet. The user confirmed today's prices (B1) the same day. Nail lengths (N1, N2) stay open and those items stay off.
- **Date:** 2026-12-25
- **Phase:** first slice of handover phases 2 and 3.

## Sources

| Key | File or origin |
| --- | --- |
| REQ | The request for this feature |
| D2 | [0002: Decisions before building](../decisions/0002-pre-build-decisions.md). Wins over the handover |
| NAIL | [Nail services](nail-services.md) |
| FDN | [Foundation and sign-in](foundation-and-sign-in.md) |
| FEA | [Features](../handover/02-product/features.md), section 3 |
| ROL | [Roles and access](../handover/02-product/roles-and-access.md) |
| SCR | [Screens](../handover/02-product/screens.md) |
| PRI | [Services and prices](../handover/01-business/services-and-prices.md) |
| BOOK | [Booking and availability](../handover/03-rules/booking-and-availability.md) |
| SEC | [Accounts and security](../handover/03-rules/accounts-and-security.md) |
| DATA | [Data model](../handover/04-data/data-model.md) |
| INV | [Invariants](../handover/04-data/invariants.md) |
| SEED | [Seeds](../handover/04-data/seeds/README.md), `services.json`, `addons.json` |
| P-MAS, P-FOOT, P-NAIL | Posters of 16 April 2026: [massage](../design/photos/facebook/massage-prices-122159133140977334.jpg), [foot spa](../design/photos/facebook/foot-spa-prices-122159133158977334.jpg), [nails](../design/photos/facebook/nail-prices-122159133224977334.jpg) |
| P-OLD | Package posters of 14 October 2025 ([list](../design/photos/README.md)). Their prices are out of date |
| L4 | [Lamplight 4](../design/lamplight-4/README.md), approved design preview |
| **A** | Assumption. Not from any source. Please confirm |

## 1. Purpose

Put the spa's menu in the app, with its real prices and lengths, and let the owner and administrators change it. Booking, payments and the website will all read from this one list. (REQ, FEA)

- A **service** can be booked on its own.
- A **package** is a service whose price includes some add-ons. It is not a separate kind of item. (D2)
- An **add-on** is an extra on a visit. (PRI)

## 2. Who may see and change what

| Role | In this feature | Source |
| --- | --- | --- |
| Owner (`super_admin`) | See, add, change, switch on and off | ROL, SEC |
| Administrator (`admin`) | Same as the owner | ROL, SEC |
| Receptionist | No catalogue screen and no changes. Will see the menu when booking is built | ROL. Whether they need a price list before then is question N4 |
| Therapist, including nail staff | None | ROL, D2 |
| Customer | None yet. Will choose from switched-on items when booking | ROL |
| Signed-out visitor | None yet. Will see switched-on items on the homepage | SEC (`get_public_catalogue`), REQ |

The server enforces this, not only the screen. (ROL, FDN)

## 3. Scope

### In scope (REQ)

1. Tables for services, add-ons and the add-ons each package includes, closed to direct access.
2. The starting list in section 4.
3. An admin screen to list, search, add, edit, switch on and switch off services and add-ons, and to set what a package includes.

### Out of scope, and what each will need from this feature

| Later feature | Gap until built | Needs from the catalogue |
| --- | --- | --- |
| Opening hours, rosters | No working times | Service lengths, to check that visits fit |
| Therapist profiles and service assignment | Nobody is linked to a service, so none can be booked | A list of services with category and on or off state, so massage and nail staff get the right ones |
| Booking | Nothing can be booked | Price, length, "from" flag, category, included add-ons, VIP Room flag, commission flag, on or off state. It must copy names, prices, minutes, VIP Room use and commission onto the visit |
| Payments and commissions | No money recorded. Staff cannot yet type a final "from" price | "From" flag, commission flag, the prices copied at booking |
| Public homepage and public menu | Customers cannot see the menu in the app | A read of switched-on items only |
| Loyalty (cards, rewards) | None | Stable add-on codes |
| Business settings (cleaning gap, contacts, commission rate) | Not editable | Nothing |
| Service photos (OPTIONAL, FEA) | No photo per service | Nothing |
| Dated promos, such as ₱50 off or ₱1 add-ons | Not supported (PRI) | Nothing |

## 4. Starting list

Every item below is in the app after this feature. "On" means it can be used by later features. Money is in pesos.

### 4.1 Massage services and packages

All five earn commission (A: D2 and NAIL name only nail items as earning none; the old app pays commission on massages). All start **on**. (SEED)

| Name | Identifier | Price | Minutes | Included add-ons | VIP Room | Sources and status |
| --- | --- | --- | --- | --- | --- | --- |
| GAIA TOUCH | `gaia-touch` | ₱499.00 | 60 | None | No | Price: P-MAS, SEED. Length: P-MAS. Agreed. P-OLD shows an older ₱449 |
| TETHYS FLOW | `tethys-flow` | ₱649.00 | 60 | Ventosa, Hot Compress | No | Price: P-MAS, SEED. Length: P-MAS. Included: D2. P-OLD shows ₱599 |
| HESTIA WARMTH | `hestia-warmth` | ₱749.00 | 90 | Ventosa, Hot Compress, Hot Stone | No | Price: SEED, PRI (old live site, 5 December 2026). Length: SEED, P-OLD. Included: D2. P-OLD shows ₱699. No April 2026 poster. Confirmed by the user, 2026-12-25 |
| AURORA BREEZE | `aurora-breeze` | ₱849.00 | 120 | Ventosa, Hot Compress, Hot Stone | **Yes** | Price: SEED, PRI (old live site). Length: SEED, P-OLD. Included and VIP: D2. P-OLD shows ₱799. No April 2026 poster. Confirmed by the user, 2026-12-25 |
| 30-Minute Back Massage | `back-massage` | ₱299.00 | 30 | None | No | Price: P-MAS, SEED, PRI. Length: P-MAS. P-FOOT, same date, shows ₱249.00. The user confirmed ₱299.00 on 2026-12-25 |

Descriptions (A: the TETHYS FLOW and HESTIA WARMTH wording comes from L4, because the old "add-on options" wording is wrong under D2):

| Name | Description |
| --- | --- |
| GAIA TOUCH | Signature Full Body Massage with Swedish, Shiatsu, and Traditional Hilot techniques. (SEED) |
| TETHYS FLOW | Signature Full Body Massage with Ventosa and Hot Compress. (L4) |
| HESTIA WARMTH | Full Body Massage with Ventosa, Hot Stone and Hot Compress for deeper body relief. (L4) |
| AURORA BREEZE | Extended Full Body Massage package with add-ons and VIP Room access. (SEED) |
| 30-Minute Back Massage | A focused 30-minute massage for the back, shoulders and neck. (SEED) |

### 4.2 Nail services

None earns commission. None uses the VIP Room or includes add-ons. All start **off**. (NAIL, D2) No descriptions exist, so they are empty. Identifiers other than `pedicure` (SEED) are proposed (A).

| Name | Identifier | Price | Minutes | Sources and status |
| --- | --- | --- | --- | --- |
| Foot spa | `foot-spa` | ₱399.00 | **Unknown** | P-FOOT, NAIL, D2. No commission is an assumption in D2 |
| Manicure | `manicure` | ₱189.00 | **Unknown** | Same |
| Pedicure | `pedicure` | ₱189.00 | 30, **unconfirmed** | Price: P-FOOT. Length: old live site only (NAIL, SEED). No commission is an assumption in D2; one past pedicure earned 20% (PRI) |
| Gel Polish Plain | `gel-polish-plain` | **From** ₱499.00 | **Unknown** | P-NAIL, NAIL |
| Soft Gel Extension Plain | `soft-gel-extension-plain` | ₱599.00 | **Unknown** | P-NAIL, NAIL |
| Removal, other's art | `removal-other-art` | ₱200.00 | **Unknown** | P-NAIL, NAIL |
| Removal, own art | `removal-own-art` | ₱150.00 | **Unknown** | P-NAIL, NAIL |

### 4.3 Add-ons

An add-on has no commission flag of its own. A paid add-on's money follows the visit's commission setting. (PRI and D2; A)

| Name | Code | Category | Price | Extra minutes | Start | Sources and status |
| --- | --- | --- | --- | --- | --- | --- |
| Ventosa | `ventosa` | Massage | ₱200.00 | 0 | On | SEED, PRI |
| Hot Compress | `hot-compress` | Massage | ₱200.00 | 0 | On | SEED, PRI |
| Hot Stone | `hot-stone` | Massage | ₱200.00 | 0 | On | SEED, PRI |
| 30-Minute Back Massage | `back-massage-30` | Massage | ₱299.00 | 30 | On | SEED, PRI. P-FOOT's ₱249 may or may not mean this one (B1) |
| VIP Room | `vip-room` | Massage | ₱200.00 | 0 | On | SEED, PRI, D2 |
| Removal, other's art | `removal-other-art-addon` | Nails | ₱200.00 | **Unknown** | Off | Price: P-NAIL, NAIL. Code proposed (A) |
| Removal, own art | `removal-own-art-addon` | Nails | ₱150.00 | **Unknown** | Off | Same |

Totals: 12 services (5 on) and 7 add-ons (5 on).

## 5. Business rules

### Fields and limits

| ID | Rule | Source |
| --- | --- | --- |
| R1 | A service has: name, identifier, category (massage or nails), description (optional), price, "price is from", length in minutes, earns commission, includes VIP Room, on or off | DATA, D2 |
| R2 | An add-on has: name, code, category, description (optional), price, extra minutes, on or off | DATA, D2 |
| R3 | Name: required, up to 255 characters, with at least one letter or digit in any script. Spaces at the ends and invisible characters are removed | DATA; the rest is A |
| R4 | Description: up to 2,000 characters | A |
| R5 | Price: required, ₱0.00 or more, at most two decimals, at most ₱99,999,999.99. Kept and shown to the centavo | DATA |
| R6 | Service length: whole minutes, 15 to 480 | FEA, DATA |
| R7 | Add-on extra time: whole minutes, 0 to 480. 0 means it adds no time and is different from empty (unknown) | FEA, DATA, SEED |
| R8 | A length may be empty only while the item is off. An item with no length cannot be switched on | D2, NAIL |

### Names, codes and what cannot change

| ID | Rule | Source |
| --- | --- | --- |
| R9 | No two services share a name, ignoring capitals. The same for add-ons. A service and an add-on may share a name, as the back massage does | A; the shared name is PRI |
| R10 | Service identifiers are unique. Add-on codes are unique and lower case | DATA |
| R11 | The app makes the identifier or code from the name when an item is added, adding a number if it is taken. It never changes, even when the name does | Add-on code fixed: FEA, DATA. The rest is A |
| R12 | Category is chosen when the item is added and never changes | A |
| R13 | Nothing is deleted. An item is switched off and can be switched on again | ROL, INV, PRI |
| R31 | A new item starts off, so it is checked before anyone can use it | A |

### Packages, categories, VIP Room, commission

| ID | Rule | Source |
| --- | --- | --- |
| R14 | A package's price includes every add-on listed on it. These are not charged again | D2 |
| R15 | An included add-on is not offered as a paid extra on that package | D2 (marked as an assumption there) |
| R16 | A service and its add-ons share a category. Massage add-ons go only with massages, nail add-ons only with nail services. Nail services have no included add-ons | NAIL, D2; no nail inclusions is A |
| R17 | Only an add-on with 0 extra minutes can be included. The package's own length covers the whole visit. All current included add-ons are 0 | A |
| R18 | While a switched-on package includes an add-on, that add-on cannot be switched off. While **any** package includes it, on or off, it cannot be given extra minutes. The message names the packages | A |
| R19 | There is one VIP Room. A service marked "includes VIP Room" always reserves it, and the VIP Room add-on is not offered with that service. AURORA BREEZE is marked | D2 |
| R20 | The VIP Room add-on is never put in an included list; the service's mark does that job. The app knows this add-on by its code, `vip-room` | A |
| R21 | Only massage services can be marked "includes VIP Room" | A |
| R22 | Massage services earn commission; nail services do not. The app sets this from the category, and the screen shows it but does not edit it | D2, NAIL; not editable is A |
| R23 | "Price is from" can be set on nail services only. Staff type the final price when finishing the visit (later feature) | NAIL; nail only is A |

### Effect on bookings (applied when booking is built)

| ID | Rule | Source |
| --- | --- | --- |
| R24 | A visit keeps the service name and price, each add-on's name, price and minutes, its end time, VIP Room use and commission setting as they were when booked. Later menu changes do not alter it | BOOK, INV, D2 |
| R25 | A visit also keeps which add-ons its package included that day | A |
| R26 | A switched-off item cannot be newly chosen. Visits already booked keep it | BOOK, FEA |

### Protection and editing

| ID | Rule | Source |
| --- | --- | --- |
| R27 | No direct table access for anyone. Changes go through server functions that check the person is signed in, verified, active and an owner or administrator | SEC, FDN |
| R28 | If someone else changed an item since it was opened, saving, switching on or switching off is refused and nothing changes | REQ |
| R29 | The starting list only adds missing items, matched by identifier or code. It never overwrites an edited item, and running it again changes nothing | SEED |
| R30 | Tables and the starting list come from hand-written migrations or a repeatable load, tried on `casa-test` first | CLAUDE.md |

## 6. Screens

One admin area called **Services**, with two lists: **Services** and **Add-ons**. A "Services" menu link appears for the owner and administrators only. (SCR, ROL) The UI/UX Designer decides the look.

**A person can:**

- See each item's name, category, description, length (or "Not set"), price (with "From" where marked) and On or Off. Services also show included add-ons, VIP Room and commission. (SCR, D2)
- Search by name and filter by on or off (SCR) and by category (A). Lists are sorted by name (SEED), 15 to a page. (SCR)
- Add or edit an item in a form. For a massage service, tick the included add-ons, choosing from massage add-ons that are on and add no time.
- Switch an item off, after confirming. The keep button names what is kept, such as "Keep service". (SCR)
- Switch an item on. If it cannot be, see why, such as "Set the length before switching this on." (D2; wording A)

| Case | What the person sees | Source |
| --- | --- | --- |
| Nothing in a list | "No services yet" or "No add-ons yet", with the add button | SCR |
| Search or filter finds nothing | "No services found" or "No add-ons found", with "Clear filters" | SCR |
| Loading fails | "We could not complete that request." and a way to try again. Not shown as an empty list | FDN; retry is A |
| A field is wrong | A message by the field. All typed values stay | SCR |
| Saved | "Service created." For other actions: "Service updated.", "Add-on created.", "Add-on updated." | SCR for the first, A for the rest |
| Someone else changed it meanwhile | "Someone else changed this item. Reload it and check before saving again." with a Reload button. Typed values stay visible until reload | REQ; wording A |
| Signed out or switched off while editing | As in FDN: nothing is saved, and the sign-in or inactive message shows | FDN |

## 7. Acceptance criteria

**Auto** = an automated test passes. **Manual** = a person checks it. Database tests use their own made-up items and leave the starting list unchanged. (CLAUDE.md)

### Starting list and tables

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| C-1 | After a first load there are exactly the 12 services in 4.1 and 4.2, with the listed name, identifier, price, length, category, "from", commission, VIP Room, description and on or off state | Auto | Section 4 |
| C-2 | There are exactly the 7 add-ons in 4.3, with the listed name, code, category, price, minutes and state | Auto | Section 4 |
| C-3 | Included add-ons are: TETHYS FLOW has two; HESTIA WARMTH and AURORA BREEZE have three; every other service has none | Auto | D2 |
| C-4 | Running the load again adds nothing and changes nothing, including an item edited or switched off since | Auto | SEED |
| C-5 | Direct read, add, change and delete on the catalogue tables are refused with no token and with a token of each of the five roles | Auto | SEC, FDN |
| C-6 | No function or screen deletes a service or add-on | Manual | ROL, INV |

### Access, checked at the server

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| C-7 | The owner and an administrator can list, add, edit, switch on and switch off services and add-ons, and set included add-ons | Auto | ROL, SEC |
| C-8 | For a receptionist, every catalogue admin request (list, add, edit, on, off, included add-ons) returns 403, no catalogue data, and changes nothing | Auto | ROL, SEC |
| C-9 | The same for a therapist | Auto | ROL, SEC |
| C-10 | The same for a customer | Auto | ROL, SEC |
| C-11 | With no token or a bad token, the same requests return 401 and change nothing | Auto | SEC, FDN |
| C-12 | An inactive or unverified administrator is refused, even with a token issued earlier | Auto | SEC, FDN |
| C-13 | Calling the database functions directly, without the website, gives the same refusals as C-8 to C-12 | Auto | SEC |
| C-14 | Opening the Services page address as receptionist, therapist or customer shows the 403 page, and their menu has no Services link | Auto | ROL, FDN |

### Field rules, checked at the server and shown on the form

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| C-15 | An empty or spaces-only name, or one of 256 characters, is refused; 255 is accepted | Auto | R3 |
| C-16 | A description of 2,001 characters is refused; empty and 2,000 are accepted | Auto | R4 |
| C-17 | An empty, negative, non-number or three-decimal price, or one above the limit, is refused. ₱0.00 and ₱649.50 are accepted and ₱649.50 reads back exactly | Auto | R5 |
| C-18 | Service length 14, 481 and 60.5 are refused; 15 and 480 are accepted | Auto | R6 |
| C-19 | Add-on minutes -1, 481 and 0.5 are refused; 0 and 480 are accepted | Auto | R7 |
| C-20 | An item with no length can be saved while off. Switching it on, or saving a switched-on item with the length cleared, is refused | Auto | R8, D2 |
| C-21 | A second service named `gaia touch`, or add-on named `VENTOSA`, is refused. A service and an add-on may share a name. Two adds at the same moment leave one | Auto | R9 |
| C-22 | A new item gets an identifier or code from its name that no other item of its kind has | Auto | R10, R11 |
| C-23 | A request that tries to change an identifier, code or category is refused or leaves them unchanged, and renaming keeps the identifier | Auto | R11, R12 |

### Packages, VIP Room, commission

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| C-24 | Adding a nail add-on to a massage service, an add-on with extra minutes, a switched-off add-on, the VIP Room add-on, or the same add-on twice is refused. A switched-off package that already includes an add-on since switched off can still be saved with it. Nail services cannot have included add-ons | Auto | R16, R17, R20; no nail inclusions is A |
| C-25 | Switching off Ventosa while a switched-on package includes it is refused, and so is giving it extra minutes while any package includes it. The message names those packages | Auto | R18 |
| C-26 | A new massage service has commission on and a new nail service off. The screen and the server offer no way to change it | Auto | R22 |
| C-27 | Marking a nail service "includes VIP Room", or a massage service "price is from", is refused | Auto | R21, R23 |

### Editing and screens

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| C-28 | Two sessions open the same item. After one saves, the other's save, switch on or switch off is refused with the message in section 6, and the first change stays. This includes included add-ons | Auto | R28 |
| C-29 | Switching off asks for confirmation; cancelling changes nothing. A switched-off item stays in the list and can be switched on again with its values unchanged | Auto | SCR, R13 |
| C-30 | Each list shows the columns in section 6. Gel Polish Plain shows "From ₱499.00", and an empty length shows "Not set" | Auto | NAIL, SCR |
| C-31 | Search by name, the on or off filter and the category filter work together; "Clear filters" shows only when one is active; 16 items give a second page | Auto | SCR |
| C-32 | Empty, no-results, load-failure and saved cases show as in section 6 | Auto | SCR, FDN |
| C-33 | A failed save keeps every typed value and marks the wrong fields | Auto | SCR |
| C-34 | The screens work on a 360 px wide phone and by keyboard only, and every field has a label | Manual | FDN (assumption A6 there) |
| C-35 | A newly added item is off until someone switches it on | Auto | R31 |
| C-36 | Switching a package on is refused while one of its included add-ons is off, and the message names them | Auto | R18, section 8 |
| C-37 | Saving a new or changed price of ₱0.00 asks first; choosing to change it saves nothing | Auto | Section 8 |
| C-38 | Reloading or closing the tab with unsaved changes brings up the browser's own warning. Links inside the app do not ask ([0004](../decisions/0004-catalogue-design.md)) | Auto | A |
| C-39 | When the answer to a save is lost, the form keeps its values and says the save could not be confirmed. Trying again never makes a second item | Auto | 0004 |

## 8. Edge cases

| Case | Expected | Source |
| --- | --- | --- |
| Every service is switched off | Allowed. Later booking offers nothing | A |
| A package is switched off and one of its add-ons then switched off | Allowed. Switching the package on again is refused until the add-on is on | R18, A |
| Back massage price changed | The service and the add-on are separate items; changing one does not change the other | PRI |
| A price of ₱0.00 | Allowed by the data model. The form asks "Save with a price of ₱0.00?" | DATA; prompt is A |
| Length that is not a multiple of 30, such as 45 | Allowed. Visits still start on the hour or half hour | FEA, BOOK |
| A very long visit, such as 480 minutes | Allowed here. Booking will refuse times that do not fit the day | BOOK |
| Double-click on Save for a new item | One item only | R9 |
| Name typed as a script or markup | Shown as plain text | A |
| Nail removal as a service and as an add-on | Two items with separate prices and lengths | NAIL |

## 9. Dependencies

- Phase 1 sign-in, roles and page shell (FDN).
- UI/UX Designer: the list and form screens, and a menu pattern now that there is more than one link ([screen spec](../design/foundation-and-sign-in.md)).
- Tech Lead: the schema changes in D2 (category, "from", commission, VIP Room, included add-ons). SEC lists `save_service` and `save_addon` but no function for the admin list; it needs a row there. Also a way to detect stale edits, and for tests to remove made-up items although the app cannot delete.
- Security Reviewer: permissions.
- Pushing migrations to `casa-test` (CLAUDE.md).

## 10. Assumptions to confirm

| # | Assumption |
| --- | --- |
| A1 | Massage services earn commission; the commission setting follows the category and cannot be edited (R22) |
| A2 | Descriptions up to 2,000 characters; names unique within each list (R4, R9) |
| A3 | Identifiers are made by the app and never change; category never changes (R11, R12). Proposed identifiers in 4.2 and 4.3 |
| A4 | Included add-ons must add no time, cannot be switched off while a switched-on package includes them, and are edited by admins (R17, R18) |
| A5 | Only massage services can include the VIP Room, only nail services can be "from", and nail services have no included add-ons (R21, R23, C-24) |
| A6 | A booked visit keeps its package's included add-ons (R25) |
| A7 | TETHYS FLOW and HESTIA WARMTH take the L4 description wording |
| A8 | The Pedicure's 30 minutes is filled in but stays off until confirmed |
| A9 | New wording and the category filter in section 6 |
| A10 | New items start off (R31) |

## 11. Open questions

### Blocks building

| # | Question | Suggested answer |
| --- | --- | --- |
| B1 | Are these today's prices: GAIA TOUCH ₱499, TETHYS FLOW ₱649, HESTIA WARMTH ₱749, AURORA BREEZE ₱849, 30-Minute Back Massage ₱299 (alone or as an extra), other massage add-ons ₱200? One April 2026 poster shows the back massage at ₱249 | Yes, with the back massage at ₱299 (the massage poster of the same day and the old site agree). **Answered 2026-12-25: yes, all of them are right** |

### Does not block building

The owner or an administrator can type these on the Services page later.

| # | Question | Suggested answer | Needed before |
| --- | --- | --- | --- |
| N1 | How many minutes for foot spa, manicure, gel polish, soft gel extension and each removal? Is the pedicure 30 minutes? | No guess. Items stay off until you give the time | Switching each on |
| N2 | When a removal is added to another nail service, does the visit get longer, and by how much? | Yes; give the minutes. 0 if it does not | Switching the removal add-ons on |
| N3 | Do foot spa, manicure and pedicure pay no commission, like the other nail services? | Yes, none | Payments |
| N4 | Does the front desk need a price list screen before booking is built? | No. They will see prices when booking | Booking |
| N5 | Is the VIP Room picture on the website the real room? (L4) | Replace it if not | Homepage |
