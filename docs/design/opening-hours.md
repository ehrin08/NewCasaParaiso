# Screen spec: Opening hours

- **Status:** Approved by the user on 2026-12-26, including the wording marked (P).
- **Date:** 2026-12-26
- **Requirements:** [hours and schedules](../requirements/hours-and-schedules.md), part 1. "AC-n" and "R-n" refer to it.
- **Builds on:** [catalogue spec](catalogue.md) ("CAT") and [foundation spec](foundation-and-sign-in.md) ("FDN"). Lists, forms, dialogs, messages, tokens, focus and error pages are theirs and are not repeated here.
- **(P)** marks wording proposed here. Other quoted text comes from the requirements, CAT or FDN. `{braces}` is filled in by the app.
- **Look:** plain staff look. No movement beyond button feedback. No `style` attributes, inline scripts, outside assets or new packages.

## 1. Menu

Links for owner and administrators, in order: "Today", "Services", "Opening hours". Other roles keep one link (AC-10). This builds CAT section 1's pattern for three or more links. The layout depends on the number of links, not the role. One or two links stay as they are now.

`nav aria-label="Main"` holds everything. The current link has `palm-tint` and `aria-current="page"`. "Opening hours" is current on every address under `/admin/hours`. "Today" still matches `/admin` only.

### 1.1 Below 768 px (three or more links)

| Item | Spec |
| --- | --- |
| Place | The bar's third row: a small secondary button "Menu" at the left, at least 44 px high |
| Button | `type="button"`, `aria-expanded="false"` or `"true"`, `aria-controls` the list. The text stays "Menu" |
| List | A `<ul>` directly after the button, inside the header. Links stacked, full width, each at least 44 px high, 4 px apart. It pushes the page down. No overlay, scroll lock or focus trap |
| Closed | The list has the `hidden` attribute, so it is out of the tab order. No CSS may override `hidden` |
| Open | Press the button. Focus stays on it. Tab goes to the first link |
| Close by button | Press it again. Focus stays on it |
| Escape | While focus is on the button or a link: close and focus the button. Elsewhere Escape does nothing to the menu |
| Choose another page | Close, then the normal page change: title set, focus on the new `h1` |
| Choose the current page | Close, follow the link, focus the `h1` |
| Other | Any address change (including Back) closes it. So does widening to 768 px. It always starts closed. Tabbing out or pressing elsewhere does not close it |

### 1.2 768 px and up (three or more links)

The links are a row of their own under the business name and person row, left aligned, 4 px gap, wrapping if needed. No button. Page order is business name, person and "Sign out", then links, so Tab follows the screen.

Until the server has said who the person is, only "Today" shows, as now.

## 2. Pages, addresses, titles

| Screen | Address | Browser `{Page}` and `h1` |
| --- | --- | --- |
| Opening hours | `/admin/hours` | "Opening hours" |
| Change usual hours | `/admin/hours/usual` | "Change usual hours" (P) |
| Add a change | `/admin/hours/new` | "Add a change" (P) |

- Forms are full pages, as in CAT 2. Each has the link "Back to opening hours" (P) above the `h1`.
- The main page keeps `?month=2027-01&page=2`. Defaults are left out. Changes replace the history entry and do not remount or move focus. A value that is not valid, or a past month, is ignored.
- Wrong role: 403. Signed out: 401. Nothing shows before the server's answer.

## 3. Words for dates and times (everywhere)

| Thing | Format |
| --- | --- |
| Date | "Friday, January 1, 2027" |
| Month | "January 2027" |
| Time | "1:00 PM" |
| Range | "1:00 PM to 11:00 PM" |
| Two ranges | "1:00 PM to 4:00 PM and 6:00 PM to 11:00 PM" |
| Midnight as an end | "12:00 AM (midnight)" (P) in selects and summaries, "12:00 AM" elsewhere |

"Today" is the Manila date (R1, AC-27). A date is a plain calendar date and is never converted through the device's time zone.

## 4. Main page

Order: `h1` with the primary button-style link "Add change" (P) (right of the `h1` from 768 px, full width below it on phones), then **Usual hours**, **Calendar**, **Changes**.

### 4.1 Usual hours

A white card with:

- `h2` "Usual hours" (P)
- "Every day, 1:00 PM to 11:00 PM" (P)
- "Cleaning gap: 15 minutes" (P) ("1 minute")
- Small secondary link "Change usual hours" (P), to `/admin/hours/usual`

### 4.2 Calendar

**Head:** `h2` with the month, in a `role="status"` region. Buttons "Previous month" and "Next month" (small secondary, text labels). On the current month "Previous month" has `aria-disabled="true"`. There is no forward limit. In any later month a "This month" (P) button also shows; pressing it moves focus to the month heading.

