# Page layouts

How the main page types are arranged and how they change with screen width. See [screenshots](screenshots/README.md).

## Public homepage

One continuous scroll. Content width up to 90rem.

| # | Section | Layout |
| --- | --- | --- |
| 0 | Header | Fixed, 5rem (4.5rem on phones), frosted, hides on scroll down. Logo, links (About, Treatments, How it works, Visit & contact), Log in. Links collapse into a menu at 1023 px and below |
| 1 | Hero | Two columns (about 47/53). Left: kicker "Welcome to Casa Paraiso", h1 "Reserve your spot. You deserve this.", "A calm space to slow down, unwind, and feel cared for.", Book an appointment, Explore treatments, "Log in to book your visit." Right: lobby photo with a large arched top-left corner, at least 34rem tall. Faint palm linework |
| 2 | Facts strip | Pill with three parts: open days, hours, "Treatments from" lowest price. Stacks on phones |
| 3 | About | Only if history or team exists. "A place to pause." History left; team chart right (Owner, Leadership, Team; leaf-shaped portraits, largest for the owner; tap opens a dialog with name, title, bio). Without a team: a towel photo |
| 4 | Treatments | "Find your moment of rest." Centred cards: 4 per row, 2 at 1023 px and below, 1 at 639 px and below. Photo 16:9, name, description, duration, price pill. Then one centred booking button |
| 5 | How it works | Treatment room photo left; three numbered steps right: Choose your treatment, Your visit is confirmed, Keep everything in one place |
| 6 | Add-ons | "A little extra comfort." / "Coordinate with our spa team." Sand background; 5 columns, 3 at 1023 px and below, 2 at 639 px and below. Only when active add-ons exist |
| 7 | Visit & contact | Dark green card, two columns: hours, address, landmark, Message us, Visit Facebook, Get directions; lobby photo |
| 8 | Footer | Logo, section links, copyright. Centred and stacked below 1024 px |

Images below the hero load lazily. Anchor links clear the fixed header.

## Sign-in pages

- 1024 px and up: split. Left: full-height towel photo with dark fade, logo card, "Tropical wellness sanctuary", "Your calm place, before you arrive.", one paragraph, pills Bookings, Wellness care, Open daily. Right: form card, max 28rem.
- Below 1024 px: short photo banner with logo above the card.

## Workspace shell

1. Sticky top bar (64 px).
2. Page header band: small label, serif title, one-line subtitle, main action on the right.
3. Section tabs when pages are grouped:

| Role | Group | Tabs |
| --- | --- | --- |
| Admin | Payments | Payments, Commissions, Gift vouchers |
| Admin | Customers | Customers, Memberships, Membership tiers |
| Admin | Insights | Reports, Feedback, Customer rewards |
| Receptionist | Payments | Payments, Gift vouchers |
| Receptionist | Customers | Customers, Memberships |
| Therapist | Payments | Payments, My commissions |

4. Content, max 90rem, side padding 16-24 px.

Drawer menu:

| Role | Items |
| --- | --- |
| Admin | Today, Appointments, Customers; Therapists, Services, Payments, Attendance, Insights |
| Receptionist | Today, Appointments, Customers, Payments, Staff attendance |
| Therapist | Today, My appointments, My attendance; Customers, Payments, Feedback |
| Customer | My appointments, My feedback |

Account menu (top right) holds My profile, Team page, Settings, User accounts and System issues as permitted.

## List and detail pages

- Order: header, tabs, summary cards, filter panel, table or cards, pagination.
- With a side panel, from 1280 px; below that the panel moves under the list.

| Page | Split |
| --- | --- |
| Therapists | 57 / 43 |
| Commissions, appointment detail | 63 / 37 |
| User accounts | 65 / 35 |
| Notifications | 62 / 38 |
| Attendance | about 2 : 1 |
| Customer rewards | 68 / 32 |

Weeks start on Sunday in every calendar. Money is shown with ₱.

## Dashboards

| Role | Layout |
| --- | --- |
| Admin | 4 metric cards; attention strip; upcoming table beside latest feedback and quick actions; 7-day bar chart |
| Receptionist | 4 metric cards; booking queue list |
| Therapist | 3 metric cards; commission strip; today's appointments beside a short dark note card |
| Customer | 3 status cards; month calendar beside next-visit and feedback cards (side by side at 52rem content width; stacked below; status cards stack below 640 px) |

Admin metrics: 2 columns on small screens, 1 below 360 px.

## Reports

Filter bar, metric cards, revenue bars beside two doughnuts, top services beside the customer-group table, then record tabs with search, export and pagination. Charts must show numbers and legends as text, so they work without hover.

## Booking wizard

| Part | Content |
| --- | --- |
| Header | Title, close |
| Steps | 1 Treatment details, 2 Date and time, 3 Review and save |
| Body | Step 1: treatment cards, 2 columns from 768 px. Step 2: calendar left; start time and therapist right. Step 3: summary card and notes |
| Footer | Booking total left; Cancel, Back, Next or Confirm booking right. Always visible |

Columns stack on small screens. Values survive going back. After a failed save, open the first step with an error.

## Breakpoints

| Width | Change |
| --- | --- |
| 1280 px and up | List/detail splits |
| 1024 px | Desktop filters and homepage nav; below it: filter toggle, mobile nav, customer dock, day agenda instead of week grid |
| 768 px | Homepage split sections and booking columns stack below this |
| 640 px | Metric and status cards stack; panel goes full width; compact pagination |
| 480 px and 360 px | Small-phone tightening; dock labels hidden at 360 px |

Where to look: `08-reference-source/resources/views/welcome.blade.php`, `08-reference-source/resources/views/layouts`.
