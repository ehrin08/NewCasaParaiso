# Opening hours and therapist schedules

- **Status:** Part 1 approved by the user on 2026-12-26. Parts 2 to 5 are outlines and need their own approval.
- **Answers from the user, 2026-12-26:** build hours first, then staff accounts. The spa opens at 1:00 PM every day, with other times on some holidays and occasions, which the manager announces: enter those as special hours or closures. The cleaning gap starts at 15 minutes. Every change to the usual hours or the gap is recorded, with who and when. The manager needs an Administrator account for this, which part 2 brings.
- **Date:** 2026-12-26
- **Phase:** the rest of handover phase 3. Booking (phase 4) depends on it.

## 0. Recommendation: split it into five parts

This is too big for one feature. Build in this order.

| Order | Part | What the spa gets from it alone | Needed for booking | Written here |
| --- | --- | --- | --- | --- |
| 1 | **Opening hours and closures** (with the cleaning gap) | One place for usual hours, holidays and short days | Yes | In full |
| 2 | **Staff accounts and invitations** (deferred from [foundation](foundation-and-sign-in.md), section 3) | Real staff can sign in. The owner can change roles and switch accounts off | Yes, part 3 needs it | Outline only, own document |
| 3 | **Therapist profiles and services** | A record of who does which treatment | Yes | Outline |
| 4 | **Weekly roster (draft, publish) and "My shifts"** | The team's working week, which each therapist can see | Yes. With no published roster nobody can be booked | Outline |
| 5 | **Leave and extra hours** (dated exceptions) | Sickness, leave and extra shifts without rewriting the roster | Before real customers book | Outline |

**Staff accounts come before the therapist work, not with this feature.** Opening hours need no staff accounts. Parts 3 to 5 do: there is no way in the app to create a real therapist, so they could only be tried on test accounts. Accounts also use the secret key and send email, so they need their own requirements and security review. Sending invitations to real staff also needs a real email sender, which is still open ([0002](../decisions/0002-pre-build-decisions.md)).

Part 1 goes first because it depends on nothing that is missing. Parts 3 and 4 could be built together if the owner wants one approval.

## Sources

| Key | File or origin |
| --- | --- |
| REQ | The request for this feature |
| D2 | [0002: Decisions before building](../decisions/0002-pre-build-decisions.md). Wins over the handover |
| NAIL | [Nail services](nail-services.md) |
| FDN | [Foundation and sign-in](foundation-and-sign-in.md) |
| CAT | [Catalogue](catalogue.md) |
| HRS | [Rosters and operating hours](../handover/03-rules/rosters-and-operating-hours.md), main source. "HRS t4" means its test case 4 |
| BOOK | [Booking and availability](../handover/03-rules/booking-and-availability.md) |
| FEA, ROL, SCR, JRN | [Features](../handover/02-product/features.md), [Roles and access](../handover/02-product/roles-and-access.md), [Screens](../handover/02-product/screens.md), [User journeys](../handover/02-product/user-journeys.md) |
| SEC | [Accounts and security](../handover/03-rules/accounts-and-security.md) |
| DATA, INV | [Data model](../handover/04-data/data-model.md), [Invariants](../handover/04-data/invariants.md) |
| SEED | [Seeds](../handover/04-data/seeds/README.md), `settings.json` |
| BUS | [Business profile](../handover/01-business/business-profile.md), [client questions](../handover/01-business/client-questions.md) |
| **A** | Assumption. Not from any source. Please confirm |

## 1. Purpose

Record when the spa is open, and later when each therapist works, so that booking offers only times that can really be served. Part 1 gives the owner and administrators one place for the usual hours, closures and special days. (HRS, FEA)

## 2. Who may see and change what

### Part 1

| Role | Opening hours, closures, cleaning gap | Source |
| --- | --- | --- |
| Owner (`super_admin`) | See and change | ROL, SEC |
| Administrator | See and change | ROL, SEC, D2 (gap) |
| Receptionist | No screen, no access | ROL, SEC |
| Therapist, including nail staff | No screen, no access | ROL, SEC |
| Customer | No access. Will see open times and closure reasons when booking is built | HRS |
| Signed-out visitor | No access. The homepage will show hours later | SEC, FEA |