**Grid:** a real `<table>`, Sunday first (R3). Column headers "Sun" to "Sat", with full day names for screen readers. Hidden caption "Opening hours, {month}" (P). Days outside the month are blank cells. Cells are not buttons or links.

**Day states.** The first that applies wins (R15):

| State | When | Visible word | Phone letter | Fill and text |
| --- | --- | --- | --- | --- |
| Closed | A Closed change, or part closures leave nothing | "Closed" | "C" | `danger-bg`, `danger-text` |
| Part closed | A part closure cuts into the hours (usual or special) | "Part closed" | "P" | `info-bg`, `info-text` |
| Special hours | Special hours apply | "Special" (P) | "S" | `info-bg`, `info-text` |
| Open | Anything else, including a part closure outside the hours | "Open" | none | white, `ink` |

The word or letter carries the meaning. Colour only supports it.

**768 px and up, each cell:** day number; the state word, bold; the open times (none when closed), one range per line; the reason where changed, cut to 2 lines. Closed gives the oldest closure's reason (AC-21). Part closed or all-day-cut days give each reason that applies, oldest first. Text is 15 px, rows grow to fit, and long words wrap.

**Below 768 px, each cell:** day number and the letter below it, at least 52 px high. It fits 7 columns at 320 px (about 40 px each). Under the grid:

- Key: "C Closed. P Part closed. S Special hours. Days with no letter are open {usual range}." (P)
- `h3` "Changed days in {month}" (P), a list from today onward. One entry per day: "{date}", then "{state}. {times}. {reason}". Consecutive days with the same state, times and reason are one entry: "{first date} to {last date}".
- None: "No changed days this month." (P)

**Today:** a 2 px `ink` border on the cell, the word "Today" (P) from 768 px, and on phones the number in an `ink` circle with white text.

**Past days:** day number only, `muted` on `bg`. No state, times or reason.

**Screen reader:** each cell holds one hidden sentence, and its visible parts are `aria-hidden`. Today's cell has `aria-current="date"`.

| Cell | Sentence (P) |
| --- | --- |
| Open | "Saturday, December 26, 2026, today. Open 1:00 PM to 11:00 PM." |
| Closed | "Friday, January 1, 2027. Closed. Reason: New Year's Day." |
| Part or special | "{date}. {state}. Open {ranges}. Reason: {reasons}." |
| Past | "{date}. Past." |

**Keyboard:** only the month buttons take focus, so there are no arrow keys to learn. Screen readers move through cells with their table commands. After a month button, focus stays on it and the new month is announced.

### 4.3 List of changes

`h2` "Changes" (P), then the count line "Showing 1 to 3 of 3 changes" (P) (`role="status"`), the table or cards, and CAT paging, 15 to a page.

**Order (AC-14):** current and coming first, earliest first date first. Then past ones, most recent first.

| Column | Shows |
| --- | --- |
| "Dates" (P), row header | One day: "{date}". Range: "{first} to {last}". No end: "From {first}" and, on a second line, "Until further notice" |
| "Type" (P) | "Closed", "Special hours", "Closed part of day" |
| "Times" (P) | "All day" (P), or the range |
| "Reason" | In full |
| "Status" (P) | A badge with a word: "Now" (P) (started, not over; `badge-on`), "Coming" (P) or "Past" (P) (both `badge-off`) |
| "Actions" (P) | "End" if it started before today and is not over. "Remove" if it starts today or later. Nothing if over (R16 to R18, AC-26) |

Table from 1024 px, cards below (CAT 3.5, 3.6). Card order: dates (`h3`, bold) with badge; type and times; reason; action. Each action's accessible name continues with hidden text: "End Closed, Friday, January 1, 2027".

## 5. Change usual hours

One column, max 36rem (CAT 4). `h1`, then "Applies to every day from today, except where a change says otherwise." (P)

| # | Label (P) | Control | Help (P) |
| --- | --- | --- | --- |
| 1 | "Opening time" | select, "12:00 AM" to "11:30 PM" | |
| 2 | "Closing time" | select, "12:30 AM" to "11:30 PM", then "12:00 AM (midnight)" | "Midnight is the latest." |
| 3 | "Cleaning gap in minutes" | text, `inputmode="numeric"` | "Time kept free after each visit, 0 to 120. It may run past closing. It affects new bookings only." |

Current values are filled in. Then a summary box (P): "The spa will be open from {opening} to {closing} every day, with a cleaning gap of {n} minutes. Closures and special hours still apply." It follows the fields; while one is wrong it says "Fix the marked field to see what will happen." Then primary "Save" (P), pending "Saving...", and "Cancel".

