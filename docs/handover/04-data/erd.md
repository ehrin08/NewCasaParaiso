# Entity diagrams

Diagrams of the new schema, split by area. Only keys and the most important columns are shown. Full columns are in the [data model](data-model.md), and the rules are in [invariants](invariants.md).

How to read a line: `||` means exactly one, `|o` or `o|` means zero or one, `o{` means zero or many. A table that appears in several diagrams is the same table.

## 1. People and accounts

```mermaid
erDiagram
    auth_users |o--o| profiles : "signs in as"
    profiles |o--o| customers : "has account for"
    profiles ||--o| therapists : "has account for"
    profiles ||--o{ notifications : receives
    profiles ||--o{ booking_attempts : makes
    therapists ||--o{ therapist_services : offers
    services ||--o{ therapist_services : "is done by"

    auth_users {
        uuid id PK "kept by Supabase Auth"
        text email
    }
    profiles {
        uuid id PK "same as the sign-in"
        bigint legacy_id UK
        text email UK
        text role
        boolean is_active
        timestamptz anonymized_at
        timestamptz sign_in_deleted_at
    }
    booking_attempts {
        bigint id PK
        uuid user_id FK
        timestamptz attempted_at
    }
    customers {
        bigint id PK
        uuid user_id FK "null for a guest"
        text customer_code UK
        text guest_name
        smallint birth_month
        smallint birth_day
        timestamptz online_booking_blocked_at
        timestamptz deleted_at
    }
    therapists {
        bigint id PK
        uuid user_id FK
        boolean is_bookable
        timestamptz deleted_at
    }
    therapist_services {
        bigint therapist_id PK
        bigint service_id PK
    }
    services {
        bigint id PK
        text slug UK
        integer duration_minutes
        numeric price
        boolean is_active
    }
    notifications {
        bigint id PK
        uuid user_id FK
        bigint appointment_id FK
        timestamptz read_at
    }
```

A customer without a profile is a guest customer. `auth_users` stands for the table `auth.users`. The profile stays when the sign-in is deleted, so there is no foreign key between them.

## 2. Hours and rosters

```mermaid
erDiagram
    roster_weeks ||--o{ roster_shifts : contains
    therapists ||--o{ roster_shifts : works
    therapists ||--o{ schedule_exceptions : has

    roster_weeks {
        bigint id PK
        date week_start_date UK "a Sunday"
        timestamptz published_at
        bigint revision
    }
    roster_shifts {
        bigint id PK
        bigint roster_week_id FK
        bigint therapist_id FK
        text version "draft or published"
        date schedule_date
        time start_time
        time end_time
    }
    schedule_exceptions {
        bigint id PK
        bigint therapist_id FK
        date exception_date
        text exception_type "available or unavailable"
        time start_time
        time end_time
    }
    operating_hour_rules {
        bigint id PK
        text type "closed or special or partial"
        date starts_on
        date ends_on "null until further notice"
        time start_time
        time end_time
        text reason
    }
    settings {
        smallint id PK "always 1"
        time opens_at
        time closes_at
        numeric commission_rate
        numeric commission_rate
    }
```

`operating_hour_rules` and `settings` apply to the whole spa, so they have no lines.

## 3. Visits

```mermaid
erDiagram
    customers ||--o{ appointments : books
    therapists |o--o{ appointments : performs
    services ||--o{ appointments : "is booked as"
    rewards |o--o{ appointments : "is used on"
    appointments ||--o{ appointment_addons : includes
    appointments ||--o{ appointment_status_logs : records
    appointments ||--o| feedback : receives
    customers ||--o{ feedback : writes

    appointments {
        bigint id PK
        text appointment_number UK
        bigint customer_id FK
        bigint service_id FK
        bigint therapist_id FK
        bigint preferred_therapist_id FK
        bigint reward_id FK
        numeric service_price "copied value"
        boolean booked_online
        timestamptz starts_at
        timestamptz ends_at
        text status
    }
    appointment_addons {
        bigint id PK
        bigint appointment_id FK
        text addon_code "copied value"
        numeric price "copied value"
        integer duration_minutes "copied value"
    }
    appointment_status_logs {
        bigint id PK
        bigint appointment_id FK
        text from_status
        text to_status
        uuid changed_by FK
    }
    feedback {
        bigint id PK
        bigint appointment_id FK "unique"
        bigint customer_id FK
        smallint rating
        boolean is_anonymous
    }
```

A reward can link to more than one visit over time, because a cancelled visit gives it back. Only one of those visits may be confirmed or completed.

