# Service history import

An admin loads past services from a CSV file. Each row becomes a completed appointment, a paid payment and a therapist commission.

**Tag: OPTIONAL.** Needed only to carry old records into the new app. A one-time script following these rules is enough.

Where to look: `08-reference-source/app/Services/TransactionCsvImport.php`.

Who: admin and super admin only.

## File

| Rule | Value |
| --- | --- |
| Type | `.csv`, UTF-8 (a byte-order mark is accepted) |
| Size | Up to 2 MB and 2,000 rows |
| Header | Required. Line 1. Names are not case sensitive; "Payment Method" equals `payment_method` |
| Columns | No unknown or repeated columns. Blank lines are ignored |

```csv
reference,date,time,service,amount,therapist,commission,customer,payment_method,notes
EXAMPLE-001,2026-10-01,,GAIA TOUCH,499,Therapist A,,,Cash,
EXAMPLE-002,2026-10-01,,GAIA TOUCH,499,Therapist A,,,GCash,Sample note
EXAMPLE-003,2026-10-03,15:30,Back Massage,"1,000",Therapist B,200,Ana Sample,Cash,
```

All values above are made up.

## Columns

| Column | Required | Rule | Error message |
| --- | --- | --- | --- |
| reference | yes | 1 to 64 letters, numbers, dots, dashes, underscores; unique in the file | Reference must be 1–64 letters, numbers, dots, dashes or underscores. |
| date | yes | `YYYY-MM-DD`, not in the future | Date must be written as YYYY-MM-DD. / Date cannot be in the future. |
| time | no | 24-hour `HH:MM` | Time must be written as HH:MM (24-hour), or left blank. |
| service | yes | Must exist in the catalog | Service "X" is not in the catalog. Add it on the Services page first. / Service is required. |
| amount | yes | Above zero, up to 2 decimals; commas, spaces and ₱ are removed | Amount must be a number above zero. |
| therapist | yes | See matching | Therapist "X" was not found. / Therapist is required. |
| commission | no | 0 up to the amount | Commission must be a number from zero up to the amount, or left blank for the default rate. |
| customer | no | Up to 255 characters | Customer name may be at most 255 characters. |
| payment_method | no | Cash, GCash, Bank transfer, Other; any letter case; blank is Cash | Payment method must be one of: … |
| notes | no | Up to 500 characters | Notes may be at most 500 characters. |

File-level errors: unknown columns, missing columns, repeated column, no rows, too many rows, not UTF-8.

## Matching

| Field | How |
| --- | --- |
| Service | Full name ignoring case and punctuation, or its identifier. Otherwise the name without a leading "30-Minute" (so "Back Massage" matches). Switched-off services match too |
| Therapist | 1. full name, 2. first name if only one, 3. the part of the email before "." or "@". Two or more at a step: "Therapist "X" matches more than one account. Use the full name." |
| Customer, blank | One shared guest record, code `IMPORT-WALKIN`, name "Walk-in (imported history)" |
| Customer, named | If exactly one customer has that name (ignoring case), use them. None, or more than one, creates a new guest. Rows with the same name in one file share it |

The shared walk-in record is **left out of customer groups and rewards**, so pooled visits never rank as one person.

## Preview, then confirm

1. **Check file.** Nothing is saved. Show new rows, already-imported rows, rows with errors, revenue, commission, totals per therapist and every row with line numbers (header is line 1).
2. **Any error blocks the whole file.** Heading "Nothing can be imported yet".
3. **Commission choice:** "Commissions were already paid out" is ticked by default. Payout date defaults to the newest visit date and cannot be in the future. Unticked, commissions are pending.
4. **Confirm.** The file is checked again, then all rows are written together or none.
5. Result: "Imported 2 services; 1 already existed."

A confirm without the matching upload is rejected: "Upload the CSV file again." The uploaded file is deleted after import or replacement.

## Duplicates

