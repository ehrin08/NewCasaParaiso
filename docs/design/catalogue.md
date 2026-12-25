# Screen spec: Services and add-ons (admin)

- **Status:** Approved by the user on 2026-12-25, including the wording marked (P).
- **Date:** 2026-12-25
- **Requirements:** [catalogue](../requirements/catalogue.md). "C-n" and "R-n" refer to it.
- **Builds on:** [foundation and sign-in spec](foundation-and-sign-in.md), "FDN" below. Tokens, parts, form rules, staff shell and error pages are reused and not repeated here.
- **Also used:** handover [screens](../handover/02-product/screens.md), [components](../handover/05-design/components.md), [page layouts](../handover/05-design/page-layouts.md).
- **(P)** marks wording proposed here. Unmarked quotes come from the requirements or FDN. `{braces}` is filled in by the app.
- **Look:** plain staff look (FDN 1.1). No movement beyond button feedback, including dialogs. No `style` attributes, inline scripts or outside assets.

## 1. Menu (owner and administrators)

Two links: "Today", then "Services". Other roles keep one link (C-14).

| Width | Layout |
| --- | --- |
| Below 768 px | Third row of the top bar, as now: both links side by side, 4 px gap, each at least 44 px high |
| 768 px and up | In the one-row bar after the business name, as now |

- `nav aria-label="Main"`. The current link has the `palm-tint` background and `aria-current="page"`.
- "Services" is current on every address under `/admin/services`, including add-ons and forms.
- "Today" must match `/admin` only (`end` on the `NavLink`), or it stays current on the Services pages.

**Later, up to about eight links. Do not build now.**

| Links | Below 768 px | 768 px and up |
| --- | --- | --- |
| 1 or 2 | Visible row | In the bar |
| 3 or more | A secondary button "Menu" with `aria-expanded`. It opens the links as a stacked list under the bar, pushing the page down (no overlay, no focus trap). Choosing a link or pressing Escape closes it | A row of their own under the bar, wrapping if needed |

## 2. Pages, addresses, titles

| Screen | Address | `{Page}` in the browser title | `h1` |
| --- | --- | --- | --- |
| Services list | `/admin/services` | "Services" | "Services" |
| Add a service | `/admin/services/new` | "Add a service" (P) | same |
| Edit a service | `/admin/services/edit/{identifier}` | "Edit {name}" (P) | same |
| Add-ons list | `/admin/services/add-ons` | "Add-ons" | "Add-ons" |
| Add an add-on | `/admin/services/add-ons/new` | "Add an add-on" (P) | same |
| Edit an add-on | `/admin/services/add-ons/edit/{code}` | "Edit {name}" (P) | same |

- `edit/` keeps an item whose identifier is "new" or "add-ons" from colliding with these addresses.
- While an edit page loads, title and `h1` are "Edit service" or "Edit add-on" (P).
- Unknown identifier or code: 404 page. Wrong role: 403 page. Signed out: 401 page (FDN 5.8). No item data shows before the server's answer.
- Filters and page live in the list address: `?search=&status=on|off&category=massage|nails&page=2`. Defaults are left out. Changing them **replaces** the history entry and must not remount the page or steal focus. Values that are not valid are ignored.

**Forms are full pages, not panels.** The service form is long, a phone would show a panel full width anyway, Back and reload work, and no new focus-trapping part is needed. The handover also requires every panel form to work as a page.

## 3. Lists

### 3.1 Order on the page

1. Section switch: `nav aria-label="Catalogue"` (P) with links "Services" and "Add-ons". Pill tabs 44 px high; current one is `palm` with white text and `aria-current="page"`.
2. `h1`, then primary button-style link "Add service" or "Add add-on" (P). Right of the `h1` from 768 px; full width below it on phones.
3. Filters.
4. Count line, `role="status"`: "Showing 1 to 12 of 12 services" (P) ("add-ons" likewise; "Showing 1 to 1 of 1 service").
5. Table or cards.
6. Paging.

### 3.2 Filters

| Label | Control | Options |
| --- | --- | --- |
| "Search by name" (P) | `type="search"` | |
| "Status" (P) | select | "All", "On", "Off" |
| "Category" (P) | select | "All", "Massage", "Nails" |

- All three are always visible. No "Filters" toggle (the handover uses one below 1024 px; three controls do not need it). One row from 768 px. Below that, search on its own row and the two selects side by side; they stack below 360 px.
- Apply as the person goes: search 300 ms after typing stops, ignoring capitals and end spaces; selects at once. No submit button. Enter in search applies at once.
- Filters work together (C-31) and reset to page 1.
- "Clear filters" (small secondary button) shows only when one is active. It resets all three and moves focus to the search box.
- Switching between Services and Add-ons starts with no filters.

