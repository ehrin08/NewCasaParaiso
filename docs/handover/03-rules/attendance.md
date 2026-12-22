# Attendance

Therapists record time in and time out by scanning a code shown at the spa that changes every minute. All dates and times are Manila time.

**Tag: SIMPLIFY.** Keep time in, time out and audited corrections. The QR code is a convenience; a front-desk "clock in" button is a smaller alternative if the owner agrees.

Where to look: `08-reference-source/app/Services/AttendanceWorkflow.php`, `08-reference-source/app/Services/AttendanceQr.php`.

## Who can do what

| Action | Therapist | Receptionist | Admin | Super admin | Customer |
| --- | --- | --- | --- | --- | --- |
| Show the QR station | no | yes | yes | yes | no |
| Scan and record own attendance | yes | no | no | no | no |
| See own attendance for today | yes | no | no | no | no |
| See all attendance records and history | no | no | yes | yes | no |
| Correct a record | no | no | yes | yes | no |

Only active therapists can scan. Other staff do not record attendance. Therapists also see their own published shifts; see [rosters and operating hours](rosters-and-operating-hours.md).

## QR station

- Shows one code with a countdown to the next minute, and reloads the code at zero.
- A code is valid **only during the clock minute it was made** (for example 1:05:00 PM to 1:05:59 PM). There is no grace period.
- The code carries only the minute number. The Worker signs it with a secret that only the Worker holds, so nobody can make their own.
- If the reload fails, show "The live QR could not refresh."

## Scanning

1. The therapist opens "My attendance". It shows today's state: Not clocked in, Clocked in, or Attendance complete, with the two times.
2. Open this page with a **full page load**, not an in-app screen change. The browser reads the camera permission header only when the page loads.
3. Before the camera permission prompt, explain: "Casa Paraiso uses your camera only to read the rotating attendance QR. Nothing is recorded or stored."
4. The camera reads the code. The browser sends it to the Worker with the therapist's sign-in token.
5. The Worker checks the token and the code's signature and minute. It then calls the scan database function with the secret key.

| Order | Check | Done by | Failure message |
| --- | --- | --- | --- |
| 1 | Active therapist | Worker and function | Only active therapists can use attendance scanning. |
| 2 | Code is genuine | Worker | This attendance QR code is invalid. |
| 3 | Code is from the current minute | Worker | This attendance QR code has expired. |
| 4 | This therapist has not used this minute's code | Function | This attendance QR code was already scanned. Wait for the next live code before scanning again. |
| 5 | Today is not already complete | Function | Your attendance is already complete for today. |

6. The first successful scan of a date records **time in**. The second records **time out**. The result is immediate; no one approves it.
7. Success message: "Attendance time in recorded automatically." or "Attendance time out recorded automatically."

**Why only the Worker may call the scan function.** A signed-in user can call the app's database functions directly. The database cannot check the code's signature, so a therapist who could call the scan function could record time without seeing any code. Execute rights therefore go to `service_role` only. The Worker takes the therapist's identity from the verified token, never from the request body, and the function still checks that this person is an active therapist. See the [data model](../04-data/data-model.md).

## Data rules

| Rule | Detail |
| --- | --- |
| One record per therapist per date | One `attendance_days` row, unique on `therapist_id` and `attendance_date`: the Manila date at the scan. It holds `time_in_at` and `time_out_at` |
| Duplicate protection | `attendance_events` is unique on `therapist_id` and `code_minute`. Two therapists may scan the same code |
| Atomic | The check, the time and the history entry are saved together or not at all |
| History | Every scan and correction adds an `attendance_events` row: `event_type` (`time_in`, `time_out`), `source` (`verified_scan`, `admin_correction`), `occurred_at`, `recorded_by`, `reason`. Rows are never edited or deleted |

Attendance does not affect booking availability. Rosters decide who can be booked; see [rosters and operating hours](rosters-and-operating-hours.md).

## Admin list and corrections

- The list opens on today. Filters: one date, a date range, all dates, therapist, and status (open = time in without time out, closed = has time out). Newest first, 15 per page.
- An admin corrects the time in or the time out of an existing record.

| Field | Rule |
| --- | --- |
| Which | Time in or time out |
| Corrected date and time | Required, on the record's own date |
| Reason | Missed time-in, Missed time-out, Incorrect scan time, or Other |
| Details | Required for Other, up to 300 characters. Stored as "Other: …" |

| Invalid input | Message |
| --- | --- |
| Different date | Correction time must be within the attendance date. |
| Time in later than time out | Time in cannot be after time out. |
| Time out with no time in | Time out requires a time in. |
| Time out earlier than time in | Time out cannot be before time in. |

A correction overwrites the value and keeps the history. A time out equal to the time in is accepted.

## Limits of the current design

| Limit | Effect | Suggestion for the new app |
| --- | --- | --- |
| **An admin cannot create a record.** Records appear only after a successful scan | A therapist who never scanned that day has no record to correct, although the scan screen says to ask an administrator | SIMPLIFY: let admins add a day, with a reason |
| Two scans one minute apart give time in then time out | An accidental second scan closes the day | Ask for confirmation before time out |
| A shift ending after midnight | A scan after 12:00 AM starts a new record as time in | Decide the day boundary with the owner |
| The code does not prove location | A photo of the code sent within the same minute would work | Accept, or add a second check |
| Camera scanning needs HTTPS, a camera and permission | No camera means no self-service | Keep the admin correction or add path |

Camera access should be allowed only on the attendance scan page. If blocked, show the steps to allow it and a Retry button. If the browser has no camera support: "This browser cannot access a camera. Ask an administrator to record a correction."

## Test cases

| Given | When | Then |
| --- | --- | --- |
| Therapist A, no record today | Scans the current code at 12:58 PM | Time in 12:58 PM recorded |
| Time in recorded with code of 12:58 | Scans the same code again, still 12:58 | Rejected: already scanned |
| Time in 12:58 PM | Scans the current code at 9:03 PM | Time out 9:03 PM recorded |
| Day complete | Scans again at 9:10 PM | Rejected: already complete |
| Code made at 1:05:50 PM | Submitted at 1:06:02 PM | Rejected: expired |
| Therapists A and B | Both scan the 1:00 PM code | Both accepted |
| Random QR text | Submitted | Rejected: invalid |
| Inactive therapist | Scans | Rejected |
| Time in 1:00 PM on 22 Dec, time out 10:00 PM | Admin sets time in to 10:30 PM | Rejected: time in cannot be after time out |
| Record dated 22 Dec | Admin sets time out to 23 Dec 12:10 AM | Rejected: must be within the attendance date |
| Record with time in only | Admin sets time out 11:00 PM, reason Missed time-out | Saved; history shows admin correction with the reason |
| Receptionist | Opens attendance records | Refused |