| Field | Condition | Message |
| --- | --- | --- |
| Closing time | Not after opening | "The closing time must be after the opening time." |
| Either time | Server: not on a half hour | "Choose a time on the hour or half hour." |
| Gap | Empty, not whole digits, or outside 0 to 120 | "Enter a gap from 0 to 120 minutes." |

| State | Behaviour (AC-30, AC-31) |
| --- | --- |
| Loading | Back link, `h1`, loading pill. No empty fields |
| Load failure | As section 7 |
| Empty | Does not happen: the hours and gap always exist (AC-1) |
| Saved | Go to the main page, toast "Usual hours saved." (P), focus "Change usual hours" |
| Save failed | FDN 2.2 alert above the fields. Values kept |
| Answer lost | "We could not confirm that this was saved. Check your connection, then try again." Values kept. Nothing repeats by itself |
| Stale (R19) | "Someone else changed this. Reload and check before saving again." with button "Reload" and "Reloading replaces what you typed." (P). Values stay visible; "Save" is `aria-disabled="true"`. "Reload" fills the current values and focuses the `h1` |
| Stale after a lost answer in the same form visit | The person's own save may be what changed them, so nobody is blamed: "The usual hours are no longer as shown. Reload and check." (P), with the same "Reload" button and line |

## 6. Add a change

One column, in this order. Nothing is chosen at first except "That day only".

| # | Label (P) | Control | Help (P) | Shown |
| --- | --- | --- | --- | --- |
| 1 | "Type of change" | Radios: "Closed", "Special hours", "Closed part of day" | Under each: "Closed all day."; "Different opening hours."; "Closed for some hours." | Always |
| 2 | "First date" | `input type="date"`, `min` today | Below it, the chosen date in full words | Always |
| 3 | "How long" | Radios: "That day only", "Until a date", "Until further notice" | | Always |
| 4 | "Last date" | `input type="date"`, `min` the first date | The date in full words | "Until a date" |
| 5 | "Opening time" (special) or "Closed from" (part) | select, starts at "Choose a time" | | Not for Closed |
| 6 | "Closing time" (special) or "Closed until" (part) | select, starts at "Choose a time" | "Midnight is the latest." | Not for Closed |
| 7 | "Reason" | text, one line | "Customers will see this on closed dates. Do not include names or health details. A record is kept even if you remove the change." | Always |
| 8 | "What will happen" | Summary box, not a field | | Always |

Then primary "Add change", pending "Adding..." (P), and "Cancel".

**Why the native date input, not three selects:** it gives the phone's own picker, typing by keyboard, and only real dates, with no new code or package. Its short format and first weekday follow the device, so the full date is written under it and in the summary.

Changing the type clears the times. Leaving "Until a date" clears the last date. Dates and reason stay.

### 6.1 Summary (P)

A bordered box, `h2` "What will happen". The sentence is in a `role="status"` region. It updates as choices change.

| `{when}` | Text |
| --- | --- |
| One day (or last date equals first) | "on {date}" |
| Range | "from {first} to {last}" |
| No end | "from {first}, until further notice" |

| Case | Sentence |
| --- | --- |
| Something missing or wrong | "Choose the type, dates and times to see what will happen." |
| Closed | "The spa will be closed {when}." Example: "The spa will be closed on Friday, January 1, 2027." |
| Special hours | "The opening hours {when} will be {range}, instead of the usual {usual range}. Any closure on the same dates still applies." |
| Part closed | "The spa will be closed from {start} to {end} {when}." With more than one day, add "each day" before `{when}` |
| First date is today | Add "This starts today." |

Under the sentence, not announced: "Reason shown to customers: {reason}" once typed.

### 6.2 Messages

| Field | Condition | Message |
| --- | --- | --- |
| Type | None | "Choose a type of change." (P) |
| First date | Empty or incomplete | "Choose the first date." (P) |
| First date | Before today | "Choose today or a later date." |
| First date, last date | More than two years ahead (R21) | "Choose a date within the next two years." |
| Last date | Empty or incomplete | "Choose the last date." |
| Last date | Before the first | "The last date cannot be before the first date." |
| Start time | None | "Choose a start time." (P) |
| End time | None | "Choose an end time." (P) |
| End time | Not after start | "The end time must be after the start time." |
| Either time | Server: not on a half hour | "Choose a time on the hour or half hour." |
| Reason | Empty or spaces | "Enter a reason." |
| Reason | Over 255 | "Use 255 characters or fewer." |
| Form alert | Special hours overlap (server, R14) | "Special hours are already set on some of these dates. End or remove those first." |