### 3.3 Sorting and paging

Sorted by name, A to Z, ignoring capitals. No sortable headers. 15 per page. Paging shows only with more than 15 results: "Previous", "Page {n} of {m}" (P), "Next", as small secondary buttons; the unavailable end uses `aria-disabled="true"`. After paging, focus the count line. A page number beyond the last shows the last page.

### 3.4 What a row shows (C-30)

| Field | Services | Add-ons | Display |
| --- | --- | --- | --- |
| Name and description | "Service" column | "Add-on" column | Name bold. Description below, `muted`, cut to 2 lines by CSS (full text is in the form). No description: nothing |
| Category | yes | yes | "Massage" or "Nails" |
| Length / Extra time | "Length" | "Extra time" (P) | "60 minutes". Empty: "Not set". Add-on 0: "No extra time" (P) |
| Price | yes | yes | "₱499.00", "₱1,499.00", "From ₱499.00" |
| Includes | yes | no | Included add-on names, comma separated, A to Z; then "VIP Room" on its own line if marked. Neither: "None" (P) |
| Commission | yes | no | "Yes" or "No" |
| Status | yes | yes | Badge with the word "On" (`success-text` on `success-bg`) or "Off" (`muted`, 1 px `field-edge` border) |
| Actions (P) | yes | yes | "Edit" link; "Switch off" or "Switch on" (P) button. Both small secondary style |

Each action's accessible name adds the item name after the visible word: "Edit GAIA TOUCH", "Switch off GAIA TOUCH" (visually hidden text). The VIP Room add-on is an ordinary row.

### 3.5 Table (1024 px and up)

White surface, 18 px radius, 1 px `border` rows, cell padding 12 px, body 16 px, headers bold on `bg`. A real `<table>` with `<th scope="col">`, a visually hidden `<caption>` ("Services" / "Add-ons"), and the name cell as `<th scope="row">`. Price and length do not wrap; other cells do. Actions may stack. Rows are not clickable.

### 3.6 Cards (below 1024 px)

A `<ul>`, one white card (18 px radius) per item, 12 px apart. Render the table **or** the cards, never both. Order inside: name (`h2`, 17 px bold) with badge at the right; price and length on one line, wrapping; "Category: {x}"; description; "Includes: {x}"; "Commission: {Yes or No}"; "Edit" and "Switch off"/"Switch on" side by side.

### 3.7 States

| State | Behaviour |
| --- | --- |
| Loading (first) | Shell, section switch and `h1`; loading pill after 300 ms. No filters, rows or empty text yet. Later filter changes keep the old rows until the new ones arrive |
| Empty (no items at all) | Empty state: "No services yet" / "No add-ons yet", sentence "Add the first one." (P), the add button. No filters or count |
| No results | Filters stay. Empty state: "No services found" / "No add-ons found", sentence "Try another search or filter." (P), button "Clear filters" (the one by the filters is then hidden, so there is one only) |
| Load failure | When only the catalogue fails to load (with no connection at all, the usual 503 page shows instead): error alert "We could not complete that request." then "Reference code: {code}" (or, offline, "Check your connection, then try again."), and button "Try again" (P). Never the empty state. Request limit: FDN 2.2 text |
| Saved | Toast (section 6) |

## 4. Forms

One column, max 36rem, left aligned, `.stack` spacing, on the page background. FDN 2.1 applies to every field (no `maxlength`, check on blur and submit, focus first wrong field). Above the `h1`: link "Back to services" / "Back to add-ons" (P). Below the fields: primary "Save" (P), pending "Saving..." (P), and secondary "Cancel"; side by side, stacked with Save first below 480 px. Edit pages show "Status: On" or "Status: Off" (P) under the `h1`, with "Switch it on or off from the list." (P). Required is the default; optional labels say "(optional)".

### 4.1 Service form, in order

