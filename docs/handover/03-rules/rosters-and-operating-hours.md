# Rosters and operating hours

When the spa is open, when each therapist works, and which source wins. [Booking](booking-and-availability.md) uses the result of this file. Only admins and super admins can change anything here. Therapists see their own published shifts.

**The weekly roster is the only base source of working hours.** Until the first roster is published, nobody can be booked, so publish one during setup.

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| Default hours, editable | KEEP | Drives booking and the public website |
| Dated closures and special hours | KEEP | Holidays and short days |
| Partial closures | KEEP | Staff meetings, a repair in the afternoon |
| Conflict guard on every hours or shift change | KEEP | Stops a booked customer from being stranded |
| Weekly roster with a draft and a publish step | SIMPLIFY | Keep the draft. A first version may let only one admin edit at a time |
| Last published roster repeats | KEEP | No work needed in a normal week |
| Schedule exceptions for one therapist and date | KEEP | Leave, sickness, extra hours |
| Therapist sees own published shifts | KEEP | Therapists need to know when they work |
| Copy last week's roster into the draft | SIMPLIFY | Saves retyping |
| Bulk set and bulk clear | OPTIONAL | Useful only for a larger team |

The current app also has permanent weekly hours per therapist, an older second source used until the first roster was published. The new app does not have them.

## Operating hours

### Default hours

- One opening and one closing time for every day: **1:00 PM to 11:00 PM**.
- Editable on the hour or half hour. Closing must be later than opening.
- Closing may be midnight (12:00 AM). **Closing after midnight is not supported**: 1:00 AM is refused. **ASK CLIENT** if the spa ever closes later than midnight.
- There is one default for all weekdays. Different hours on one weekday need dated rules. **ASK CLIENT** if a weekday regularly differs.

### Dated rules

| Type | Screen label | Needs times | Effect |
| --- | --- | --- | --- |
| `closed` | Closed | No | No bookings that day |
| `special_hours` | Special hours | Yes | Replaces the default hours for that day |
| `partial_closure` | Closed part of day | Yes | Cuts a block out of the day |

- Start date: today or later.
- End: same day, until a chosen date, or "until further notice" (no end date).
- Reason: required, up to 255 characters. Customers see it on closed dates.
- Times: on the hour or half hour, end after start. An end of 12:00 AM means midnight.
- Two special-hours rules may not cover the same date. Closures and partial closures may overlap anything.

### Which rule wins on a date

1. If any `closed` rule covers the date, the spa is closed. If several do, the oldest record gives the reason.
2. Otherwise a `special_hours` rule replaces the default hours. It may be longer or shorter than the default.
3. Otherwise the default hours apply.
4. Then every `partial_closure` for the date is cut out of the result.

### Ending and removing a rule

- A rule that has already started is **ended**: its last day becomes yesterday and it stays on record. Today reopens at once.
- A rule that starts today or later is **deleted**.
- Both are changes to opening hours, so the conflict guard runs. Deleting special hours can strand a booking made in the extra time.

### Conflict guard

Before any change to defaults or rules is saved:

1. Lock all therapist rows in id order, then apply the change.
2. Take every `confirmed` appointment inside the affected dates. For an open-ended rule or a default change, that is every future one.
3. Each must still fit completely inside the new opening hours.
4. If any does not, save nothing and list them: time, customer, therapist, with a link to each.

Message: "This change leaves 2 confirmed appointments outside opening hours. Move or cancel them first." There is no override button. Cancelled, completed and no-show appointments never block a change.

| Problem | Message |
| --- | --- |
| Start date in the past | "Choose today or a later date." |
| "Until" with no date | "Choose the last date." |
| End before start | "The last date cannot be before the first date." |
| Time not on a half hour | "Choose a time on the hour or half hour." |
| End not after start | "The end time must be after the start time." |
| Closing not after opening | "The closing time must be after the opening time." |
| Second special-hours rule | "Special hours are already set on some of these dates. End or remove those first." |