A reference already imported (ignoring case) is skipped, not updated. Re-uploading a corrected row does not change the old one.

## What each row creates

Times are Manila time. "Start" is the row's date and time; "end" is start plus the service's duration. "Admin" is the person importing.

**Appointment**

| Field | Value |
| --- | --- |
| `appointment_number` | Next number |
| `customer_id`, `service_id`, `therapist_id` | From matching |
| `preferred_therapist_id`, `reward_id` | Empty |
| `service_name` | The matched service's name |
| `service_price` | The row's amount (the price actually charged, not today's menu price) |
| `starts_at`, `ends_at` | Start, end |
| `status` | `completed` |
| `confirmed_at` | Start |
| `completed_at` | End |
| `booked_online` | `false`, so it never counts against the customer's online booking limit |
| `internal_notes` | "Imported from service-history CSV (reference)" |
| `created_by`, `updated_by` | Admin |

**Status history:** one entry from nothing to `completed`, by the admin, reason "Imported from service-history CSV".

**Payment**

| Field | Value |
| --- | --- |
| `payment_number` | Next number |
| `customer_id`, `appointment_id`, `service_id` | Same as the appointment |
| `gross_amount`, `net_amount`, `amount_due` | The row's amount |
| `discount_amount`, `gift_voucher_applied` | 0 |
| `payment_status` | `paid` |
| `payment_method` | From the row; blank is Cash |
| `paid_at` | End. For a visit dated today whose end is still ahead, use now, because a paid date is never in the future |
| `first_paid_at` | Same as `paid_at`. This stops benefits or a reward being applied to old visits later |
| `recorded_by` | Admin |
| `notes` | The row's notes, or "Imported from service-history CSV" |
| `import_reference` | The row's reference |

**Commission**

| Field | Value |
| --- | --- |
| Type | Earning, basis = the row's amount |
| `commission_amount` | The row's commission; blank is 22% of the amount, 2 decimals |
| `commission_rate` | Commission ÷ amount, 4 decimals. **Keep each row's own rate**; do not overwrite it with the setting |
| `status` | `paid` when "already paid out" is ticked, else `pending` |
| `earned_at` | Same as the payment's `paid_at` |
| `paid_at`, `paid_by` | Payout date at 12:00 noon and the admin; empty when pending |

**Pedicure rows** need the Pedicure service to exist first. It is in the [starting data](../04-data/seeds/README.md), switched off, and switched-off services still match. Its past rate was 20%, so keep the commission column on those rows.

**Rows without a time** follow each other from the default opening time (1:00 PM), per therapist and day, in file order. A row with a later end time moves the next blank row after it.

The import does **not** check opening hours, rosters, overlaps or therapist skills, applies no member benefit, and issues no reward by itself.

## Test cases

| Given | When | Then |
| --- | --- | --- |
| Rows: 499 (A), 499 (A), 189 with commission 37.80 (B) | Preview | Revenue ₱1,187.00, commission ₱257.36, third row rate 20% |
| Two blank-time 60-minute rows, same therapist and day | Import | Starts 1:00 PM and 2:00 PM |
| Blank row, then 15:30 row of 30 min, then blank row | Import | 1:00 PM, 3:30 PM, 4:00 PM |
| Amount 399, commission blank | Import | Commission ₱87.78 |
| Amount "1,000", commission blank | Import | Commission ₱220.00 |
| File imported once, uploaded again with one new row | Confirm | 1 created, 1 skipped |
| One bad row among 100 | Preview | Nothing can be imported |
| Commission 600 on amount 499 | Preview | Row error |
| Two therapists with the same first name | Row uses the first name | "matches more than one account" |
| Two rows with blank customer | Import | Both on the walk-in record; it appears in no customer group |
| Pedicure row, amount 189, commission 37.80, service switched off | Import | Accepted; rate stored 0.2000; `booked_online` false |
| Receptionist | Opens import | Refused |