| # | Label | Control | Help | Shown |
| --- | --- | --- | --- | --- |
| 1 | "Category" (P) | Radio group (`fieldset`, `legend`): "Massage", "Nails". No default | "This cannot be changed later." (P) | Add. On edit it is plain text |
| 2 | "Name" | text, `autocomplete="off"` | | Always |
| 3 | "Description (optional)" (P) | `textarea`, 4 rows, resizes down only | | Always |
| 4 | "Price in pesos" (P) | text, `inputmode="decimal"`, "₱" shown inside at the left (`aria-hidden`) | "For example 649 or 649.50." (P) | Always |
| 5 | "Price is from" (P) | checkbox | "Staff type the final price when the visit is finished." (P) | Nails |
| 6 | "Length in minutes" (P) | text, `inputmode="numeric"` | "15 to 480. Leave empty only while the service is off." (P) | Always |
| 7 | "Included add-ons" (P) | `fieldset` of checkboxes | "Included in the price. They add no time." (P) | Massage |
| 8 | "Includes VIP Room" (P) | checkbox | "Reserves the VIP Room. The VIP Room add-on is not offered with this service." (P) | Massage |
| 9 | "Commission" (P) | Plain text: "Earns commission. All massage services do." or "No commission. Nail services earn none." (P) | | Once a category is known |

Before a category is chosen on Add, fields 5 and 7 to 9 are hidden. Changing category clears them.

**Included add-ons (7).** One checkbox per massage add-on that is on and has 0 extra minutes, except VIP Room, A to Z. Label: "{name} ({price})". Each row at least 44 px. None available: "No add-ons can be included yet." (P). An add-on already included but now switched off stays listed, ticked, labelled "{name} (switched off)" (P), so it can be seen and unticked (see gap 2).

### 4.2 Add-on form, in order

Category (as above), Name, Description, Price in pesos (as above), then:

| Label | Control | Help |
| --- | --- | --- |
| "Extra minutes" (P) | text, `inputmode="numeric"` | "0 to 480. Use 0 if it adds no time. Leave empty only while the add-on is off." (P) |

On the VIP Room add-on only, a line under the `h1`: "Not offered with services that include the VIP Room." (P)

### 4.3 Peso and minutes input

- **Peso:** remove spaces at the ends and a leading "₱". Commas are accepted only as correct thousands separators ("1,499.50"); "649,50" is wrong. Do not reformat while typing. A loaded price shows as "499.00", without commas. Send centavos exactly, with no floating-point rounding (C-17).
- **Minutes:** digits only, remove end spaces. Never round "60.5".
- Do not use `type="number"`: it changes values on scroll and hides bad input.

### 4.4 Messages

| Field | Condition | Message (P) |
| --- | --- | --- |
| Category | None chosen | "Choose a category." |
| Name | Empty or spaces | "Enter a name." |
| Name | Over 255 | "Use 255 characters or fewer." |
| Name | Taken (server) | "Another service already has this name." / "Another add-on already has this name." |
| Description | Over 2,000 | "Use 2,000 characters or fewer." |
| Price | Empty | "Enter a price." |
| Price | Not a number | "Enter the price in pesos, such as 649 or 649.50." |
| Price | Below 0 | "The price cannot be below ₱0.00." |
| Price | Over two decimals | "Use no more than two decimal places." |
| Price | Too high | "Use ₱99,999,999.99 or less." |
| Length | Not whole digits | "Enter whole minutes, such as 45." |
| Length | Outside 15 to 480 | "Enter 15 to 480 minutes." |
| Length | Empty on a switched-on service | "Enter the length. A switched-on service needs one." |
| Extra minutes | Not whole digits | "Enter whole minutes, such as 30." |
| Extra minutes | Outside 0 to 480 | "Enter 0 to 480 minutes." |
| Extra minutes | Empty on a switched-on add-on | "Enter the extra minutes. Use 0 if it adds no time." |
| Extra minutes | Above 0 while a switched-on package includes it (server) | "Keep this at 0. It is included in: {package names}." |
| Included add-ons | A ticked add-on can no longer be included (server) | "{name} can no longer be included. Untick it and save again." Keep it listed until unticked |

A server field refusal shows under its field and moves focus there (C-33). Every typed value and tick stays.

### 4.5 Form states

| State | Behaviour |
| --- | --- |
| Loading (edit; add needs the add-on list) | Back link and `h1`, loading pill. No empty fields |
| Load failure | As 3.7, with the back link |
| Empty (add) | Blank fields, nothing ticked |
| Price ₱0.00, new or changed | Dialog "Save with a price of ₱0.00?" with "Save at ₱0.00" and "Change price" (P). Focus starts on "Change price", which returns focus to the price |
| Saving | Pending button; further presses do nothing (one item only) |
| Saved, edit | Back to the list with its filters and page. Toast. Focus that row's "Edit", or the `h1` if the row no longer shows |
| Saved, add | **New items start off.** Go to the list searched for the new name (`?search={name}`), so it can be switched on. Toast. Focus its "Edit" |
| Save failed | FDN 2.2 alert above the first field, values kept |
| Answer lost | Alert "We could not confirm that this was saved. Check your connection, then try again." (P). Values kept. Nothing repeats by itself |
| Stale (C-28) | Error alert "Someone else changed this item. Reload it and check before saving again." with button "Reload" and the line "Reloading replaces what you typed." (P). Values stay visible; "Save" is `aria-disabled`. "Reload" fetches the item, fills the form and focuses the `h1` |

