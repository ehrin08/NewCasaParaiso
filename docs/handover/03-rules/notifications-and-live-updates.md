# Notifications and live updates

Staff are told about new online bookings inside the app, and open screens refresh themselves. The app sends only account emails.

Where to look: `08-reference-source/app/Services/CustomerBookingNotifier.php`, `08-reference-source/app/Services/LiveStateFingerprint.php`, `08-reference-source/resources/js/live-regions.js`.

| Part | Tag | Reason |
| --- | --- | --- |
| Booking alert list and badge | KEEP | Staff must learn of online bookings |
| Automatic refresh of queues and calendars | SIMPLIFY | Re-reading the open screen every 30 seconds is enough |
| Booking emails or texts | OPTIONAL | Not in the current app; ask the owner |

## Who is notified

| Event | Notified |
| --- | --- |
| A customer books online | Every active super admin, admin and receptionist, plus the assigned therapist if active. One each |
| Staff create a booking | Nobody |
| Reschedule, cancellation, no-show, completion, payment, feedback | Nobody |

Customers have no notification list. An online booking is one with `booked_online` set.

Each alert stores who it is for, a link to the appointment, its type (`online_booking`), when it was made and when it was read. It stores **no copy** of names. Customer name, service, therapist, start time and booking number are read from the appointment when the list is shown. So the list shows current values, and a deleted account's name disappears from it. A therapist whose visit has moved to someone else gets no details of it. (The current app copies these values into the alert.)

## Read rules

| Action | Effect |
| --- | --- |
| Open one alert | Marked read, then the appointment opens |
| Mark all read | All of that user's alerts read |
| Visit the Appointments page (therapist: My appointments) | All of that user's booking alerts read |
| Therapist opens an alert for a visit since moved to someone else | Refused |

Read state is per user. One person reading does not mark it for others.

## Alert list

Filters All or Unread, with counts. Search by customer, service or booking number. Newest first, 15 per page, with a detail panel.

## Badge

- Shows the unread booking count on the bell and on the Appointments menu link.
- Hidden at 0. Shows "99+" above 99.
- Accessible label: "3 unread booking notifications".

## Refreshing

| Rule | New app |
| --- | --- |
| Interval | 30 seconds, for both the badge and the screen check. The current app uses 15 seconds |
| When | Only while the page is visible; runs again at once on return or reconnect |
| Overlap | Never two requests at once |
| Signed out | Stops after an unauthorized answer |
| Method | The browser asks for a short "has anything changed" mark, and re-reads only the changed parts. No push server |

| Change area | Who | Screens refreshed |
| --- | --- | --- |
| Appointments | Admin and receptionist: all. Therapist: own. Customer: own | Summary counts, service queue, calendars |
| Attendance | Admin, super admin | Attendance records |
| Notifications | All staff roles | Alert list and tab counts |

A therapist's own attendance card also updates right after a scan.

Never replace a part of the screen while the user is typing or focused in it, has unsaved input there, or has a dialog or side panel open. Try again at the next check. Screens must still work by reloading the page.

The live view is only for display. Saving a booking always rechecks availability.

Each open screen asks a few times a minute, so count request volume against the free plan limits.

## Emails

| Email | When | Rules |
| --- | --- | --- |
| Verify email address | A customer registers, or asks to resend | No session until the email is verified; show "check your email" |
| Password reset link | "Forgot password?" | Link valid 60 minutes; one request per 60 seconds |

Staff accounts set their first password with "Forgot password?". There are no booking confirmation, reminder or cancellation emails and no text messages. See [accounts and security](accounts-and-security.md).

## Test cases

| Given | When | Then |
| --- | --- | --- |
| 1 super admin, 1 admin, 1 receptionist, 3 therapists, all active | A customer books with Therapist A | 4 alerts: the three office users and Therapist A |
| Same, receptionist inactive | Customer books | 3 alerts |
| Receptionist books for a guest | Saved | No alerts |
| Admin has 2 unread | Opens one | Admin unread 1; receptionist's count unchanged |
| Admin has 120 unread | Badge shown | "99+" |
| Admin has 5 unread | Visits Appointments | Count 0 |
| Therapist A has 2 unread | Visits My appointments | Count 0 |
| Alert for Therapist A, visit moved to Therapist B | A opens it | Refused |
| Admin is typing in a form inside a refreshing list | Another booking arrives | List waits; updates after the input is finished or cleared |
| Page hidden for 5 minutes | Returns | One check runs at once |
| Page visible, nothing changes | 30 seconds pass | One check; nothing on screen is re-read |
