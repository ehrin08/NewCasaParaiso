# Data model

What the current app stores after all its schema changes, which tables to keep, and the smaller Postgres schema to build. Rules the data must obey are in [invariants](invariants.md). Diagrams are in [erd](erd.md). Starting rows are in [seeds](seeds/README.md).

Where to look: `08-reference-source/database/migrations/`, `08-reference-source/app/Models/`.

## 1. Every current table, with a verdict

45 tables. The last column is the name in the new schema (section 4), which also has two new tables: `booking_attempts` and `membership_renewals`.

| Table | Verdict | Reason | New name |
| --- | --- | --- | --- |
| `users` | KEEP | Everyone who signs in | `profiles`, with sign-in data in Supabase Auth |
| `customer_profiles` | KEEP | Customers, with or without an account | `customers` |
| `staff_profiles` | KEEP | Therapist details and booking switch | `therapists` |
| `services` | KEEP | Treatment menu | `services` |
| `staff_services` | KEEP | Which therapist can do which service | `therapist_services` |
| `addons` | KEEP | Extras menu | `addons` |
| `application_settings` | KEEP | One row of owner-editable settings | `settings` |
| `operating_hour_rules` | KEEP | Closures, special hours, partial closures | `operating_hour_rules` |
| `staff_schedule_weeks` | KEEP | Weekly roster header, draft and publish state | `roster_weeks` |
| `staff_schedule_shifts` | KEEP | Shifts in a roster week | `roster_shifts` |
| `staff_schedule_exceptions` | KEEP | One-date change for one therapist | `schedule_exceptions` |
| `appointments` | KEEP | Booked visits | `appointments` |
| `appointment_addons` | KEEP | Add-on price snapshot per visit | `appointment_addons` |
| `appointment_status_logs` | KEEP | Status history | `appointment_status_logs` |
| `transactions` | KEEP | Payments | `payments` |
| `transaction_adjustments` | KEEP | Discount lines on a payment | `payment_discounts` |
| `therapist_commissions` | KEEP | Commission earned, adjusted, paid out | `commissions` |
| `rfm_segments` | KEEP | Customer group rules | `customer_groups` |
| `promotion_suggestions` | KEEP | Rewards, minus three unused columns | `rewards` |
| `membership_tiers` | KEEP | Gold and Platinum benefits | `membership_tiers` |
| `customer_memberships` | KEEP | Issued cards | `memberships` |
| `membership_referral_credits` | OPTIONAL | Peso credit from referrals. Printed on the cards, so **ASK CLIENT** | `referral_credits` |
| `membership_perk_usages` | KEEP | Birthday treat used, once a year | `membership_perk_usages` |
| `gift_vouchers` | KEEP | Prepaid vouchers | `gift_vouchers` |
| `feedback` | KEEP | One rating and comment per visit | `feedback` |
| `staff_attendances` | KEEP | One time-in and time-out per therapist per date | `attendance_days` |
| `staff_attendance_events` | SIMPLIFY | Attendance history. Also takes over the scan record | `attendance_events` |
| `staff_attendance_scan_requests` | SIMPLIFY | Built for an approval step that no longer exists. Only the "one use per code" rule matters | merged into `attendance_events` |
| `notifications` | SIMPLIFY | Generic format, but only one kind exists: a new online booking | `notifications` |
| `password_reset_tokens` | SIMPLIFY | Supabase Auth does this | none |
| `sessions` | SIMPLIFY | Same | none |
| `feedback_topics` | OPTIONAL | Topic tags found in comments. Useful only with many reviews | `feedback_topics` |
| `feedback_sentiment_runs` | OPTIONAL | Audit of labelling attempts. Written, never shown on a screen | none |
| `feedback_annotations` | OPTIONAL | Admin's manual label review | none, or `feedback_reviews` |
| `system_error_reports` | OPTIONAL | Grouped errors. A free hosted error tracker does this | none |
| `system_error_occurrences` | OPTIONAL | Single error events, kept 30 days | none |
| `staff_weekly_schedules` | DROP | Old repeating hours per therapist, used only until the first roster is published. The new app has the weekly roster only | none |
| `closed_dates` | DROP | Replaced by `operating_hour_rules`. No code reads it | none |
| `promotion_rules` | DROP | Replaced by the add-on on the customer group. No code writes it | none |
| `cache`, `cache_locks` | DROP | Framework cache storage | none |
| `jobs`, `job_batches`, `failed_jobs` | DROP | Framework queue. The current app runs work immediately, so they stay empty | none |
| `migrations` | DROP | Framework bookkeeping. Your tool makes its own | none |

## 2. How to read section 3

- Every table has `id bigint` primary key unless stated. Business tables also have `created_at` and `updated_at`, both nullable timestamps.
- "text" means up to 255 characters unless a length is given. "long text" has no practical limit.
- Money is `numeric(10,2)` pesos. Booleans are true booleans in Postgres.
- "Null" shows whether the column may be empty. "Delete" shows what happens to this row when the row it points at is deleted.
- Status columns are plain text. The database does not check the values; the app does.

Three things differ from Postgres and will bite during a data move:

| Difference | What to do |
| --- | --- |
| Text comparison in the current database ignores upper and lower case, also in unique indexes | Store emails in lower case and codes in upper case, and make unique indexes on `lower(...)`. Look for clashes before loading |
| Date-times are stored without a zone and mean **Manila time** | Load into `timestamptz` with `value AT TIME ZONE 'Asia/Manila'`. Do not treat them as UTC |
| Closing at midnight is stored as `00:00` plus an "ends next day" flag | See `ends_next_day` below |

## 3. The current schema, table by table

### People

**users**

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `name` | text | no | | | Display name |
| `email` | text | no | | unique | Sign-in email, lower case |
| `google_id` | text | yes | | unique | Google account id when linked |
| `email_verified_at` | timestamp | yes | | | Null means not verified, so no access to any workspace |
| `password` | text | yes | | | Hash. Null means Google only, or invited and not set up |
| `role` | text | no | `customer` | index | `super_admin`, `admin`, `staff` (therapist), `receptionist`, `customer` |
| `phone` | text | yes | | | Phone |
| `is_active` | boolean | no | true | index | False blocks sign-in and ends access |
| `photo_path` | text | yes | | | Staff portrait file |
| `public_title` | text(80) | yes | | | Title on the public team chart |
| `public_bio` | text(280) | yes | | | Short bio on the chart |
| `org_chart_tier` | text(20) | yes | | | `owner`, `leadership`, `team` |
| `org_chart_order` | smallint | no | 0 | | Order inside a tier |
| `show_on_org_chart` | boolean | no | false | | Admin decides who is shown |
| `remember_token` | text(100) | yes | | | Framework "remember me" token |

No soft delete. User rows are never deleted by the app.