### Later parts

| Thing | Owner | Administrator | Receptionist | Therapist | Customer | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Create staff, change role, switch off | Yes | No | No | No | No | ROL, SEC |
| Edit therapist profile, services, leave | Yes | Yes | No | No | No | ROL, SEC |
| Roster draft and publish | Yes | Yes | No | No | No | ROL, SEC |
| Published shifts | All | All | No roster screen. Will see availability when booking | Own only | No | ROL, SEC, HRS |

The server enforces all of this, not only the screen. (ROL, FDN)

## 3. Scope of part 1

### In scope

1. Usual opening and closing time, the same every day. (HRS, FEA)
2. Dated changes: closed, special hours, closed part of day, including "until further notice". (HRS, FEA)
3. The cleaning gap setting. (D2; placing it on this screen is A)
4. Working out the open time of any date from 1 and 2, for later features to use. (HRS)
5. An admin screen with a month calendar and the list of changes. (SCR)

### Out of scope, and the gap each leaves

| Left out | Gap until built |
| --- | --- |
| Staff accounts (part 2) | No real therapists can be created |
| Therapist profiles, roster, leave (parts 3 to 5) | Nobody has working times |
| Booking | Nothing can be booked. Hours changes are never blocked by bookings, because there are none |
| Public homepage | Customers cannot see the hours or closures in the app |
| Other business settings (name, contacts, links, commission rate, payment method) | Not editable |
| Different usual hours per weekday | Each such day needs its own special hours (HRS) |
| Editing a saved dated change | End or remove it and add a new one (HRS; A) |
| Automatic holiday calendar | Holidays are entered by hand (A) |

## 4. Starting data

| Item | Value | Status and source |
| --- | --- | --- |
| Opening time | 1:00 PM | Confirmed by the user, 2026-12-26. Also SEED, BUS, HRS |
| Closing time | 11:00 PM | Settled: D2, BUS, SEED |
| Days | Open every day | BUS, SEED |
| Cleaning gap | 15 minutes | The user, 2026-12-26. Replaces the 0 in D2 |
| Closures | None loaded | The only known one, 1 and 2 November 2026, is past (BUS). Coming holidays are **not known** (Q2) |
| Roster, therapists' services, leave | None | SEED loads no people. Never invent them |

**Conflict:** Google Maps and spa posters up to April 2026 show closing at 12:00 midnight. D2 settles 11:00 PM and calls midnight out of date. Those listings should be corrected outside the app (A).

## 5. Business rules

### 5.1 Time (all parts)

| ID | Rule | Source |
| --- | --- | --- |
| R1 | All dates and times are Manila time (`Asia/Manila`). "Today" is the Manila date, whatever the device is set to | SEED, SCR |
| R2 | Times of hours, changes, shifts and leave are on the hour or half hour. The database enforces it too | HRS, D2 |
| R3 | Weeks and calendars run Sunday to Saturday | HRS, SCR |
| R4 | Nothing runs past midnight. An end of 12:00 AM means midnight at the end of that date. A start of 12:00 AM means the start of that date | HRS, DATA, D2 |

### 5.2 Usual hours and cleaning gap

| ID | Rule | Source |
| --- | --- | --- |
| R5 | There is one opening and one closing time for every day | HRS |
| R6 | Closing is later than opening. It may be midnight, not 1:00 AM or any time after midnight | HRS |
| R7 | The owner and administrators can change the usual hours. It starts at 1:00 PM to 11:00 PM. A change applies from today (A) | HRS, D2 |
| R8 | The cleaning gap is whole minutes from 0 to 120 (limits are A). It starts at 15. A change affects new bookings only. Because visits start on the hour or half hour, 15 minutes has the effect of 30 in booking; look at this again when booking is planned | The user; D2; A |
| R9 | The gap may run past closing time. The visit itself may not | D2 |

### 5.3 Dated changes

