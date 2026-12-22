# Components

Shared building blocks: size, states, keyboard behaviour and motion. Colours and radii are in [brand](brand.md).

## Accessibility baseline

- WCAG AA: 4.5:1 for normal text, 3:1 for large text and control edges.
- Every control has a visible label or accessible name.
- Focus ring: 3 px Brass outline, 3 px offset.
- "Skip to main content" link on every page.
- Targets 44 x 44 px minimum.
- Meaning is never colour alone.
- Minimum page width 320 px.

## Buttons

Pill, height 44 px minimum, 0.875rem bold, padding about 11 x 22 px (9 x 18 in workspaces).

| Variant | Rest | Hover |
| --- | --- | --- |
| Primary | Palm fill, white text, shadow | Palm dark |
| Secondary | Paper fill, hairline border, Cacao text | Sand fill |
| Danger | `#A92D23`, white text | `#842018` |
| Icon | 44 px circle | Tint |

All: hover lifts 1 px, press moves down 1 px, disabled 56% opacity. A disabled action explains why next to it (for example "Available once the visit starts.").

## Inputs

- Height 44 px, radius 12 px, hairline border.
- Focus: Palm border, 4 px soft Palm ring, white fill.
- Label above, bold. Error text in danger colour below the field.
- Password fields have a show/hide button (announces pressed state).
- Search fields have a magnifier icon; Enter submits.

## Cards

| Type | Notes |
| --- | --- |
| Standard | Paper, hairline border, 20 px radius, soft shadow |
| Metric | 3 px tone top border; label, big value, short note; 2 columns below 640 px |
| Stat strip | One row of small figures with 1 px dividers, minimum 8rem each |
| Empty state | Dashed border, round leaf icon, title, one sentence, optional action |

## Tables

- Wrapper radius 16 px, sand-tinted header, row hover sand, cell padding about 10-14 px.
- Scrolls sideways inside its own region; the region is keyboard focusable and labelled.
- Sortable headers show up, down or both arrows; clicking toggles direction.
- Customer-facing history uses cards, not tables.

## Filters and toolbar

- Title, record count chip, "Clear filters" chip (only when active), then fields.
- Below 1024 px: a full-width **Filters** button with a count badge; it reports expanded or collapsed.
- Section tabs: pill container, 44 px tabs, active tab Palm fill with white text, marked as current page.

## Modal dialog

- Centred, 45% charcoal backdrop with blur. Widths from small (24rem) to 6xl (72rem).
- Layout: title bar with close button, scrolling body, sticky footer with actions on the right. On phones the footer stacks with the main action on top.
- Only one dialog at a time. Focus is trapped (Tab and Shift+Tab), page scroll locked, Escape and backdrop close, focus returns to the opener.
- Booking dialog: at most 70rem wide and 90% of screen height, with a 3-pill step bar.

## Slide-over panel

- Right side, width up to 58rem (full width at 640 px and below). Form and preview variants are centred, at most 48rem (forms) or 70rem (preview).
- Loading text while fetching. Same focus, Escape and return behaviour as dialogs.
- Every panel form also works as its own full page.

## Toasts

- Top centre, Paper card with a round success (check) or error (!) badge, text and close button.
- Success 6 s, error 8 s. Timer pauses on hover or keyboard focus.
- Success is announced politely; errors as alerts.

## Top bar and drawer

- Top bar: 64 px, frosted, sticky. Holds menu button, logo (link to the public site), notification bell with count ("99+" cap), and avatar menu (role, name, email, My profile, Team page, Settings, User accounts, System issues, Log out, as permitted).
- The bar slides away when scrolling down and returns on any scroll up, near the top, on keyboard focus, or while its menu or drawer is open.
- Drawer: left, width min(18rem, 86% of screen), Palm dark, cream links with round icon chips, active link with a brass tint and 3 px brass indicator. Bottom link to the public site. Focus goes to the current link, stays inside, returns to the menu button. Escape, backdrop or choosing a link closes it.
- Customer phones: bottom dock with 3 items (My appointments, My feedback, My profile), 28 px radius. Below 360 px labels are hidden visually but stay readable to screen readers.

## Badges and avatars

- Badge: pill, uppercase, bold. Tones success (check icon), warning (! icon), danger (x icon), info, dark, neutral.
- Avatar: 44 px circle, photo or initials on Palm. Brass dot when there are unresolved system issues.

## Star rating

- Input: five stars on 44 px targets, built as a radio group, nothing selected by default, hint "Select 1 to 5 stars."
- Display: filled brass and empty border-coloured stars, read as "N out of 5 stars". No rating shows a dash.

## Pagination

- "Showing 1-15 of 44" plus controls, 44 px pills; current page Palm fill.
- Wide screens: previous, numbers, next. Phones: Previous, "Page X of Y", Next.
- Disabled ends are greyed and announced as disabled. Hidden entirely when there are no records.

## Calendars

| Calendar | Behaviour |
| --- | --- |
| Customer month | Sunday first; up to two badges per day (status and start time) plus a link to more; arrow keys move between dates; loading error offers Retry |
| Booking date picker | Sunday first; open days tinted and labelled "Open", selected day Palm; closed days disabled with a reason |
| Staff week | Sunday first; time column from the earliest opening to the latest closing in the week shown, 44 px per half hour, side-by-side lanes for overlaps; scrolls inside; below 1024 px becomes a pick-a-day list; arrow keys move the day, Home and End jump to week edges |

Availability shading: available tint, exception brass, unavailable diagonal cacao stripes, closures cacao blocks. Load failure: "The schedule could not be loaded. Try refreshing this week."

## Other

- Export menu: CSV, Excel, PDF, Print, each with a one-line hint; closes on Escape or outside click.
- Page loading: a thin brass/palm bar at the top and a "Loading" pill, shown after a short delay.

## Live refresh

While the page is visible, open lists, calendars and the unread badge refresh every 30 seconds. A refresh never moves focus or clears typed input.

## Motion

| Token | Value |
| --- | --- |
| Easing | cubic-bezier(.2,.7,.2,1) |
| Fast / normal / slow | 160 / 200 / 220 ms |
| Rise distance | 6 px |
| Stagger | 30 ms, capped at the fourth item |

- Pages fade in. Summary figures rise in one after another.
- Dialogs enter in 200 ms and leave in 160 ms with a small rise. Drawer slides and fades.
- Animate only opacity and position; content must end fully visible and never wait for animation.
- **Reduced motion:** when the user asks for it, all animation and transitions are effectively off and smooth scrolling is off. Homepage scroll reveals run only when motion is allowed.

Where to look: `08-reference-source/resources/css/app.css`, `08-reference-source/resources/views/components`, `08-reference-source/resources/js`.
