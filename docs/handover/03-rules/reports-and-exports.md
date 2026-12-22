# Reports and exports

The numbers the spa sees, exactly how each is counted, and how lists are downloaded. All dates are Manila time.

| Part | Tag | Reason |
| --- | --- | --- |
| Revenue, commission, net, visits, customers by date range | KEEP | The owner's basic figures |
| Record lists with CSV download | KEEP | Spreadsheet work |
| Charts, previous-period comparison, customer-group table | SIMPLIFY | Start with one revenue chart and totals |
| Feedback sentiment panel, filter and column | OPTIONAL | Labels stay empty until [sentiment](feedback-and-sentiment.md) is built |
| Excel, PDF and print formats | OPTIONAL | CSV plus browser printing covers most needs |
| Separate insights data feed | OPTIONAL | No screen uses it |

Where to look: `08-reference-source/app/Services/ReportDashboard.php`, `08-reference-source/app/Services/ReportDateRange.php`, `08-reference-source/app/Services/TabularExporter.php`.

Reports are for admin and super admin only.

## Date ranges

| Choice | Covers |
| --- | --- |
| This month (default) | 1st to last day of the current month, including days still to come |
| Last month | The whole previous month |
| Last 30 days | Today and the 29 days before |
| All history | Everything |
| Custom | From and To, both inclusive; either may be empty. To must not be before From |

**Comparison period:** a range that is exactly one whole calendar month compares with the whole previous month. Any other two-ended range compares with the same number of days just before it. All history and one-ended ranges have no comparison.

**Change:** (current - previous) / previous × 100, one decimal. If the previous value is 0 or less, show "No prior activity".

## Metrics

Payment statuses in the new app are `unpaid`, `paid`, `refunded` and `void`. **Only `paid` counts as money.** The current app also has `partial`; those old rows load as `unpaid` with a note, so they are not counted.

"In range" means the Manila date of the named time falls from From to To, both included.

| Metric | Exact definition |
| --- | --- |
| Total revenue | Sum of `payments.net_amount` where `payment_status` = `paid` and `paid_at` is in range |
| Therapist commission | Sum of `commissions.commission_amount` (earnings and adjustments, `pending` and `paid`) whose payment is counted in Total revenue. The payout date is not used |
| Net after commission | Total revenue minus Therapist commission |
| Completed appointments | Count of appointments where `status` = `completed` and `starts_at` is in range |
| Unique customers | Count of different `customer_id` among those completed appointments |

- Net amount is **before** the gift voucher. A ₱499.00 visit paid partly with a ₱300.00 voucher counts as ₱499.00 revenue.
- Gift voucher sales are not service revenue. They count when redeemed, through the visit.
- A refunded or void payment leaves revenue, and its commission leaves this report.
- Imported walk-in visits share one customer, so they add at most 1 to unique customers.

## Charts and tables

| Item | Rule |
| --- | --- |
| Revenue over time | Range under 8 days: per day. Up to 90 days: 7-day blocks starting at From. Longer: per month. All history starts at the first paid day |
| Appointment status | Count and percent of `confirmed`, `completed`, `cancelled`, `no_show`, by appointment start |
| Feedback sentiment (OPTIONAL) | Count and percent of positive, neutral, negative (and unclassified if any), by submission date |
| Top services by revenue | Up to 5, paid revenue, by paid date. No service shows as "Unassigned service" |
| Customers by group | All customer records created by the cutoff, including deleted ones, excluding the walk-in record. Grouped by the [fixed limits](customer-groups-and-rewards.md), using `paid` payments of `completed` visits up to the cutoff. Columns: customers, % of total, average revenue |

- Cutoff = the end of the To date, or now if earlier.
- Average revenue = the group's paid revenue inside the range ÷ all customers in the group.
- Customers matching no group show as "Unassigned". See [customer groups](customer-groups-and-rewards.md).
- Past-date caveat: imported history creates customer records on the import day, so older cutoffs leave them out.

A category filter (All, Appointments, Transactions, Customers, Rewards, Feedback) narrows which panels show:

| Category | Panels |
| --- | --- |
| Appointments | Completed, customers, status |
| Transactions | Revenue, commission, net, top services |
| Customers | Customers, groups |
| Rewards | Groups |
| Feedback | Sentiment |

## Record tabs

Search and status filters affect the records and their export only, not the panels. 15 rows per page.

| Tab | Date filter | Status filter | Export columns |
| --- | --- | --- | --- |
| Appointments | Appointment start | appointment status | Number, Customer, Service, Staff, Appointment Date, Status |
| Transactions | Paid date | `unpaid`, `paid`, `refunded`, `void` | Number, Customer, Service, Amount, Status, Method, Paid At |
| Customers | Record creation date | active, inactive | Code, Name, Email, Phone, Joined At, Status, Appointments, Transactions, Feedback, Rewards |
| Rewards | Issue date | available, reserved, used, dismissed, expired | Customer, Customer Group, Days Since Last Paid Visit, Paid Visits, Paid Total, Reward, Status, Expires At |
| Feedback | Submission date | sentiment | Customer, Service, Rating, Sentiment, Submitted At, Comment, Anonymous (yes or no) |