## 5. Switch on and switch off

Buttons are on the list rows and cards only, so there is one way to do it and an unsaved form is never in the way. All dialogs use native `<dialog>` with `showModal()`: max 28rem, white, 18 px radius, 24 px padding, plain 45% dark backdrop, no blur or animation. Title is an `h2` named by `aria-labelledby`; message by `aria-describedby`. Escape and the cancel button close it and return focus to the opener. Buttons stack with the main one on top below 480 px. One dialog at a time.

**Switch off** (confirmation, C-29). Initial focus on "Keep".

| Part | Text |
| --- | --- |
| Title | "Switch off {name}?" (P) |
| Message | "It cannot be chosen for new visits. Visits already booked keep it. You can switch it on again." (P) |
| Buttons | "Switch off" (primary, pending "Switching off..." (P)); "Keep service" or "Keep add-on" |

**Switch on:** no confirmation, because it is easy to undo. The button shows "Switching on..." (P).

**After success:** close, toast "Service updated." or "Add-on updated.", badge and button label change, focus stays on that button. If a status filter now hides the row, focus the count line.

**Refused.** The same dialog (opened, or its content replaced). Announce with `role="alert"` on the message. Focus the first button.

| Case | Title (P) | Message | Buttons (P) |
| --- | --- | --- | --- |
| Switch on a service with no length | "{name} cannot be switched on" | "Set the length before switching this on." | "Set the length" (edit page, focus on Length); "Close" |
| Switch on an add-on with no extra minutes | same | "Set the extra minutes before switching this on." (P) | "Set the minutes"; "Close" |
| Switch on a package with a switched-off included add-on | same | "Switch on {add-on names} first, or remove it from this service." (P) | "Edit service"; "Close" |
| Switch off an add-on in a switched-on package (C-25) | "{name} cannot be switched off" | "It is included in: {package names}. Remove it from them, or switch them off, first." (P) | "Go to services"; "Close" |
| Stale | "{name} was not changed" | "Someone else changed this item. Reload it and check before saving again." | "Reload" (reloads the list, focus that row); "Close" |
| Answer lost (no connection, or no answer in time) | "{name}" | "We could not confirm that {name} was changed. Check your connection, then try again." | "Try again"; "Close" |
| Other failure the server answered | "{name} was not changed" | FDN 2.2 text | "Try again"; "Close" |

## 6. Saved, signed out, leaving

**Toasts** (FDN, announced politely): "Service created.", "Service updated.", "Add-on created.", "Add-on updated."

**Signed out, switched off or role changed meanwhile.** As FDN section 6: nothing is saved. Idle or ended session: Sign in with its notice. Account off: inactive notice. Role changed: 403 page. Another tab signing out moves this one too. Typed values are dropped, and no prompt may block this. After signing in, the person goes to their home page.

**Unsaved changes.** "Changed" means a field or tick differs from what was loaded (or from blank). Returning to the old value counts as unchanged.

- Links inside the app, "Cancel" and Back leave at once, without asking. Blocking them would mean changing the router under the finished sign-in ([0004](../decisions/0004-catalogue-design.md)). Reconsider with booking.
- Reload or closing the tab: the browser's own prompt (`beforeunload`); its words cannot be set.
- No prompt after a successful save or when nothing changed.

## 7. Keyboard, focus, screen readers, widths

- Page change: title set, focus on the `h1` (FDN 3.4), except where 4.5 and 5 say otherwise.
- Tab order: skip link, top bar, section switch, add button, filters, rows (Edit, then switch), paging. Forms follow 4.1. No keyboard shortcuts, no positive `tabindex`.
- Radios use arrow keys; Space ticks; Enter submits, except in the textarea.
- Only the count line, toasts, alerts and dialog refusals announce themselves.
- Contrast: FDN pairs only. Badges and states always carry a word. Targets at least 44 x 44 px; focus ring as FDN.
- 320 to 1023 px: cards, one column. 1024 to 1280 px: table, within the existing 1320 px page width. No sideways page scrolling at any width (C-34).
- 200% zoom on a 1280 px screen gives 640 px: cards and the phone menu layout. Long names wrap; badges and buttons wrap under them.