| ID | Rule | Source |
| --- | --- | --- |
| R10 | Three types: **Closed** (no times), **Special hours** (replaces the usual hours), **Closed part of day** (removes a block) | HRS |
| R11 | Start date is today or later. It ends the same day, on a chosen date, or "until further notice" (no end date) | HRS |
| R12 | A reason is required, up to 255 characters, not only spaces. Customers will see it on closed dates | HRS; spaces rule is A |
| R13 | End time is after start time. Special hours may be longer or shorter than usual, and may run later than 11:00 PM, never after midnight | HRS, D2 |
| R14 | Two special-hours changes may not cover the same date. Closures and part-day closures may overlap anything | HRS, INV |
| R15 | For a date: any Closed wins, with the oldest one's reason. Otherwise special hours replace the usual hours. Otherwise the usual hours. Then every part-day closure is cut out | HRS |
| R16 | A change that started before today is **ended**: its last day becomes yesterday, it stays on record and today reopens at once | HRS |
| R17 | A change that starts today or later is **removed** (deleted) | HRS, INV |
| R18 | A change that is already over cannot be ended or removed | A |
| R19 | If someone else changed the usual hours or the gap since they were opened, saving is refused. Ending or removing a change that someone else already ended or removed is refused. If nobody else did it but the change is no longer as shown, for example because midnight passed, the message says so without blaming anyone | REQ; A |
| R20 | No direct table access. Every request is checked on the server: signed in, verified, active, owner or administrator. Who added each change is recorded | SEC, DATA, FDN |
| R25 | Every change to the usual hours or the gap is recorded: old and new values through the list of saved versions, who, and when. No screen shows it yet | The user, 2026-12-26 |
| R21 | A start or last date is at most two years ahead | A |
| R22 | When part-day closures together cover all the open time of a date, that date counts as closed and shows all their reasons | A |
| R23 | A part-day closure at a time when the spa is closed anyway may be saved, but the form says so first | A |
| R24 | When the answer to a save is lost, trying again never makes a second change, and never blames someone else for the person's own change | A |

### 5.4 Bookings: what can be checked now and what waits

| Check | When |
| --- | --- |
| Field rules, special-hours overlap, roles, stale edits | Now |
| Open time of a date (R15) | Now, ready for booking to use |
| Refuse a change to usual hours, or adding, ending or removing a dated change, if a confirmed visit would no longer fit. Save nothing, list the visits, no override | **With booking.** (HRS "Conflict guard", HRS t7 to t12, INV V9) |
| Same protection for publishing, leave, removing a therapist's service, switching a therapist off | **With booking**, plus parts 2 to 5 |
| A change and a booking made at the same moment cannot both succeed | **With booking** (BOOK) |

The booking requirements must include these. They cannot be tested before there are bookings.

## 6. Screens (part 1)

One admin area, **Opening hours**, with a menu link for the owner and administrators only. (SCR, ROL) The UI/UX Designer decides the look.

**A person can see:**

- The usual opening and closing time, and the cleaning gap in minutes.
- A month calendar, Sunday first. Each day from today is marked open, special, part closed or closed, with its open times and, where changed, the reason. Past days show no times. (SCR; past days and later months only is A)
- A list of changes: type, dates ("Until further notice" where there is no end), times, reason. Current and coming ones come first, then past ones, 15 to a page. (SCR; order is A)

**A person can do:**

- Change the usual hours or the gap, and save.
- Add a change. Times are chosen only for special hours and part-day closures. The form says customers will see the reason on closed dates. (HRS; hint is A)
- **End** a started change, or **Remove** one that starts today or later, after confirming. The keep button reads "Keep change". (SCR; label is A)