## When a therapist can be booked

Work this out for one therapist and one date, in this order:

1. **Base shifts.** Find the newest published roster whose week is this week or earlier.
   - Found: use that therapist's shifts for the same weekday. No shift there means a day off.
   - None: nobody can be booked on this date. Stop here, exceptions included.
2. **Add** `available` exceptions for the date. Touching or overlapping windows join into one. This can open a day off.
3. **Remove** `unavailable` exceptions. No times means the whole day. Unavailable always beats available.
4. **Remove** partial closures.
5. **Trim** to the operating hours of the date. A closed date gives nothing.

A therapist left out of the applying roster is off, even if they were in an earlier one.

A visit is allowed only if one resulting window contains all of it.

## Weekly rosters

Weeks run **Sunday to Saturday**, here and on every calendar in the app, for every role.

A week calendar shows the hours from the earliest opening to the latest closing in that week. With default hours that is 1:00 PM to 11:00 PM. If Friday has special hours from 10:00 AM, the whole week starts at 10:00 AM. Closed days do not count. If every day is closed, use the default hours.

### Live and draft

| | Live (published) | Draft |
| --- | --- | --- |
| Used by booking | Yes | No |
| Seen by therapists | Own shifts only | No |
| Created by | Publishing a draft | "Start draft", never by just looking |

- A published week applies to its own week and repeats every following week until a later week is published.
- **Start draft** copies the whole team's live shifts for that week: its own published shifts, or the ones repeating from an earlier week. If nothing was ever published, the draft starts empty. If a draft exists, nothing happens.
- **Publish** replaces the week's published shifts with the draft. The draft stays as a copy.
- An empty draft can be published. It means nobody works from that week on.
- There is no "discard draft" or "unpublish". To go back, edit or copy, then publish again.
- **Therapist view:** each therapist sees their own published shifts for the week, with their own exceptions, closures and special hours applied. Not the draft, and not other therapists.

### Shift rules

| Rule | Value |
| --- | --- |
| Boundaries | On the hour or half hour, zero seconds |
| Range | 12:00 AM to midnight of the same day. A shift cannot cross midnight |
| Length | At least 30 minutes |
| Shifts per day | Any number. Split shifts and back-to-back shifts are fine, overlaps are not |
| Date | Inside the chosen week, today or later |
| Therapist | Active account with the therapist role |
| Outside opening hours | Allowed to save, but only the part inside opening hours can be booked |

Past weeks are view-only. In the current week, days that have passed are locked and keep their shifts.

### Actions on a draft

| Action | Rule |
| --- | --- |
| Add, edit, remove one shift | Checks above |
| Bulk set hours (OPTIONAL) | Up to 15 therapists and 7 dates. Replaces only the selected cells |
| Bulk clear (OPTIONAL) | Same selection, removes shifts |
| Copy last week (SIMPLIFY) | From the last week published before this one. Shown for review first, then replaces the draft, or creates one. Locked days are kept. If no earlier week was published, the button is off |

Bulk and copy are all-or-nothing.

### Two admins at once

Each week has a revision number: 0 before a draft, 1 after "Start draft" or the first copy, plus 1 for each change and each publish. Every request sends the revision the admin saw. If it is out of date, nothing is saved: "This schedule changed in another request. Reload and review the current draft before trying again." Copy is also refused if the source week changed after the review.

### Publish check

Take every confirmed appointment that has not ended yet (including one in progress), from the start of this week to the start of the next published week, or with no limit if there is none. Include therapists removed from the draft. Each must still be covered by the draft shifts plus exceptions. If not, publishing is blocked, live hours stay as they are, and the appointments are listed: "Publishing would leave confirmed appointments outside therapist hours."

The draft screen shows the same conflicts as warnings before publishing.

| Problem | Message |
| --- | --- |
| Past week | "Past weeks are view-only. Choose the current week or a future week." |
| Past or wrong date | "Choose today or a later date within this week." |
| No draft | "Start a draft before editing or publishing this week." |
| Inactive therapist | "Choose active therapist accounts. Booking settings are managed separately." |