## 8. Parts

| Reused | New |
| --- | --- |
| `SignedInShell` (add the second link), `SkipLink`, `useTitle`, `.page` | Section switch |
| `Button`, button-style link (`buttonClass`) | Table and item card |
| `TextField` for name, price, minutes (price needs a leading "₱") | Textarea, select, checkbox, radio group (same label, help and error pattern as `TextField`) |
| `useFields`, `press` rules (extend for textarea, radios, checkboxes) | Dialog |
| `FormAlert`, toast, `LoadingPill`, `EmptyState` (needs room for a button), `ReferenceCode` | Status badge, pager, visually hidden class |
| Error pages 401, 403, 404 | Unsaved-changes guard |

## 9. Wireframes

List, phone:

```
Casa Paraiso Body and Wellness Spa
Ana Reyes / Owner              [Sign out]
 Today   [Services]
---------------------------------------
 [Services]  Add-ons
 Services
 [            Add service            ]
 Search by name [____________________]
 Status [All v]       Category [All v]
 Showing 1 to 12 of 12 services
 +-----------------------------------+
 | AURORA BREEZE                (On) |
 | ₱849.00 · 120 minutes             |
 | Category: Massage                 |
 | Extended Full Body Massage...     |
 | Includes: Hot Compress, Hot       |
 |   Stone, Ventosa, VIP Room        |
 | Commission: Yes                   |
 | [ Edit ]  [ Switch off ]          |
 +-----------------------------------+
```

List, desktop:

```
Casa Paraiso...   Today  [Services]                         Ana Reyes (Owner) [Sign out]
----------------------------------------------------------------------------------------
[Services] Add-ons
Services                                                                  [Add service]
Search by name [______________]   Status [All v]   Category [All v]   [Clear filters]
Showing 1 to 12 of 12 services
 Service          Category  Length       Price      Includes     Commission Status Actions
 AURORA BREEZE    Massage   120 minutes  ₱849.00    Hot Compr... Yes        (On)   Edit  Switch off
  Extended Full...                                  VIP Room
 Foot spa         Nails     Not set      ₱399.00    None         No         (Off)  Edit  Switch on
                                      [Previous]  Page 1 of 1  [Next]   (only over 15)
```

Form, phone and desktop (same single column, max 36rem; on desktop it sits at the left of the page under the one-row bar):

```
 < Back to services
 Edit AURORA BREEZE
 Status: On. Switch it on or off from the list.
 Category: Massage
 Name                [______________________]
 Description (opt.)  [                      ]
 Price in pesos      [₱ 849.00______________]
 Length in minutes   [120___________________]
 Included add-ons    [x] Hot Compress (₱200.00)
                     [x] Hot Stone (₱200.00)
                     [x] Ventosa (₱200.00)
 [x] Includes VIP Room
 Commission: Earns commission. All massage services do.
 [ Save ] [ Cancel ]
```

## 10. Acceptance criteria to sections

| C | Where |
| --- | --- |
| C-1 to C-3 | No screen. Display rules in 3.4 |
| C-4, C-5 | No screen |
| C-6 | No delete control anywhere (3.4, 4) |
| C-7 | 3, 4, 5 |
| C-8 to C-13 | Server. Screen results in 2 and 6 |
| C-14 | 1, 2 |
| C-15 to C-19 | 4.3, 4.4 |
| C-20 | 4.4, 5 |
| C-21 | 4.4, 4.5 |
| C-22 | No screen (identifier used in 2) |
| C-23 | 4.1 (category read only; identifier not shown) |
| C-24 | 4.1, 4.4 |
| C-25 | 4.4, 5 |
| C-26 | 4.1 row 9 |
| C-27 | 4.1 rows 5 and 8 |
| C-28 | 4.5, 5 |
| C-29 | 5 |
| C-30 | 3.4 to 3.6 |
| C-31 | 3.2, 3.3 |
| C-32 | 3.7, 4.5, 6 |
| C-33 | 4.4, 4.5 |
| C-34 | 1, 3, 7 |

## 11. Gaps

All settled on 2026-12-25 in the [requirements](../requirements/catalogue.md) and [0004](../decisions/0004-catalogue-design.md), except whether new items start off, which the owner approves with the plan.