| Case | What the person sees | Source |
| --- | --- | --- |
| No changes yet | "No changes", with the add button | SCR |
| Loading fails | "We could not complete that request." and a way to try again. Never shown as an empty list or as open with no changes | FDN; A |
| Wrong field | The message below, by the field. Typed values stay | HRS, SCR |
| Past start date | "Choose today or a later date." | HRS |
| "Until" with no date | "Choose the last date." | HRS |
| Last date before first | "The last date cannot be before the first date." | HRS |
| Time not on a half hour | "Choose a time on the hour or half hour." | HRS |
| End not after start | "The end time must be after the start time." | HRS |
| Closing not after opening | "The closing time must be after the opening time." | HRS |
| No reason | "Enter a reason." | A |
| Gap out of range | "Enter a gap from 0 to 120 minutes." | A |
| Second special hours on a date | "Special hours are already set on some of these dates. End or remove those first." | HRS |
| Someone else changed it meanwhile | "Someone else changed this. Reload and check before saving again." with a Reload button. Typed values stay until reload | REQ; wording A |
| Signed out or switched off while editing | As in FDN: nothing is saved | FDN |

## 7. Acceptance criteria (part 1)

**Auto** = an automated test passes. **Manual** = a person checks it. "Today" means the Manila date. Tests on the shared `casa-test` must leave the usual hours, the gap and the list of changes as they found them. (CLAUDE.md)

### Starting data and protection

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-1 | After a first load: opening 1:00 PM, closing 11:00 PM, gap 15, no dated changes. Loading again never overwrites an edited value | Auto | SEED, D2 |
| AC-2 | Direct read, add, change and delete on the new tables are refused with no token and with each of the five roles | Auto | SEC, FDN |
| AC-3 | The owner and an administrator can read and save the usual hours and gap, and list, add, end and remove changes | Auto | ROL, SEC |
| AC-4 | For a receptionist, each of those requests returns 403, no data, and changes nothing | Auto | ROL, SEC |
| AC-5 | The same for a therapist | Auto | ROL, SEC |
| AC-6 | The same for a customer | Auto | ROL, SEC |
| AC-7 | With no token or a bad token, the same requests return 401 and change nothing | Auto | SEC, FDN |
| AC-8 | An inactive or unverified administrator is refused, even with a token issued earlier | Auto | SEC, FDN |
| AC-9 | Calling the database functions directly, without the website, gives the same refusals as AC-4 to AC-8 | Auto | SEC |
| AC-10 | Receptionist, therapist and customer see no "Opening hours" link, and opening its address shows the 403 page | Auto | ROL, FDN |

### Usual hours and gap

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-11 | Saving 3:00 PM to 8:00 PM makes every date without a dated change open 3:00 PM to 8:00 PM, today included | Auto | HRS t1, R7 |
| AC-12 | With opening at 1:00 PM, closing at 12:00 AM is accepted. Closing at 1:00 AM, closing equal to or before opening, and 1:15 PM are refused, and the old hours stay | Auto | R2, R6, HRS t15 |
| AC-13 | A gap of 0, 15 and 120 is accepted. -1, 121, 7.5 and empty are refused | Auto | R8 |

### Dated changes

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-14 | Each of the three types can be added for one day, up to a chosen date, and until further notice, and is listed with its dates, times and reason | Auto | R10, R11 |
| AC-15 | A start date of yesterday is refused. Today is accepted. A last date before the first, and "until" with no date, are refused | Auto | R11, HRS t13 |
| AC-16 | An empty or spaces-only reason, or 256 characters, is refused. 255 is accepted | Auto | R12 |
| AC-17 | Special hours or a part-day closure with 3:15 PM, or an end equal to or before the start, is refused. 6:00 PM to 12:00 AM is accepted | Auto | R2, R4, R13, HRS t14 |
| AC-18 | Special hours 3:00 to 8:00 PM on one date give those hours that day and the usual hours the next | Auto | HRS t2 |
| AC-19 | A part-day closure 4:00 to 6:00 PM leaves that date open from opening to 4:00 PM and from 6:00 PM to closing | Auto | HRS t3, R15 |
| AC-20 | A closure until further notice still shows a date 150 days ahead as closed, with its reason | Auto | HRS t4 |
| AC-21 | With a closure and special hours on one date, it is closed. With two closures, the older one's reason is given | Auto | R15, HRS t5 |
| AC-22 | With special hours and a part-day closure on one date, the block is cut from the special hours | Auto | R15 |
| AC-23 | A second special-hours change sharing any date is refused, also when the first is open-ended, and when two people save at the same moment exactly one is saved. A closure over the same dates is accepted | Auto | R14, HRS t16 |
| AC-24 | Ending a change that started before today makes yesterday its last day, keeps it in the list and reopens today | Auto | R16, HRS t6 |
| AC-25 | Removing a change that starts today or later takes it off the list and restores those dates | Auto | R17 |
| AC-26 | A change that is already over offers no End or Remove, and the server refuses both | Auto | R18 |
| AC-27 | With the device set to another time zone, "today" and the dates shown are still Manila's | Auto | R1 |