## 4. Payments and commissions

```mermaid
erDiagram
    customers ||--o{ payments : makes
    appointments |o--o{ payments : "is paid by"
    profiles ||--o{ payments : records
    payments ||--o{ payment_discounts : itemises
    payments ||--o{ commissions : earns
    appointments ||--o{ commissions : "leads to"
    therapists ||--o{ commissions : receives
    commissions |o--o{ commissions : corrects
    memberships |o--o{ payments : discounts
    gift_vouchers |o--o| payments : "is redeemed on"

    payments {
        bigint id PK
        text payment_number UK
        bigint customer_id FK
        bigint appointment_id FK
        numeric gross_amount
        numeric discount_amount
        numeric net_amount
        bigint gift_voucher_id FK "unique"
        numeric amount_due
        text payment_status
        timestamptz paid_at
        timestamptz first_paid_at
        uuid recorded_by FK
        text import_reference UK
    }
    payment_discounts {
        bigint id PK
        bigint payment_id FK
        text type
        text label
        numeric amount
    }
    commissions {
        bigint id PK
        bigint therapist_id FK
        bigint payment_id FK
        bigint adjusts_commission_id FK
        text commission_type "earning or adjustment"
        text status "pending or paid"
        numeric commission_rate
        numeric commission_amount
    }
```

## 5. Customer groups and rewards

```mermaid
erDiagram
    customer_groups |o--o{ rewards : gives
    customers ||--o{ rewards : earns
    payments |o--o| rewards : triggers
    addons |o--o{ rewards : "is the prize of"
    addons |o--o{ customer_groups : "is offered by"
    membership_tiers |o--o{ customer_groups : "is suggested to"

    customer_groups {
        bigint id PK
        text preset_key UK
        integer priority
        integer max_days_since_visit
        integer min_visits
        numeric min_total_spent
        text reward_addon_code FK
        bigint recommended_tier_id FK
    }
    rewards {
        bigint id PK
        bigint customer_id FK
        bigint customer_group_id FK
        bigint source_payment_id FK "unique"
        text group_name "copied value"
        text addon_code FK
        text status
        timestamptz expires_at
        uuid given_by FK "when given by hand"
    }
    addons {
        bigint id PK
        text code UK
        numeric price
        integer duration_minutes
    }
```

## 6. Memberships and gift vouchers

```mermaid
erDiagram
    membership_tiers ||--o{ memberships : defines
    customers ||--o{ memberships : holds
    customers |o--o{ memberships : refers
    memberships ||--o{ membership_renewals : "is extended by"
    memberships ||--o{ referral_credits : creates
    customers ||--o{ referral_credits : owns
    payments |o--o| referral_credits : uses
    memberships ||--o{ membership_perk_usages : logs
    payments |o--o{ membership_perk_usages : "is where used"
    customers |o--o{ gift_vouchers : buys

    membership_tiers {
        bigint id PK
        text code UK
        smallint rank
        numeric service_discount_percent
        smallint validity_months
    }
    memberships {
        bigint id PK
        bigint customer_id FK
        bigint membership_tier_id FK
        text card_number UK
        date issued_at
        date valid_until
        text status
        text cancel_reason
    }
    membership_renewals {
        bigint id PK
        bigint membership_id FK
        date old_valid_until
        date new_valid_until
        uuid renewed_by FK
    }
    referral_credits {
        bigint id PK
        bigint customer_id FK
        bigint membership_id FK
        numeric amount
        bigint used_payment_id FK "unique"
    }
    membership_perk_usages {
        bigint id PK
        bigint membership_id FK
        bigint payment_id FK
        text perk
        smallint perk_year
    }
    gift_vouchers {
        bigint id PK
        text code UK
        numeric value
        text status
        date expires_at
    }
```

## 7. Attendance

```mermaid
erDiagram
    therapists ||--o{ attendance_days : has
    attendance_days ||--o{ attendance_events : records
    profiles |o--o{ attendance_events : enters

    attendance_days {
        bigint id PK
        bigint therapist_id FK
        date attendance_date
        timestamptz time_in_at
        timestamptz time_out_at
    }
    attendance_events {
        bigint id PK
        bigint attendance_day_id FK
        text event_type "time_in or time_out"
        text source
        text code_minute
        timestamptz occurred_at
        text reason
    }
```

Left out on purpose: the optional tables (`feedback_topics`, error reports) and small "who did it" links such as `cancelled_by`, which all point at `profiles`.