Check dates on blur and submit, not on each keystroke. FDN 2.1 applies otherwise. Values stay after any refusal.

### 6.3 States

| State | Behaviour |
| --- | --- |
| Loading | Back link, `h1`, loading pill (the usual hours are needed for the summary) |
| Load failure | As section 7 |
| Empty | As in the table above |
| Saved | Main page, calendar on the month of the first date, toast "Change added." (P), focus the `h1` |
| Save failed | FDN 2.2 alert. Values kept |
| Answer lost | "We could not confirm that this was saved. Check your connection, then try again." |
| Added already, then edited (`already_added`) | The first save worked but its answer was lost, and the person changed the values and pressed again. Alert: "This change was already added, before you edited it. Check the list, and end or remove it if it is wrong." with button "Go to opening hours". Nothing is added or altered |
| Part-day closure where the spa is closed anyway (R23) | Once the dates and times are valid the form asks the server. If it closes nothing, the summary adds "The spa is already closed at that time." Adding stays allowed. If the question fails, nothing shows |

**No duplicates (AC-32):** while pending, further presses do nothing. Pressing "Add change" again with the same values after a lost answer makes one change only.

## 7. States of the main page

| State | Behaviour |
| --- | --- |
| Loading (first) | Shell and `h1`, loading pill after 300 ms. No button, cards, calendar or empty text |
| Loading another month or page | Old content stays until the new arrives. Month heading and grid change together |
| No changes | Usual hours and calendar show. Under "Changes": empty state "No changes", "Dates you add appear here and on the calendar." (P), and a secondary "Add change" button. No count or paging |
| Load failure (AC-31) | Error alert "We could not complete that request.", then "Reference code: {code}" (offline: "Check your connection, then try again."), button "Try again". Never shown as empty or as open. With no connection at all, the usual 503 page |
| Month or page failure | The same alert in place of that grid or list only. Month buttons stay |
| Success | As section 4. Toasts are polite |

## 8. End and Remove

CAT 5 dialog. Focus starts on "Keep change". Escape and "Keep change" close it, change nothing and return focus to the button (AC-29). All wording is (P) except "Keep change".

| | End | Remove |
| --- | --- | --- |
| Title | "End this change?" | "Remove this change?" |
| Message | "{Type}, from {first date}: {reason}. Its last day becomes {yesterday}, so it stops applying today. It stays in the list." | "{Type}, {when}: {reason}. It will be taken off the list and calendar, and will no longer affect those dates." |
| Main button | "End change", pending "Ending..." | "Remove change", pending "Removing..." |

**Success:** close; toast "Change ended." or "Change removed."; refresh calendar and list; focus the count line (the empty state title if no changes remain).

| Refused | Title | Message | Buttons |
| --- | --- | --- | --- |
| No longer as shown, but nobody else did it, for example because midnight passed (`out_of_date`) | "Nothing was changed" | "This change is no longer as shown. Reload and check." | "Reload", "Close" |
| The person's own End or Remove had already worked after a lost answer | | Counts as success: the usual toast | |
| Stale (AC-30): someone else did it | "Nothing was changed" | "Someone else changed this. Reload and check before saving again." | "Reload", "Close" |
| Answer lost | "Not confirmed" | "We could not confirm that this was done. Check your connection, then try again." | "Try again", "Close" |
| Other server failure | "Nothing was changed" | FDN 2.2 text | "Try again", "Close" |

The message is announced (`role="alert"`) and focus goes to the first button. "Reload", and "Close" after a lost answer, fetch the list and calendar again and focus the count line.

## 9. Signed out, leaving

As CAT 6. Signed out, switched off or role changed: nothing is saved, typed values are dropped, no prompt. Unsaved changes on the two form pages: links, "Cancel" and Back leave at once; reload and tab close show the browser's prompt. "Changed" means a field differs from what was loaded or first shown.

## 10. Keyboard, focus, contrast, widths (AC-33)

- Tab order on the main page: skip link, "Sign out", menu, "Add change", "Change usual hours", month buttons, row actions, paging.
- Space and arrows work radios and selects; Enter submits a form. No shortcuts, no positive `tabindex`.
- Announced only: month heading, count line, summary sentence, toasts, alerts, dialog refusals.
- Every field has a visible label. Targets are at least 44 x 44 px. Focus ring as FDN.
- Contrast: FDN pairs only (white on `ink` is above 4.5).