**customer_profiles**

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `user_id` | bigint | yes | | unique, FK users, cascade | Null means a guest customer |
| `guest_name`, `guest_phone` | text, text(50) | yes | | | Name and phone when there is no account |
| `customer_code` | text | no | | unique | `CP-` plus 8 characters. `IMPORT-WALKIN` is one shared record for imported walk-ins |
| `birth_date` | date | yes | | | Used by the birthday treat. **No screen fills it in**, so the treat cannot work today |
| `address`, `notes` | long text | yes | | | Contact details and staff notes |
| `contact_preference` | text | yes | | | `email`, `sms`, `phone` |
| `online_booking_blocked_at` | timestamp | yes | | | Set when staff pause this customer's online booking |
| `online_booking_block_reason` | text(500) | yes | | | Why |
| `online_booking_blocked_by` | bigint | yes | | FK users, set null | Who |
| `first_visit_at` | timestamp | yes | | | Never written. Derive it from payments or visits |
| `deleted_at` | timestamp | yes | | | Soft delete |

**staff_profiles** (therapists only)

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `user_id` | bigint | no | | unique, FK users, cascade | The therapist's account |
| `staff_type` | text(50) | no | `therapist` | index | Only one value exists |
| `position`, `specialization` | text | yes | | | Shown to staff |
| `bio` | long text | yes | | | Internal bio |
| `hire_date` | date | yes | | | |
| `is_bookable` | boolean | no | true | index | False hides the therapist from booking |
| `deleted_at` | timestamp | yes | | | Soft delete, set when the role changes away from therapist |

### Catalogue and settings

**services**: `name` text; `slug` text unique; `description` long text null; `photo_path` text null; `duration_minutes` integer; `price` money; `is_active` boolean default true, index; `deleted_at` null (no screen uses it; services are switched off).

**staff_services**: `staff_profile_id` FK cascade; `service_id` FK cascade; unique on the pair.

**addons**: `code` text unique, never changes; `name` text; `description` long text null; `duration_minutes` integer default 0; `price` money; `is_active` boolean default true, index.

**application_settings** (one row, `id = 1`)

| Column | Type | Null | Default | Meaning |
| --- | --- | --- | --- | --- |
| `business_name` | text | no | | Public name |
| `contact_email`, `contact_phone` | text, text(50) | yes | | Public contact |
| `business_address`, `location_landmarks` | long text | yes | | Location |
| `facebook_url`, `messenger_url`, `map_url` | text(2048) | yes | | Links, https only |
| `company_history` | long text | yes | | Public story |
| `organization_chart` | json | yes | | **Retired.** The chart now comes from `users` |
| `default_payment_method` | text(50) | no | `Cash` | Pre-selected method |
| `promotion_voucher_validity_days` | smallint | yes | 90 | Reward life. Null means never expires |
| `gift_voucher_denominations` | json | yes | | Quick-pick amounts |
| `gift_voucher_default_expiry_months` | smallint | yes | 6 | Default voucher life |
| `gift_voucher_combinable` | boolean | no | false | Allow a voucher with other benefits |
| `opens_at`, `closes_at` | time | yes | | Default hours. Null falls back to 1:00 PM and 11:00 PM |
| `updated_by` | bigint | yes | | FK users, set null |

### Hours and rosters

**operating_hour_rules**: `type` text(32) (`closed`, `special_hours`, `partial_closure`); `starts_on` date; `ends_on` date null (null means until further notice); `start_time`, `end_time` time null (both null for `closed`); `reason` text; `created_by` FK users set null. Index on the two dates.

**staff_schedule_weeks**: `week_start_date` date unique (a Sunday); `published_at` timestamp null, index; `published_by` FK users set null; `draft_initialized_at` timestamp null; `revision` bigint default 0 (goes up on each change, to catch two editors).

**staff_schedule_shifts**: `staff_schedule_week_id` FK cascade; `staff_profile_id` FK cascade; `version` text(16) (`draft`, `published`); `schedule_date` date; `start_time`, `end_time` time; `ends_next_day` boolean default false.

**staff_schedule_exceptions**: `staff_profile_id` FK cascade; `exception_date` date, index; `exception_type` text (`available`, `unavailable`); `start_time`, `end_time` time null (both empty on `unavailable` means the whole day); `ends_next_day` boolean default false; `reason` long text null; `created_by` FK users set null.

**staff_weekly_schedules**: `staff_profile_id` FK cascade; `day_of_week` smallint (0 is Sunday); `start_time`, `end_time` time; `ends_next_day` boolean default false; `is_available` boolean default true.

**closed_dates** (retired): `closed_on` date unique; `reason` text; `created_by` FK users set null. Its rows were copied into `operating_hour_rules`.

`ends_next_day` is only ever true with an end time of `00:00`. It says "closes at midnight".

### Visits

**appointments**

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `appointment_number` | text | no | | unique | `APT-0001` and up |
| `customer_profile_id` | bigint | no | | FK, **restrict** | Who |
| `service_id` | bigint | no | | FK, **restrict** | What |
| `staff_profile_id` | bigint | yes | | FK, set null | Assigned therapist |
| `preferred_staff_profile_id` | bigint | yes | | FK, set null | Therapist the customer asked for, if any |
| `promotion_suggestion_id` | bigint | yes | | FK, set null | Reward used on this visit |
| `requested_start_at` | timestamp | no | | index | Old request time. Always equal to the start now |
| `scheduled_start_at`, `scheduled_end_at` | timestamp | yes | | index | The reservation. End includes add-on minutes |
| `status` | text | no | | index | `confirmed`, `completed`, `cancelled`, `no_show` |
| `customer_notes`, `internal_notes` | long text | yes | | | Internal notes are for staff only |
| `confirmed_at`, `completed_at`, `cancelled_at` | timestamp | yes | | | When each status was set |
| `cancelled_by`, `created_by`, `updated_by` | bigint | yes | | FK users, set null | Who did it |

**appointment_addons**: `appointment_id` FK cascade; `addon_code` text, index (no foreign key); `addon_name` text; `price` money (0 when free through a reward); `duration_minutes` integer default 0. Unique on appointment and code.

**appointment_status_logs**: `appointment_id` FK cascade; `from_status` text null; `to_status` text, index; `changed_by` FK users set null; `reason` long text null.

### Money

**transactions** (payments)

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `transaction_number` | text | no | | unique | `TRX-0001` and up |
| `customer_profile_id` | bigint | no | | FK, **restrict** | Who paid |
| `appointment_id` | bigint | yes | | FK, set null | The visit, if any. Not unique |
| `service_id` | bigint | yes | | FK, set null | Service sold |
| `gross_amount` | money | yes | | | Before benefits. Null on payments with no visit and no voucher |
| `discount_amount` | money | no | 0 | | Member benefits and referral credit |
| `amount` | money | no | | | **Net amount**: gross minus discount. This is revenue |
| `customer_membership_id` | bigint | yes | | FK, set null | Card that gave the discount |
| `gift_voucher_id` | bigint | yes | | FK, set null | Voucher redeemed |
| `gift_voucher_applied` | money | no | 0 | | Part of the net covered by the voucher |
| `amount_due` | money | yes | | | Net minus voucher. Null means "same as `amount`" |
| `payment_status` | text | no | | index | `unpaid`, `partial`, `paid`, `refunded`, `void` |
| `payment_method` | text | yes | | | `Cash`, `GCash`, `Bank transfer`, `Other` |
| `paid_at` | timestamp | yes | | index | When paid |
| `recorded_by` | bigint | no | | FK users, **restrict** | First person who recorded it |
| `notes` | long text | yes | | | |
| `import_reference` | text(64) | yes | | unique | Marks imported history so it cannot load twice |