Reward status words: **Available** (`available`, or **Expired** when past `expires_at`), **Reserved** (`applied` on a confirmed visit), **Used** (`applied` on a completed visit), **Dismissed** (`dismissed`).

With a date range on the Transactions tab, unpaid records drop out because they have no paid date. Anonymous feedback exports as "Anonymous customer"; the customer Feedback count leaves anonymous reviews out.

## Other exportable lists

| List | Filters | Columns |
| --- | --- | --- |
| Payments | Search, status, visit month (by appointment date, not paid date) | ID, Customer, Email, Visit date, Amount, Payment method, Status |
| Commissions | Therapist, status, earned-date range | ID, Therapist, Email, Earned date, Service, Appointment, Transaction, Type, Basis amount, Rate (%), Commission, Status, Payout date, Recorded by, Notes, Adjusts commission ID |

## Download rules

| Format | Rows | Appearance |
| --- | --- | --- |
| CSV | All matching, read page by page | Plain numbers (499.00), date-time `2026-12-22 14:05:00`, date `2026-12-22` |
| Excel | All matching, read page by page | Bold header, real numbers and dates, money `#,##0.00` |
| PDF | First 1,000 | A4 landscape, title, range and filters, generated time, record count, page numbers, ₱ amounts |
| Print | First 1,000 | Same page with Print and Close buttons |

- The API returns at most 1,000 rows per call by default. An export must keep reading pages until none are left. Work out report totals inside the database, never by adding up one page of rows.
- File name: `casa-paraiso-<list>-YYYYMMDD-HHMMSS.<ext>`.
- Over the limit: "Showing the first 1,000 of 1,001 records. Use CSV or Excel for the full list."
- Empty: "No records match these filters."
- The PDF font must be able to draw the ₱ sign.
- The current CSV has no byte-order mark, so some Excel versions show ñ wrongly. Adding one is a safe improvement.

**Formula protection:** in CSV, a text value whose first non-space character is `=`, `+`, `-` or `@` gets a leading apostrophe. In Excel files, text is written as text, never as a formula. Numeric and money columns are left as numbers.

## Dashboards

| Role | Figure | Definition |
| --- | --- | --- |
| Admin | Today's appointments | All statuses, starting today |
| Admin | Upcoming | `confirmed`, start now or later |
| Admin | Confirmed today | `confirmed`, starting today |
| Admin | Overdue | `confirmed`, start already passed |
| Admin | Today's revenue | `paid` payments dated today |
| Admin | New feedback | Submitted today |
| Admin | Available rewards | Unused and not expired |
| Admin | Lists | Next 5 confirmed visits; latest review; visits per day of the current week, Sunday to Saturday (`confirmed` and `completed`). The current app's week runs Monday to Sunday |
| Receptionist | Today, Upcoming, Customers | All statuses today; confirmed from now; all customer records |
| Receptionist | Payments today | Sum of `paid` payments dated today, the same as Today's revenue |
| Therapist | Assigned today, Upcoming, Completed today | Own confirmed today; own confirmed later than now; own completed today |
| Therapist | Commission | All-time pending, paid and net; today's list up to 6 visits |

In the current app the receptionist figure also includes partial and refunded payments. The new app counts `paid` only, for both roles.

## Test cases

Today is 22 December 2026.

| Given | When | Then |
| --- | --- | --- |
| Paid ₱499.00 and ₱649.00, unpaid ₱300.00, refunded ₱499.00, all in December; commissions 22% | This month | Revenue ₱1,148.00, commission ₱252.56, net ₱895.44 |
| Revenue ₱1,148.00, November ₱1,000.00 | This month | +14.8% |
| November revenue ₱0.00 | This month | "No prior activity" |
| This month | Compare | 1 to 30 November |
| Last 30 days | Range | 23 November to 22 December, compared with 24 October to 22 November |
| Custom 10 to 16 December | Chart | 7 daily bars; compared with 3 to 9 December |
| This month | Chart | Blocks 1-7, 8-14, 15-21, 22-28, 29-31 |
| Customer name `=1+1` | CSV export | Cell reads `'=1+1` |
| Phone `+639170000000` | CSV export | `'+639170000000` |
| Commission adjustment -₱10.00 | CSV export | -10.00, no apostrophe |
| 1,001 matching rows | PDF | 1,000 rows and the notice |
| Paid visit, net ₱499.00, ₱300.00 covered by gift voucher | Report | Revenue ₱499.00, commission ₱109.78 |
| 2,500 matching rows | CSV export | 2,500 rows |
| Receptionist | Opens reports | Refused |