### Screens

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| AC-28 | The calendar starts weeks on Sunday and marks open, special, part closed and closed days to match AC-18 to AC-22, not by colour alone | Manual | HRS, SCR; colour rule is A |
| AC-29 | End and Remove ask first. "Keep change" leaves it as it was | Auto | SCR |
| AC-30 | Two sessions open the usual hours. After one saves, the other's save is refused with the message in section 6 and the first change stays. The same for ending or removing a change already ended or removed | Auto | R19 |
| AC-31 | The empty and load-failure cases show as in section 6. A failed save keeps every typed value and marks the wrong field | Auto | SCR, FDN |
| AC-32 | A double click on Add, or trying again after a lost answer, never makes two changes | Auto | A |
| AC-33 | The screen works on a 360 px wide phone and by keyboard only, and every field has a label | Manual | FDN |
| AC-34 | A save of the usual hours or the gap adds one history record with the new values, who and when. Nobody can read, change or delete the records through the app or the data API | Auto | R25 |
| AC-35 | A start or last date more than two years ahead is refused by the form and the server | Auto | R21 |
| AC-36 | Part-day closures that together cover all the open time of a date show it as closed with all their reasons | Auto | R22 |
| AC-37 | The form says so before saving when a part-day closure falls only where the spa is closed anyway | Auto | R23 |

## 8. Edge cases (part 1)

| Case | Expected | Source |
| --- | --- | --- |
| Closing at midnight | That minute belongs to the same date. The next date is not affected | R4 |
| Part-day closure outside the open hours | Saved. No effect | A |
| Part-day closures that cover the whole day, or overlap each other | All are cut out. A day with nothing left shows as closed | R14, R15; display is A |
| Open-ended special hours already exist | No other special hours can be added until it is ended | R14 |
| Owner now knows the reopening date of an open-ended closure | Add a closure from today to the last closed day first, then end the open-ended one. Closures may overlap, so today never opens by accident. For special hours, which may not overlap, a short moment with the usual hours cannot be avoided | R11, R16; A |
| A change that starts today | It is removed, not ended | R17 |
| Usual hours changed while special hours exist | Special dates keep their special times | R15 |
| A closure added for today while the spa is open | Allowed now. With booking, confirmed visits will block it | HRS |
| A week with a closure (later) | Shifts stay in the roster. Nobody can be booked on the closed day | HRS |
| Very long list of past changes | Paged, 15 to a page | SCR |

## 9. Outline of the later parts

Not for approval yet. Each gets full requirements and criteria before it is built.

### Part 2: staff accounts and invitations (own document)

- Only the owner creates staff, changes roles and switches accounts off. The owner account cannot be edited. (ROL, SEC)
- An invitation email has a link to set a password, with "Forgot password?" as backup. (D2, SEC)
- Making someone a therapist creates a bookable therapist record. Removing the role retires it. Records are switched off, never deleted. (SEC, ROL)
- Changing a staff email is included. (SEC)

### Part 3: therapist profiles and services

- Owner and administrators set "can be booked" and which switched-on or off services each therapist does. (ROL, FEA, SEC)
- A visit needs an active account, "can be booked" on, and the service. (BOOK)
- Nail staff are therapists with nail services. Screens with both need a neutral label. (D2, NAIL)
- The old profile fields (position, specialization, bio, hire date) are not in today's table. Suggested: leave them out until asked. (DATA; A)

### Part 4: weekly roster and "My shifts"