**transaction_adjustments**: `transaction_id` FK cascade; `type` text (`service_discount`, `addon_discount`, `vip_room`, `birthday_treat`, `referral_credit`); `label` text; `amount` money, positive.

**therapist_commissions**

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `staff_profile_id`, `appointment_id`, `transaction_id` | bigint | no | | FK, **restrict** | Who earned it, for what |
| `primary_transaction_id` | bigint | yes | | unique, FK transactions, restrict | Filled on earning rows only, so each payment earns once |
| `adjusts_commission_id` | bigint | yes | | FK self, restrict | The paid commission this row corrects |
| `commission_type` | text(30) | no | | index | `earning`, `adjustment` |
| `status` | text(30) | no | `pending` | index | `pending`, `paid` |
| `basis_amount` | money | no | | | Net amount used |
| `commission_rate` | numeric(5,4) | no | | | Rate used, for example 0.2200 |
| `commission_amount` | money | no | | | Can be negative on an adjustment |
| `earned_at` | timestamp | no | | index | |
| `paid_at` | timestamp | yes | | index | Payout date |
| `paid_by` | bigint | yes | | FK users, set null | |
| `notes` | long text | yes | | | |

### Customer groups and rewards

**rfm_segments**: `name` text; `preset_key` text null unique; `priority` integer default 0, index; `description` long text null; `addon_code` text null, index; `recommended_membership_tier_id` FK set null; `r_score_min`, `r_score_max`, `f_score_min`, `f_score_max`, `m_score_min`, `m_score_max` smallint null (1 to 5, null means any); `is_active` boolean default true, index. **Unused:** `recency_min_days`, `recency_max_days`, `frequency_min`, `frequency_max` (integer null), `monetary_min`, `monetary_max` (money null).

**promotion_suggestions** (rewards)

| Column | Type | Null | Default | Key / delete | Meaning |
| --- | --- | --- | --- | --- | --- |
| `customer_profile_id` | bigint | no | | FK, **restrict** | Who |
| `rfm_segment_id` | bigint | yes | | FK, set null | Group that earned it |
| `generation_key` | text(64) | yes | | unique | Hash of the payment that created it, so one payment gives at most one reward |
| `recency_days`, `frequency_count` | integer | yes | | | Customer's numbers at that moment |
| `monetary_total` | money | yes | | | Same |
| `r_score`, `f_score`, `m_score` | smallint | yes | | | Same |
| `suggested_offer` | text | no | | | Text shown, for example "Complimentary Ventosa add-on voucher" |
| `addon_code` | text | yes | | index | Free add-on |
| `status` | text | no | | index | `suggested`, `applied`, `dismissed` (`reviewed` is retired) |
| `applied_at`, `dismissed_at` | timestamp | yes | | | |
| `expires_at` | timestamp | yes | | index | Null means never |
| `notes` | long text | yes | | | |
| `promotion_rule_id`, `reviewed_by`, `reviewed_at` | | yes | | FK, set null | **Unused** |

**promotion_rules** (retired): `rfm_segment_id` FK cascade; `name` text; `description` long text null; `suggested_offer` text; `addon_code` text null; `is_active` boolean; `deleted_at`.

### Memberships and gift vouchers

**membership_tiers**: `name` text; `code` text unique; `rank` smallint default 0, index; `stars` smallint default 0; `description` long text null; `service_discount_percent`, `addon_discount_percent` numeric(5,2) default 0; `addon_discount_codes` json null; `vip_room_price` money null; `birthday_treat_label`, `birthday_treat_addon_code` text null; `birthday_treat_service_id` FK services set null; `referral_reward_amount` money default 0; `validity_months` smallint default 12; `is_active` boolean default true, index.

**customer_memberships**: `customer_profile_id` FK cascade; `membership_tier_id` FK **restrict**; `card_number` text unique (`CPBWS-0001` and up, editable, up to 40 characters); `issued_at` date; `valid_until` date, index (last valid day); `status` text default `active`, index (`active`, `cancelled`; "expired" is worked out from the date); `issued_by` FK users set null; `referred_by_customer_profile_id` FK set null; `cancelled_at` timestamp null; `cancelled_by` FK users set null; `notes` long text null.

**membership_referral_credits**: `customer_profile_id` FK cascade; `customer_membership_id` FK cascade; `amount` money; `used_transaction_id` FK set null; `used_at` timestamp null, index.

**membership_perk_usages**: `customer_membership_id` FK cascade; `transaction_id` FK set null; `perk` text (`birthday`); `amount` money default 0; `used_at` timestamp.

**gift_vouchers**: `code` text unique; `value` money; `status` text default `active`, index (`active`, `redeemed`, `void`; "expired" is worked out); `issued_at` timestamp; `expires_at` date null, index; `purchaser_name` text null; `purchaser_customer_profile_id` FK set null; `sale_payment_method` text null; `sold_by` FK users set null; `redeemed_transaction_id` FK set null; `redeemed_at` timestamp null; `applied_amount`, `forfeited_amount` money null; `voided_at` timestamp null; `voided_by` FK users set null; `void_reason` text null; `notes` long text null.

### Feedback

**feedback**: `customer_profile_id` FK **restrict**; `appointment_id` FK set null, **unique**; `service_id` FK set null; `rating` smallint 1 to 5, index; `comment` long text null; `is_anonymous` boolean default false; `sentiment_label` text, index (`positive`, `neutral`, `negative`); `sentiment_score` numeric(5,2) null; `sentiment_analysis_version` text(32) null; `sentiment_source` text(16) default `rules` (`rules`, `model`, `reviewed`); `sentiment_confidence` numeric(5,4) null; `sentiment_evidence` json null; `submitted_at` timestamp, index.

**feedback_topics**: `feedback_id` FK cascade; `topic_key` text(64); `polarity` text(16); `matched_terms` json null. Unique on all three keys.

**feedback_sentiment_runs**: `feedback_id` FK cascade; `source`, `label` text(16); `classifier_version` text(64); `score` numeric(5,2), `confidence` numeric(5,4), `evidence` json, all null; `is_authoritative` boolean default false.

**feedback_annotations**: `feedback_id` FK cascade; `reviewer_id` FK users restrict; `label`, `language` text(16); `topics` json null; `status` text; `notes` long text null; `adjudicated_at` timestamp null. Unique on feedback and reviewer. **Known fault:** the review form stays open after a review, so the same admin saving a second time hits this unique rule and gets an error. If you build it, update the existing row.

### Attendance and alerts

**staff_attendances**: `staff_profile_id` FK **restrict**; `attendance_date` date, index; `time_in_at`, `time_out_at` timestamp null, index. Unique on therapist and date.

**staff_attendance_events**: `staff_attendance_id` FK restrict; `staff_profile_id` FK restrict; `scan_request_id` FK set null; `event_type` text(30) (`time_in`, `time_out`); `source` text(30) (`auto_verified_qr`, `admin_correction`); `occurred_at` timestamp; `recorded_by` FK users set null; `reason` long text null.