## Schedule exceptions

| Type | Times | Meaning |
| --- | --- | --- |
| `available` | Start and end both required | Extra hours that day |
| `unavailable` | Both, or both blank | Blocked hours, or the whole day off |

- One therapist, one date, optional reason (up to 5,000 characters). Past dates are allowed, for the record.
- Times are on the hour or half hour. The current app accepted any minute here.
- Several exceptions on one date are allowed.
- An exception cannot make a therapist bookable outside operating hours, or before the first roster is published.

## Protecting booked visits

Any change to one therapist's exceptions is refused if it would leave one of their future confirmed appointments uncovered: "Change blocked because it would conflict with a confirmed appointment. Reschedule or cancel the affected visit first."

| Other change | Blocked when |
| --- | --- |
| Deactivate a therapist's account, turn off "can be booked", or change their role | They have any future confirmed appointment |
| Remove a service from a therapist | They have a future confirmed appointment for it |
| Retire a service or add-on from the menu | Never blocked. Existing appointments keep it |

An exception change locks that therapist. Publishing and operating-hours changes lock all therapists, lowest id first. They lock nothing else. This is what stops a booking from slipping in during the change. The full lock order is in [booking](booking-and-availability.md).

## Setup and old data

- During setup, create and publish the first roster for the current week.
- When moving from the current app, load its published rosters. If it never published one, turn each therapist's old weekly hours into the shifts of one roster week, check it, and publish it.
- Old hours may be on any minute, such as 1:15 PM. Round them by hand to half hours first.

Where to look: `08-reference-source/app/Services/ScheduleWindowResolver.php`, `08-reference-source/app/Services/OperatingHoursGuard.php`, `08-reference-source/app/Services/WeeklyRoster.php`, `08-reference-source/app/Services/RosterShiftRules.php`, `08-reference-source/tests/Feature/OperatingHoursTest.php`, `08-reference-source/tests/Feature/WeeklyRosterTest.php`.

## Test cases

Default hours 1:00 PM to 11:00 PM. Therapist A gives a 60-minute service. Today is Sunday, October 4, 2026 unless stated. A roster with A working 1:00 PM to midnight every day was published for the week of September 27, 2026.

### Operating hours

| # | Given | When | Then |
| --- | --- | --- | --- |
| 1 | Default hours changed to 3:00 PM–8:00 PM | Slots for October 6 are read | First 3:00 PM, last 7:00 PM |
| 2 | Special hours October 6, 3:00–8:00 PM | Slots are read | October 6: 3:00 PM to 7:00 PM. October 7: 1:00 PM to 10:00 PM |
| 3 | Partial closure October 6, 4:00–6:00 PM | Slots are read | 3:00 PM and 6:00 PM offered. 3:30, 4:00, 5:00 and 5:30 PM not offered |
| 4 | Closure October 20 until further notice | March 1, 2027 is checked | Closed, with the same reason |
| 5 | Closure October 5 and special hours October 5 | October 5 is checked | Closed |
| 6 | Closure since October 1, no end | Admin ends it on October 4 | Last closed day is October 3. October 4 is open |
| 7 | Confirmed visit October 5, 3:00–4:00 PM | Admin closes October 5 | Refused, visit listed, nothing saved |
| 8 | Same visit | Partial closure October 5, 3:30–5:00 PM | Refused |
| 9 | Same visit | Partial closure October 5, 5:00–6:00 PM | Saved |
| 10 | Same visit | Default opening changed to 4:00 PM | Refused, opening stays 1:00 PM |
| 11 | Special hours October 9 from 10:00 AM, A on shift from 10:00 AM that day, visit booked 10:00 AM | Admin deletes the special hours | Refused |
| 12 | Cancelled visit on October 6 | Admin closes October 6 | Saved |
| 13 | Any | Closure starting October 3 | Refused, "Choose today or a later date." |
| 14 | Any | Special hours 3:15–6:00 PM | Refused, half hours only |
| 15 | Any | Default closing set to 1:00 AM | Refused |
| 16 | Open-ended special hours from October 10 | Admin adds special hours on December 24 | Refused, already set |