| Width | Layout |
| --- | --- |
| 320 to 767 px | Menu button, cards, letter calendar with key and changed days. Form buttons stack below 480 px |
| 768 to 1023 px | Link row, full calendar, change cards |
| 1024 to 1280 px | Link row, full calendar, change table |
| 200% zoom on 1280 px (640 px) | Phone layout |

No sideways page scrolling at any width. Long reasons wrap.

## 11. Parts

| Reused | Extended | New |
| --- | --- | --- |
| `Button`, `buttonClass`, `Dialog`, `FormAlert`, toast, `LoadingPill`, `EmptyState`, `ReferenceCode`, `useTitle`, `useUnsavedWarning`, `useMediaQuery` | `SignedInShell` and `menuLinks` (third link, section 1) | Phone "Menu" button and list |
| `TextField`, `Choice`, `ChoiceGroup`, `useFields` | `SelectField` (error, help, ref) | Date field (`TextField` pattern) |
| Table, cards, badge, pager, back link, `.visually-hidden` | `.bar nav` styles | Month calendar, changed-days list, summary box |

## 12. Wireframes

Phone:

```
Casa Paraiso Body and Wellness Spa
Ana Reyes / Owner              [Sign out]
[Menu]
   (open: Today / Services / [Opening hours], stacked)
---------------------------------------
Opening hours
[             Add change              ]
+ Usual hours -------------------------+
| Every day, 1:00 PM to 11:00 PM       |
| Cleaning gap: 15 minutes              |
| [Change usual hours]                 |
+--------------------------------------+
January 2027
[Previous month] [Next month] [This month]
 Sun  Mon  Tue  Wed  Thu  Fri  Sat
                            1    2
                            C
  3    4    5    6    7    8    9
       S              P
 ...
C Closed. P Part closed. S Special hours.
Days with no letter are open 1:00 PM to 11:00 PM.
Changed days in January 2027
 Friday, January 1, 2027
 Closed. New Year's Day
Changes
Showing 1 to 3 of 3 changes
+--------------------------------------+
| Friday, January 1, 2027     (Coming) |
| Closed · All day                     |
| New Year's Day                       |
| [Remove]                             |
+--------------------------------------+
```

Desktop:

```
Casa Paraiso...                                    Ana Reyes (Owner) [Sign out]
Today  Services  [Opening hours]
-------------------------------------------------------------------------------
Opening hours                                                      [Add change]
[ Usual hours: Every day, 1:00 PM to 11:00 PM. Cleaning gap: 15 minutes  [Change usual hours] ]
January 2027                          [Previous month] [Next month] [This month]
 Sun        Mon        Tue        Wed        Thu        Fri             Sat
                                                        1               2
                                                        Closed          Open
                                                        New Year's Day  1:00 PM to 11:00 PM
 ...
Changes
 Dates                     Type    Times    Reason          Status    Actions
 Friday, January 1, 2027   Closed  All day  New Year's Day  (Coming)  Remove
```

Add a change (phone and desktop, one column):

```
< Back to opening hours
Add a change
Type of change  (o) Closed  ( ) Special hours  ( ) Closed part of day
First date      [ date ]   Friday, January 1, 2027
How long        (o) That day only  ( ) Until a date  ( ) Until further notice
Reason          [ New Year's Day        ]  Customers will see this on closed dates.
+ What will happen ----------------------------------------+
| The spa will be closed on Friday, January 1, 2027.       |
| Reason shown to customers: New Year's Day                |
+----------------------------------------------------------+
[Add change] [Cancel]
```

## 13. Acceptance criteria to sections

| AC | Where |
| --- | --- |
| AC-1 | 4.1, 5 |
| AC-2 to AC-9 | Server. Screen results in 2 and 9 |
| AC-10 | 1, 2 |
| AC-11 | 4.1, 4.2, 5 |
| AC-12, 13 | 5 |
| AC-14 | 4.3, 6 |
| AC-15 to 17 | 6.2 |
| AC-18, 19, 21, 22 | 4.2 |
| AC-20 | 4.2 (no forward limit), 4.3 |
| AC-23 | 6.2 |
| AC-24, 25 | 8 |
| AC-26 | 4.3, 8 |
| AC-27 | 3, 6 |
| AC-28 | 4.2 |
| AC-29 | 8 |
| AC-30 | 5, 8 |
| AC-31 | 5, 6, 7 |
| AC-32 | 6.3 |
| AC-33 | 1, 4.2, 10 |

## 14. Gaps

Settled on 2026-12-26 in the [requirements](../requirements/hours-and-schedules.md) (R21 to R24) and [0005](../decisions/0005-opening-hours-design.md). Left as they are: the native date picker follows the device and may not start on Sunday, and the reason and cleaning gap have no visible effect until booking or the homepage exists.