**staff_attendance_scan_requests**: `staff_profile_id` FK restrict; `attendance_date` date; `qr_bucket` text(20) (the code's minute); `scanned_at`, `expires_at` timestamp; `status` text(20) default `pending` (always `confirmed` now); `resolution` text(20) null; `reviewed_by`, `reviewed_at` null and unused. Unique on therapist and code minute.

**notifications**: `id` uuid; `type` text; `notifiable_type` text and `notifiable_id` bigint (always a user); `data` JSON text (appointment id and number, customer name, service name, therapist name, start time); `read_at` timestamp null.

### Technical tables

**system_error_reports**: `reference` uuid unique; `fingerprint` text(64) unique; `http_status` smallint; `category` text(40); `exception_class` text null; `message` encrypted text null; `source_file` text(1024) null; `source_line` integer null; `stack_frames` encrypted text null; `occurrence_count` bigint; `last_request_id`, `last_route_name`, `last_request_method`, `last_request_path`, `last_user_id`; `first_seen_at`, `last_seen_at`; `resolved_by`, `resolved_at`.

**system_error_occurrences**: `system_error_report_id` FK cascade; `request_id` uuid unique; `route_name`; `request_method`; `request_path`; `user_id` FK set null; `occurred_at`.

**password_reset_tokens**: `email` primary key, `token`, `created_at`. **sessions**: `id` primary key, `user_id`, `ip_address`, `user_agent`, `payload`, `last_activity`. **cache**: `key`, `value`, `expiration`. **cache_locks**: `key`, `owner`, `expiration`. **jobs**: `queue`, `payload`, `attempts`, `reserved_at`, `available_at`, `created_at`. **job_batches**: `name`, four counters and lists, `options`, `cancelled_at`, `created_at`, `finished_at`. **failed_jobs**: `uuid`, `connection`, `queue`, `payload`, `exception`, `failed_at`. **migrations**: `migration`, `batch`.

## 4. Schema for the new app

30 tables, for Postgres on Supabase, as chosen in the [recommended stack](../07-free-stack/recommendation.md). Tables and working functions live in the schema `app`, which the API does not expose. The API exposes only the schema `api`, which holds thin functions. Who may call what is in [accounts and security](../03-rules/accounts-and-security.md#how-data-access-is-protected).

Column names stay the same as today unless listed here.

### Old name to new name

| Old | New | Why |
| --- | --- | --- |
| `users` | `profiles` | Supabase keeps sign-ins in its own `auth.users`. A profile has the same id |
| role value `staff` | `therapist` | "Staff" wrongly suggests receptionists too |
| `staff_profiles`, `staff_profile_id` | `therapists`, `therapist_id` | Same |
| `customer_profiles`, `customer_profile_id` | `customers`, `customer_id` | Guests have no user, so this is the customer itself |
| `customer_profiles.birth_date` | `birth_month`, `birth_day` | The birthday treat needs no year. Keep less personal data |
| `transactions`, `transaction_id`, `transaction_number` | `payments`, `payment_id`, `payment_number` | "Transaction" also means a database transaction |
| `transactions.amount` | `net_amount` | Says which amount it is |
| `transaction_adjustments` | `payment_discounts` | Every row is a discount |
| `rfm_segments` | `customer_groups` | Matches the screen |
| `rfm_segments` recency, frequency and monetary columns | `min_days_since_visit` to `max_total_spent` | Says what each number means |
| `promotion_suggestions`, `suggested_offer` | `rewards`, `offer_text` | It is a real reward, not a suggestion |
| reward status `suggested` | `available` | Clearer. `applied` and `dismissed` stay. Lifecycle is in [customer groups and rewards](../03-rules/customer-groups-and-rewards.md) |
| `customer_memberships` | `memberships` | Shorter |
| `membership_referral_credits`, `used_transaction_id` | `referral_credits`, `used_payment_id` | Shorter |
| `application_settings`, `promotion_voucher_validity_days` | `settings`, `reward_validity_days` | Reward is not a gift voucher |
| `scheduled_start_at`, `scheduled_end_at` | `starts_at`, `ends_at` | Only one pair remains |
| `staff_schedule_weeks`, `staff_schedule_shifts` | `roster_weeks`, `roster_shifts` | Matches the screen |
| `staff_attendances`, `staff_attendance_events` | `attendance_days`, `attendance_events` | Same |

### Left out

| Column or value | Why |
| --- | --- |
| `users.google_id`, `password`, `email_verified_at`, `remember_token` | Supabase Auth holds them |
| Payment status `partial` | It never said how much was received. The new app has `unpaid`, `paid`, `refunded`, `void` |
| `staff_weekly_schedules` | The weekly roster is the only source of working hours. With no published roster, nobody can be booked |
| `appointments.requested_start_at` | Copy of the start time |
| `customer_profiles.first_visit_at` | Never written |
| `staff_profiles.staff_type` | One value |
| `services.deleted_at` | No screen deletes a service |
| `promotion_suggestions.promotion_rule_id`, `reviewed_by`, `reviewed_at` | Not used |
| `application_settings.organization_chart` | Retired |
| `gift_vouchers.redeemed_transaction_id` | `payments.gift_voucher_id` already says it, and two links can disagree |
| `ends_next_day` everywhere | Rule: an end time of `00:00` means midnight at the end of that date |

### Added

| Table or column | Why |
| --- | --- |
| `profiles.legacy_id` | The old user id, used only while [old data is moved](../07-free-stack/cutover-from-hostinger.md). Empty for new people |
| `profiles.anonymized_at`, `sign_in_deleted_at` | Account deletion has two steps. These show which sign-ins still have to be deleted |
| `appointments.booked_online` | True only when the customer booked it online. The limit of 2 upcoming bookings counts only these |
| `appointments.service_name`, `service_price` | The current app copies add-on prices onto the visit but not the service price, so a price change alters unpaid older visits |
| `booking_attempts` | Counts online booking tries, including refused ones |
| `payments.first_paid_at` | Set once, when the payment first becomes paid, and never cleared. Benefits, voucher and reward are considered only while it is empty |
| `memberships.cancel_reason` | Staff must say why a card was cancelled |
| `membership_renewals` | History of renewals. Today only the last end date is kept |
| `membership_perk_usages.perk_year` | Lets a unique rule allow one birthday treat per card per year |
| `rewards.group_name` | Name of the group when the reward was given, so a later rename does not change history |
| `rewards.given_by` | The staff member who gave a reward by hand from the lapsed customers list. Empty for rewards from a payment |
| `settings.commission_rate` | Fixed in the old code. Make it editable. New commissions copy it |
| `attendance_events.code_minute` | Carries over the "one use per code" rule from the scan table |

### Values to convert when loading old data

| New value | From |
| --- | --- |
| `profiles.id` | The new sign-in's uuid. Put the old id in `legacy_id` and translate every user reference through it |
| Other ids | Keep the old number. Then move each sequence past the highest id (see the end of the SQL) |
| `appointments.booked_online` | True when `created_by` is the customer's own user |
| `appointments.service_name`, `service_price` | The service's name and price today. Finished visits keep their real amounts on the payment |
| Payment `partial` | `unpaid`, with no method and no paid date. Copy the old method and date into `notes` |
| `payments.first_paid_at` | `paid_at`, for paid and refunded rows. For any other row that already has a discount line, a voucher or a commission: its created time, so it is never priced twice |
| `payments.gross_amount`, `amount_due` | When empty: the net amount |
| `rewards.created_at` | **The old date, never the load date.** See rule R2 in [invariants](invariants.md) |
| `rewards.source_payment_id` | Compute SHA-256 of `paid-transaction|` plus each old payment id, and match it to `generation_key` |
| `rewards.group_name` | The group's name today, or "Unknown" when the link is empty |
| Reward status `reviewed`, if any | `available` |
| Attendance source `auto_verified_qr` | `verified_scan` |
| `birth_month`, `birth_day` | From `birth_date`, if any row has one. Drop the year |

### Postgres definition

Checked by reading only. **It has not been run.** Run it first on an empty test project. The order matters: each table comes after the tables it points at. Overlap and cross-column rules are in [invariants](invariants.md); add them after this script.

Part 1: schemas and helpers.

```sql
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create schema app;  -- tables and working functions, NOT exposed by the API
create schema api;  -- thin functions, the only exposed schema

-- New functions are open to everyone by default. Close that for all schemas.
-- This must not have "in schema": a per-schema version does not undo the default.
alter default privileges revoke execute on functions from public;

revoke all on schema app, api from public;
grant usage on schema app, api to anon, authenticated, service_role;

-- 7 becomes 0007, 12345 stays 12345
create function app.pad4(n bigint) returns text
language sql immutable set search_path = '' as $$
  select lpad(n::text, greatest(4, length(n::text)), '0');
$$;

create function app.new_customer_code() returns text
language sql volatile set search_path = '' as $$
  select 'CP-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 8));
$$;

create sequence app.appointment_number_seq;
create sequence app.payment_number_seq;
create sequence app.card_number_seq;
```

Part 2: people.

```sql
create table app.profiles (
  -- Same value as auth.users.id. No foreign key on purpose: the profile must stay
  -- when the sign-in is deleted, because visits and history point at it.
  id uuid primary key,
  legacy_id bigint unique,
  name varchar(255) not null,
  email text not null,                       -- copy of the sign-in email
  phone varchar(50),
  role text not null default 'customer'
    check (role in ('super_admin','admin','receptionist','therapist','customer')),
  is_active boolean not null default true,
  -- OPTIONAL: public team page
  photo_path text,
  public_title varchar(80),
  public_bio varchar(280),
  org_chart_tier text check (org_chart_tier in ('owner','leadership','team')),
  org_chart_order smallint not null default 0,
  show_on_org_chart boolean not null default false,
  anonymized_at timestamptz,
  sign_in_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_unique on app.profiles (lower(email));
create unique index profiles_one_super_admin on app.profiles (role) where role = 'super_admin';

create table app.customers (
  id bigint generated by default as identity primary key,
  user_id uuid unique references app.profiles(id) on delete restrict,  -- null = guest
  guest_name varchar(255),
  guest_phone varchar(50),
  customer_code text not null unique default app.new_customer_code(),
  birth_month smallint check (birth_month between 1 and 12),
  birth_day smallint,
  address text,
  contact_preference text check (contact_preference in ('email','sms','phone')),
  notes text,                                -- staff only, never shown to the customer
  online_booking_blocked_at timestamptz,
  online_booking_block_reason varchar(500),
  online_booking_blocked_by uuid references app.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_birthday_both check ((birth_month is null) = (birth_day is null)),
  constraint customers_birthday_real check (
    birth_day between 1 and case
      when birth_month = 2 then 29
      when birth_month in (4, 6, 9, 11) then 30
      else 31 end
  )
);

create table app.therapists (
  id bigint generated by default as identity primary key,
  user_id uuid not null unique references app.profiles(id) on delete restrict,
  position text,
  specialization text,
  bio text,
  hire_date date,
  is_bookable boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.booking_attempts (
  id bigint generated by default as identity primary key,
  user_id uuid not null references app.profiles(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index booking_attempts_recent on app.booking_attempts (user_id, attempted_at desc);
```

Part 3: catalogue and settings.

```sql
create table app.services (
  id bigint generated by default as identity primary key,
  name varchar(255) not null,
  slug text not null unique,
  description text,
  photo_path text,
  duration_minutes integer not null check (duration_minutes between 15 and 480),
  price numeric(10,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.therapist_services (
  therapist_id bigint not null references app.therapists(id) on delete cascade,
  service_id bigint not null references app.services(id) on delete cascade,
  primary key (therapist_id, service_id)
);

create table app.addons (
  id bigint generated by default as identity primary key,
  code text not null unique check (code = lower(code)),  -- never changes
  name varchar(255) not null,
  description text,
  duration_minutes integer not null default 0 check (duration_minutes between 0 and 480),
  price numeric(10,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.membership_tiers (
  id bigint generated by default as identity primary key,
  code text not null unique,
  name varchar(255) not null,
  rank smallint not null default 0,
  stars smallint not null default 0 check (stars between 0 and 5),
  description text,
  service_discount_percent numeric(5,2) not null default 0
    check (service_discount_percent between 0 and 100),
  addon_discount_percent numeric(5,2) not null default 0
    check (addon_discount_percent between 0 and 100),
  addon_discount_codes jsonb not null default '[]',
  vip_room_price numeric(10,2) check (vip_room_price >= 0),
  birthday_treat_label text,
  birthday_treat_addon_code text references app.addons(code),
  birthday_treat_service_id bigint references app.services(id),
  referral_reward_amount numeric(10,2) not null default 0 check (referral_reward_amount >= 0),
  validity_months smallint not null default 12 check (validity_months between 1 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tiers_one_birthday_treat
    check (birthday_treat_addon_code is null or birthday_treat_service_id is null)
);
create unique index membership_tiers_name_unique on app.membership_tiers (lower(name));

create table app.settings (
  id smallint primary key default 1 check (id = 1),
  business_name text not null,
  contact_email text,
  contact_phone varchar(50),
  business_address text,
  location_landmarks text,
  facebook_url text,
  messenger_url text,
  map_url text,
  company_history text,
  default_payment_method text not null default 'Cash'
    check (default_payment_method in ('Cash','GCash','Bank transfer','Other')),
  commission_rate numeric(5,4) not null default 0.2200 check (commission_rate between 0 and 1),
  opens_at time not null default '13:00',
  closes_at time not null default '23:00',   -- 00:00 means midnight
  reward_validity_days smallint default 90 check (reward_validity_days > 0),  -- null = never expires
  gift_voucher_denominations jsonb not null default '[300,500,1000]',
  gift_voucher_default_expiry_months smallint default 6
    check (gift_voucher_default_expiry_months between 1 and 60),
  gift_voucher_combinable boolean not null default false,
  updated_by uuid references app.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint settings_close_after_open check (closes_at > opens_at or closes_at = time '00:00')
);
```

Part 4: hours and rosters.

```sql
create table app.operating_hour_rules (
  id bigint generated by default as identity primary key,
  type text not null check (type in ('closed','special_hours','partial_closure')),
  starts_on date not null,
  ends_on date,                              -- null = until further notice
  start_time time,
  end_time time,                             -- 00:00 means midnight
  reason varchar(255) not null,
  created_by uuid references app.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index operating_hour_rules_dates on app.operating_hour_rules (starts_on, ends_on);

create table app.roster_weeks (
  id bigint generated by default as identity primary key,
  week_start_date date not null unique,      -- a Sunday
  draft_initialized_at timestamptz,
  published_at timestamptz,
  published_by uuid references app.profiles(id) on delete set null,
  revision bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.roster_shifts (
  id bigint generated by default as identity primary key,
  roster_week_id bigint not null references app.roster_weeks(id) on delete cascade,
  therapist_id bigint not null references app.therapists(id) on delete cascade,
  version text not null check (version in ('draft','published')),
  schedule_date date not null,
  start_time time not null,
  end_time time not null,                    -- 00:00 means midnight
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index roster_shifts_week on app.roster_shifts (roster_week_id, version);
create index roster_shifts_day on app.roster_shifts (therapist_id, schedule_date, version);

create table app.schedule_exceptions (
  id bigint generated by default as identity primary key,
  therapist_id bigint not null references app.therapists(id) on delete cascade,
  exception_date date not null,
  exception_type text not null check (exception_type in ('available','unavailable')),
  start_time time,
  end_time time,                             -- 00:00 means midnight
  reason text,
  created_by uuid references app.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index schedule_exceptions_day on app.schedule_exceptions (therapist_id, exception_date);
```

Part 5: customer groups, rewards and visits.

```sql
create table app.customer_groups (
  id bigint generated by default as identity primary key,
  name varchar(255) not null,
  preset_key text unique,
  priority integer not null default 0,
  description text,
  -- fixed limits, null = no limit. A day is a full 24 hours since the last paid visit
  min_days_since_visit integer check (min_days_since_visit >= 0),
  max_days_since_visit integer check (max_days_since_visit >= 0),
  min_visits integer check (min_visits >= 0),
  max_visits integer check (max_visits >= 0),
  min_total_spent numeric(10,2) check (min_total_spent >= 0),
  max_total_spent numeric(10,2) check (max_total_spent >= 0),
  -- OPTIONAL: only if you build ranking
  r_score_min smallint, r_score_max smallint,
  f_score_min smallint, f_score_max smallint,
  m_score_min smallint, m_score_max smallint,
  reward_addon_code text references app.addons(code),
  recommended_tier_id bigint references app.membership_tiers(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index customer_groups_name_unique on app.customer_groups (lower(name));

create table app.rewards (
  id bigint generated by default as identity primary key,
  customer_id bigint not null references app.customers(id) on delete restrict,
  customer_group_id bigint references app.customer_groups(id) on delete restrict,
  group_name varchar(255) not null,          -- the group's name on that day
  source_payment_id bigint unique,           -- its foreign key is added in part 6. Null when staff gave it
  given_by uuid references app.profiles(id) on delete set null,  -- staff who gave it by hand
  addon_code text references app.addons(code),
  offer_text text not null,
  recency_days integer,
  frequency_count integer,
  monetary_total numeric(10,2),
  -- OPTIONAL: only if you build ranking
  r_score smallint, f_score smallint, m_score smallint,
  status text not null default 'available' check (status in ('available','applied','dismissed')),
  applied_at timestamptz,
  dismissed_at timestamptz,
  expires_at timestamptz,                    -- null = never
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rewards_customer on app.rewards (customer_id, status);

create table app.appointments (
  id bigint generated by default as identity primary key,
  appointment_number text not null unique
    default 'APT-' || app.pad4(nextval('app.appointment_number_seq')),
  customer_id bigint not null references app.customers(id) on delete restrict,
  service_id bigint not null references app.services(id) on delete restrict,
  service_name varchar(255) not null,        -- copied when booked or when the service is changed
  service_price numeric(10,2) not null check (service_price >= 0),
  therapist_id bigint references app.therapists(id) on delete restrict,
  preferred_therapist_id bigint references app.therapists(id) on delete set null,
  reward_id bigint references app.rewards(id) on delete restrict,
  booked_online boolean not null default false,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed'
    check (status in ('confirmed','completed','cancelled','no_show')),
  customer_notes text,
  internal_notes text,                       -- staff only, never shown to the customer
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references app.profiles(id) on delete set null,
  created_by uuid references app.profiles(id) on delete set null,
  updated_by uuid references app.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_end_after_start check (ends_at > starts_at)
);
create index appointments_customer on app.appointments (customer_id, starts_at);
create index appointments_therapist on app.appointments (therapist_id, starts_at);
create index appointments_status on app.appointments (status, starts_at);

create table app.appointment_addons (
  id bigint generated by default as identity primary key,
  appointment_id bigint not null references app.appointments(id) on delete cascade,
  addon_code text not null,
  addon_name varchar(255) not null,
  price numeric(10,2) not null check (price >= 0),
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  created_at timestamptz not null default now(),
  unique (appointment_id, addon_code)
);

create table app.appointment_status_logs (
  id bigint generated by default as identity primary key,
  appointment_id bigint not null references app.appointments(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references app.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index appointment_status_logs_visit on app.appointment_status_logs (appointment_id);
```

Part 6: cards, vouchers and money.

```sql
create table app.memberships (
  id bigint generated by default as identity primary key,
  customer_id bigint not null references app.customers(id) on delete restrict,
  membership_tier_id bigint not null references app.membership_tiers(id) on delete restrict,
  card_number varchar(40) not null
    default 'CPBWS-' || app.pad4(nextval('app.card_number_seq')),
  issued_at date not null,
  valid_until date not null,                 -- last valid day
  status text not null default 'active' check (status in ('active','cancelled')),
  referred_by_customer_id bigint references app.customers(id) on delete set null,
  issued_by uuid references app.profiles(id) on delete set null,
  cancelled_at timestamptz,
  cancelled_by uuid references app.profiles(id) on delete set null,
  cancel_reason varchar(255),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_dates check (valid_until >= issued_at),
  constraint memberships_no_self_referral
    check (referred_by_customer_id is distinct from customer_id)
);
create unique index memberships_card_number_unique on app.memberships (lower(card_number));
create index memberships_customer on app.memberships (customer_id);

create table app.membership_renewals (
  id bigint generated by default as identity primary key,
  membership_id bigint not null references app.memberships(id) on delete restrict,
  old_valid_until date not null,
  new_valid_until date not null,
  renewed_by uuid references app.profiles(id) on delete set null,
  renewed_at timestamptz not null default now(),
  constraint renewals_move_forward check (new_valid_until > old_valid_until)
);
create index membership_renewals_card on app.membership_renewals (membership_id);

create table app.gift_vouchers (
  id bigint generated by default as identity primary key,
  code text not null unique check (code ~ '^[A-Z0-9-]+$'),
  value numeric(10,2) not null check (value >= 1),
  status text not null default 'active' check (status in ('active','redeemed','void')),
  issued_at timestamptz not null default now(),
  expires_at date,                           -- last valid day, null = never
  purchaser_name varchar(255),
  purchaser_customer_id bigint references app.customers(id) on delete set null,
  sale_payment_method text
    check (sale_payment_method in ('Cash','GCash','Bank transfer','Other')),
  sold_by uuid references app.profiles(id) on delete set null,
  redeemed_at timestamptz,
  applied_amount numeric(10,2) check (applied_amount >= 0),
  forfeited_amount numeric(10,2) check (forfeited_amount >= 0),
  voided_at timestamptz,
  voided_by uuid references app.profiles(id) on delete set null,
  void_reason varchar(255),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gift_vouchers_list on app.gift_vouchers (status, expires_at);

create table app.payments (
  id bigint generated by default as identity primary key,
  payment_number text not null unique
    default 'TRX-' || app.pad4(nextval('app.payment_number_seq')),
  customer_id bigint not null references app.customers(id) on delete restrict,
  appointment_id bigint references app.appointments(id) on delete restrict,
  service_id bigint references app.services(id) on delete restrict,
  gross_amount numeric(10,2) not null check (gross_amount >= 0),
  discount_amount numeric(10,2) not null default 0 check (discount_amount >= 0),
  net_amount numeric(10,2) not null check (net_amount >= 0),
  membership_id bigint references app.memberships(id) on delete restrict,
  gift_voucher_id bigint unique references app.gift_vouchers(id) on delete restrict,
  gift_voucher_applied numeric(10,2) not null default 0 check (gift_voucher_applied >= 0),
  amount_due numeric(10,2) not null check (amount_due >= 0),
  payment_status text not null check (payment_status in ('unpaid','paid','refunded','void')),
  payment_method text check (payment_method in ('Cash','GCash','Bank transfer','Other')),
  paid_at timestamptz,                       -- date and time, never in the future
  first_paid_at timestamptz,                 -- set once, never cleared
  recorded_by uuid not null references app.profiles(id) on delete restrict,
  notes text,
  import_reference varchar(64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index payments_import_reference_unique on app.payments (lower(import_reference));
create index payments_customer on app.payments (customer_id, paid_at);
create index payments_status on app.payments (payment_status, paid_at);

alter table app.rewards add constraint rewards_source_payment_fk
  foreign key (source_payment_id) references app.payments(id) on delete restrict;

create table app.payment_discounts (
  id bigint generated by default as identity primary key,
  payment_id bigint not null references app.payments(id) on delete cascade,
  type text not null check (type in
    ('service_discount','addon_discount','vip_room','birthday_treat','referral_credit')),
  label varchar(255) not null,
  amount numeric(10,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);
create index payment_discounts_payment on app.payment_discounts (payment_id);

-- OPTIONAL: referral credit
create table app.referral_credits (
  id bigint generated by default as identity primary key,
  customer_id bigint not null references app.customers(id) on delete restrict,
  membership_id bigint not null references app.memberships(id) on delete restrict,
  amount numeric(10,2) not null check (amount >= 0),
  used_payment_id bigint unique references app.payments(id) on delete restrict,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index referral_credits_customer on app.referral_credits (customer_id);

create table app.membership_perk_usages (
  id bigint generated by default as identity primary key,
  membership_id bigint not null references app.memberships(id) on delete restrict,
  payment_id bigint references app.payments(id) on delete restrict,
  perk text not null check (perk in ('birthday')),
  perk_year smallint not null,               -- Manila calendar year of used_at
  amount numeric(10,2) not null default 0 check (amount >= 0),
  used_at timestamptz not null,
  unique (membership_id, perk, perk_year)
);

create table app.commissions (
  id bigint generated by default as identity primary key,
  therapist_id bigint not null references app.therapists(id) on delete restrict,
  appointment_id bigint not null references app.appointments(id) on delete restrict,
  payment_id bigint not null references app.payments(id) on delete restrict,
  adjusts_commission_id bigint references app.commissions(id) on delete restrict,
  commission_type text not null check (commission_type in ('earning','adjustment')),
  status text not null default 'pending' check (status in ('pending','paid')),
  basis_amount numeric(10,2) not null,
  commission_rate numeric(5,4) not null,
  commission_amount numeric(10,2) not null,  -- may be negative on an adjustment
  earned_at timestamptz not null,
  paid_at timestamptz,
  paid_by uuid references app.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index commissions_therapist on app.commissions (therapist_id, status, earned_at);
```

Part 7: feedback, attendance and alerts.

```sql
create table app.feedback (
  id bigint generated by default as identity primary key,
  customer_id bigint not null references app.customers(id) on delete restrict,
  appointment_id bigint unique references app.appointments(id) on delete restrict,
  service_id bigint references app.services(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 5000),
  is_anonymous boolean not null default false,
  -- OPTIONAL: both stay null until sentiment labels are built
  sentiment_label text check (sentiment_label in ('positive','neutral','negative')),
  sentiment_source text check (sentiment_source in ('rules','model','reviewed')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feedback_newest on app.feedback (submitted_at);

create table app.attendance_days (
  id bigint generated by default as identity primary key,
  therapist_id bigint not null references app.therapists(id) on delete restrict,
  attendance_date date not null,
  time_in_at timestamptz,
  time_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (therapist_id, attendance_date)
);

create table app.attendance_events (
  id bigint generated by default as identity primary key,
  attendance_day_id bigint not null references app.attendance_days(id) on delete restrict,
  therapist_id bigint not null references app.therapists(id) on delete restrict,
  event_type text not null check (event_type in ('time_in','time_out')),
  source text not null check (source in ('verified_scan','admin_correction')),
  code_minute text,                          -- minute of the scanned code, null for corrections
  occurred_at timestamptz not null,
  recorded_by uuid references app.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  unique (therapist_id, code_minute)
);

create table app.notifications (
  id bigint generated by default as identity primary key,
  user_id uuid not null references app.profiles(id) on delete cascade,
  appointment_id bigint references app.appointments(id) on delete cascade,
  type text not null default 'online_booking',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_inbox on app.notifications (user_id, read_at, created_at);
```

Part 8: new sign-ins and "last changed" dates. Run once.

```sql
-- A new sign-in always becomes a customer. The role is never read from sign-up data,
-- because the person signing up controls it.
create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.profiles (id, name, email, phone)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(new.email, '@', 1)), 255),
    lower(new.email),
    left(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 50)
  );
  insert into app.customers (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

-- Keep the copied email right if the sign-in email ever changes.
create function app.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update app.profiles set email = lower(new.email)
  where id = new.id and anonymized_at is null;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function app.handle_user_email_change();

create function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
```

Part 9: lock everything. The tables need this again whenever you add one.

```sql
do $$
declare
  t text;
begin
  for t in
    select table_name from information_schema.columns
    where table_schema = 'app' and column_name = 'updated_at'
  loop
    execute format('drop trigger if exists touch_updated_at on app.%I', t);
    execute format('create trigger touch_updated_at before update on app.%I
                    for each row execute function app.touch_updated_at()', t);
  end loop;

  -- Row-level security on, with no policies: nobody reads a table directly.
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
  end loop;
end;
$$;

revoke all on all tables in schema app from public, anon, authenticated, service_role;
revoke all on all sequences in schema app from public, anon, authenticated, service_role;

-- Run this line only the first time. Later it would also take back the rights you gave.
revoke execute on all functions in schema app from public, anon, authenticated, service_role;
```

The functions still work because they run as the tables' owner. Do **not** add `force row level security`: it would lock the functions out too.

Part 10: after loading old rows, move the counters past them. Repeat the first statement for every table with an `id` that is a `bigint`.

```sql
select setval(pg_get_serial_sequence('app.appointments', 'id'),
              coalesce(max(id), 1), max(id) is not null)
from app.appointments;

-- The same for the printed numbers. Card numbers can be typed by hand, so skip other shapes.
select setval('app.appointment_number_seq', coalesce(max(n), 1), max(n) is not null)
from (select substring(appointment_number from '^APT-([0-9]+)$')::bigint as n
      from app.appointments) s;
select setval('app.payment_number_seq', coalesce(max(n), 1), max(n) is not null)
from (select substring(payment_number from '^TRX-([0-9]+)$')::bigint as n
      from app.payments) s;
select setval('app.card_number_seq', coalesce(max(n), 1), max(n) is not null)
from (select substring(card_number from '^CPBWS-([0-9]+)$')::bigint as n
      from app.memberships) s;
```

### One complete function

Every action follows this shape: a thin function in `api` that the browser's token may call, and a working function in `app` that checks everything and does the work. This example cancels a customer's own visit. The rules come from [booking and availability](../03-rules/booking-and-availability.md). **It has not been run.**

```sql
-- Shared check: signed in, email verified, active, and one of the allowed roles.
create function app.require_role(variadic p_roles text[]) returns app.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me app.profiles;
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = 'PT401';
  end if;

  select p.* into v_me
  from app.profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid() and u.email_confirmed_at is not null;

  if not found then
    raise exception 'Please confirm your email first.' using errcode = 'PT403';
  end if;
  if not v_me.is_active then
    raise exception 'This account is inactive. Please contact an administrator.'
      using errcode = 'PT403';
  end if;
  if not (v_me.role = any (p_roles)) then
    raise exception 'You do not have access to this page.' using errcode = 'PT403';
  end if;
  return v_me;
end;
$$;

-- The working function: runs with the owner's rights, so it must check everything itself.
create function app.cancel_my_appointment(p_appointment_id bigint)
returns table (id bigint, appointment_number text, status text, cancelled_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me app.profiles;
  v_customer_id bigint;
  v_visit app.appointments;
begin
  -- 1. Who is calling
  v_me := app.require_role('customer');

  -- 2. Lock order: customer first
  select c.id into v_customer_id
  from app.customers c
  where c.user_id = v_me.id and c.deleted_at is null
  for update;
  if not found then
    raise exception 'You do not have access to this page.' using errcode = 'PT403';
  end if;

  -- 3. Then the visit, and only if it is the caller's own.
  --    Someone else's visit gives the same answer as one that does not exist.
  select a.* into v_visit
  from app.appointments a
  where a.id = p_appointment_id and a.customer_id = v_customer_id
  for update;
  if not found then
    raise exception 'We could not find that appointment.' using errcode = 'PT404';
  end if;

  -- 4. Business rules, checked after the locks
  if v_visit.status <> 'confirmed' then
    raise exception 'Only an upcoming confirmed appointment can be cancelled online.'
      using errcode = 'PT409';
  end if;
  if v_visit.starts_at <= clock_timestamp() then
    raise exception 'This appointment can no longer be cancelled online because its start time has passed.'
      using errcode = 'PT409';
  end if;

  -- 5. Then the reward. Give it back with the same expiry date.
  if v_visit.reward_id is not null then
    update app.rewards r
    set status = 'available', applied_at = null
    where r.id = v_visit.reward_id and r.status = 'applied';
  end if;

  update app.appointments a
  set status = 'cancelled', cancelled_at = now(), cancelled_by = v_me.id, updated_by = v_me.id
  where a.id = v_visit.id;

  insert into app.appointment_status_logs (appointment_id, from_status, to_status, changed_by, reason)
  values (v_visit.id, 'confirmed', 'cancelled', v_me.id, 'Cancelled by customer');

  -- 6. Return only what the customer may see. No internal notes.
  return query
  select a.id, a.appointment_number, a.status, a.cancelled_at
  from app.appointments a
  where a.id = v_visit.id;
end;
$$;

-- The exposed function: no logic, and only the caller's rights.
create function api.cancel_my_appointment(p_appointment_id bigint)
returns table (id bigint, appointment_number text, status text, cancelled_at timestamptz)
language sql volatile security invoker set search_path = '' as $$
  select * from app.cancel_my_appointment(p_appointment_id);
$$;

-- Take away everything first, then give exactly what is needed.
revoke execute on function app.require_role(text[]) from public, anon, authenticated, service_role;
revoke execute on function app.cancel_my_appointment(bigint) from public, anon, authenticated, service_role;
revoke execute on function api.cancel_my_appointment(bigint) from public, anon, authenticated, service_role;

grant execute on function app.cancel_my_appointment(bigint) to authenticated;
grant execute on function api.cancel_my_appointment(bigint) to authenticated;
```

About this example:

- `require_role` gets no grant. The working function calls it as the owner.
- `set search_path = ''` means every name needs its schema in front, so nobody can slip in a look-alike table.
- The `PT` codes ask the Supabase API to answer with that HTTP status (`PT404` gives 404). Check this in its current documentation.
- The Worker calls it with the person's own access token: `supabase.schema('api').rpc('cancel_my_appointment', { p_appointment_id: 12 })`.
- In the Supabase API settings, expose `api` only. Remove `public` from the list.

### Notes on choices

- **Delete behaviour is stricter.** Business history uses `restrict`. The app never hard-deletes people, visits or payments, so a delete that would lose history should fail.
- **`by default` ids** let old ids be loaded as they are.
- **Moving old users.** Create the sign-in, then load the person. If the trigger in part 8 already exists, it has made a profile and an empty customer row for each one: update that profile, and delete the empty customer row before loading the real one. It is simpler to add the two `auth.users` triggers after the load.
- **Snapshots stay.** Add-on names and prices on a visit, discount labels on a payment, the group name on a reward and the commission rate must not follow later edits.
- **`notifications` keeps an appointment link, not a copy of names.** That also removes the customer name when an account is deleted.
- **`booking_attempts`** rows are useful for minutes only. Let the scheduled job delete those older than one day.
- **A typed card number** can be ahead of the counter. When the next number is taken, take the following one.
- **Extra indexes.** Postgres does not index foreign keys by itself. The script has the ones the main screens need. Add others only when a list is slow.
- **Optional parts** can wait: team page columns on `profiles`, score columns, `referral_credits`, `feedback_topics`, sentiment columns, error tables.
- **Statuses stay text with a check**, not database enum types, so a value can be added or removed easily.

### If you do not use Supabase Auth

Keep `profiles` and everything that points at it. Fill it from your own sign-in service, keep password hashes and Google ids in that service's tables, and replace `auth.uid()` and the `auth.users` checks with your own.