### Therapist hours

| # | Given | When | Then |
| --- | --- | --- | --- |
| 17 | A's shift 9:00 AM–3:00 PM | Bookable time is worked out | 1:00–3:00 PM |
| 18 | Same shift, special hours 10:00 AM–11:00 PM that day | Bookable time | 10:00 AM–3:00 PM |
| 19 | Shift 1:00–5:00 PM, `available` 5:00–8:00 PM | Bookable time | One window, 1:00–8:00 PM |
| 20 | Shift 1:00–8:00 PM, `available` 8:00–10:00 PM, `unavailable` 7:00–9:00 PM | Bookable time | 1:00–7:00 PM and 9:00–10:00 PM |
| 21 | Roster of September 27 has A on Mondays; roster for October 4 is published without A | Monday, October 5 is checked | A is off |
| 22 | Roster published for October 18 only | A's Sunday, November 1 is checked | Same shifts as Sunday, October 18 |
| 23 | Full-day `unavailable`, spa open | Month availability is read | Day is open, zero capacity |
| 24 | A has a visit tomorrow 3:00–4:00 PM | Admin adds `unavailable` 2:00–5:00 PM tomorrow | Refused, conflict |
| 25 | No roster was ever published | Month availability is read | Every open day shows zero capacity. Booking is refused |
| 26 | Same, and A has an `available` exception October 6, 1:00–5:00 PM | October 6 is checked | Still nobody can be booked |
| 27 | First roster ever is for October 11 | October 8 and October 12 are checked | October 8: nobody. October 12: rostered therapists |
| 28 | A has no Tuesday shift, `available` exception Tuesday 2:00–6:00 PM | Tuesday is checked | A can be booked 2:00–6:00 PM |
| 29 | Therapist A opens "My schedule"; a draft gives A new hours | Page is read | Published shifts only, none of Therapist B's |
| 30 | Special hours October 9 from 10:00 AM to 11:00 PM | Week calendar of October 4 opens | Sunday first, rows from 10:00 AM to 11:00 PM |

### Rosters

Today is Sunday, October 18, 2026, 12:00 noon. The last published roster is for October 11, with A on Sundays 1:00 to 6:00 PM. The draft is for October 18.

| # | Given | When | Then |
| --- | --- | --- | --- |
| 31 | Draft for October 18 at revision 1 | Two admins each add a shift, both sending revision 1 | First saved (revision 2). Second refused |
| 32 | Draft Sunday shift shortened to 1:00–2:00 PM; visit Sunday, November 1, 3:00 PM; no later roster | Publish | Blocked, November 1 visit listed |
| 33 | Same, but a roster for October 25 is already published and covers it | Publish | Allowed |
| 34 | A removed from the draft; A has a visit today 3:00 PM | Publish | Blocked. Live shifts unchanged |
| 35 | Visit 2:30–3:30 PM in progress, now 3:00 PM, shift removed in the draft | Publish | Blocked |
| 36 | Shift removed, visit 3:00–4:00 PM, `available` exception 3:00–4:00 PM | Publish | Allowed |
| 37 | Any | Shift 1:15–3:00 PM, or 2:00–2:00 PM | Refused |
| 38 | Any | Shift 4:00 PM–midnight | Saved. Bookable until 11:00 PM |
| 39 | Week of October 11 | Start draft | Refused, view-only |
| 40 | Now Wednesday, October 21, draft for this week exists | Copy last week | Sunday to Tuesday keep their shifts. Wednesday onward is replaced |
| 41 | No draft, week of October 18 | Start draft | Draft holds A's Sunday shift 1:00–6:00 PM, now dated October 18. Revision 1 |
| 42 | Nothing was ever published | Start draft | Empty draft, revision 1. Copy last week is off |