| ID | Rule | Source |
| --- | --- | --- |
| S1 | The weekly roster is the only base source of working hours | HRS |
| S2 | No published roster for that week or earlier means nobody can be booked, leave entries included. Publish the first one during setup | HRS, INV |
| S3 | A published week repeats until a later week is published | HRS |
| S4 | "Start draft" copies the live shifts. A draft changes nothing for booking or therapists. Publish replaces the week. There is no unpublish | HRS |
| S5 | An empty draft can be published: nobody works from then on. Someone left out of a roster is off | HRS |
| S6 | A shift is at least 30 minutes, on half hours, never crosses midnight. One person's shifts may touch or split but not overlap | HRS |
| S7 | A shift may be saved outside opening hours, but only the part inside can be booked. **See Q5** | HRS |
| S8 | Past weeks are view-only. In the current week, past days are locked | HRS |
| S9 | A save based on an old version is refused and nothing changes | HRS, INV |
| S10 | "Copy last week" is shown for review first. Bulk set and clear are left out | HRS, FEA |

Criteria this part must include:

- AC-R1: A therapist sees only their own **published** shifts. No draft, and nobody else's, on screen or by calling the server. Auto. (HRS t29, FEA, SEC)
- AC-R2: A receptionist, therapist and customer are each refused every roster admin request, and no token gives 401. Auto. (ROL, SEC)
- AC-R3: A switched-off therapist is never bookable, even if a repeating week still holds their shifts. Auto. (BOOK)

"My shifts" shows the week with leave, closures and special hours applied. (HRS)

### Part 5: leave and extra hours

- One therapist, one date: **available** (extra hours, both times) or **unavailable** (hours, or the whole day). Optional reason up to 5,000 characters. Past dates allowed for the record. (HRS)
- Unavailable beats available. Neither can make someone bookable outside opening hours or before the first roster. (HRS)
- Half hours, not any minute. (D2, which overrides INV H6)

## 10. Dependencies

- Sign-in, roles, page shell (FDN). Part 1 does not need the catalogue or staff accounts.
- Tech Lead: there is no settings table yet. Also needed: one shared way to work out a date's open time, stale-edit detection, and a way for tests to create an already started change and to clean up.
- UI/UX Designer: the calendar, the change form and another menu item.
- Security Reviewer: permissions.
- Migrations pushed to `casa-test` first. (CLAUDE.md)

## 11. Assumptions to confirm

| # | Assumption |
| --- | --- |
| A1 | The cleaning gap sits on the Opening hours screen, allows 0 to 120 minutes and starts at 15 (R8) |
| A2 | The usual closing time can still be changed, up to midnight. D2's "11:00 PM every day" is today's value, not a fixed limit |
| A3 | A change to the usual hours applies from today. Old values are kept in the history (R25) |
| A4 | Dated changes are not edited. Finished ones cannot be ended or removed (R18) |
| A5 | Calendar shows times from today onward; list order, new wording, spaces-only reasons and double-click protection as written |
| A6 | Part-day closures outside or covering the open hours are allowed |

## 12. Open questions

### Blocks building

| # | Question | Suggested answer |
| --- | --- | --- |
| B1 | Shall we build opening hours first, then staff accounts, then therapists and the roster? | Yes |

### Does not block building

| # | Question | Suggested answer | Needed before |
| --- | --- | --- | --- |
| Q1 | Do you still open at 1:00 PM every day, with no weekday different? | Yes. You can change it on the screen | Launch |
| Q2 | Which holidays or dates will you be closed? | Add them on the screen as you decide | Online booking |
| Q3 | How many minutes do you need to clean between visits? **Answered 2026-12-26: 15** | 15 | Online booking |
| Q4 | Are you the only one who should create staff accounts and switch them off? | Yes | Part 2 |
| Q5 | May a therapist's shift run past closing time, for example to tidy up? Customers still finish by closing | Yes, allow it, so a short day does not break the repeating week | Part 4 |
| Q6 | Does every therapist do every massage? | No assumption made. You tick each person's services | Part 3 |
| Q7 | Does each staff member have their own email address? (Do not send the addresses here) | Yes, one each | Part 2 |
