# Seed data

Starting catalogue, customer groups, membership tiers and settings for the new app. The values come from the current app's code, except Pedicure, which comes from the live homepage. The owner may have edited the live ones since, so confirm prices, hours and tier benefits first ([client questions](../../01-business/client-questions.md)).

## Files and load order

All tables are in the schema `app`. Load them in this order, because later files point at earlier ones by code.

| Order | File | Goes into (new name) | Rows | Match existing rows on |
| --- | --- | --- | --- | --- |
| 1 | [services.json](services.json) | `services` | 6 | `slug` |
| 2 | [addons.json](addons.json) | `addons` | 5 | `code` |
| 3 | [membership-tiers.json](membership-tiers.json) | `membership_tiers` | 2 | `code` |
| 4 | [customer-groups.json](customer-groups.json) | `customer_groups` | 5 | `preset_key` |
| 5 | [settings.json](settings.json) | `settings` (one row) plus code constants | 1 | `id = 1` |

Rules for the loader:

- Insert only rows that are missing. Never overwrite a row the admin has edited.
- Run it as many times as you like. The second run must change nothing.
- No users, customers, therapists or demo accounts are seeded. Create the super admin as described in [accounts and security](../../03-rules/accounts-and-security.md).
- Table names are explained in the [data model](../data-model.md).

## Conventions

- Money is in pesos, as a number. `499.00` means ₱499.00. Store it as `numeric(10,2)`.
- Percentages are whole percents. `15` means 15%.
- Durations are minutes. Times are 24-hour Manila time.
- `null` means "none", "any" or "never", depending on the field. See below.

## services.json

| Field | Meaning |
| --- | --- |
| `slug` | Stable identifier, unique |
| `name`, `description` | Shown to customers |
| `duration_minutes` | Treatment time, 15 to 480 |
| `price` | Price before add-ons and benefits |
| `is_active` | Only active services can be booked |
| `listed_inclusions` | What the public menu text lists. It is **not** a database column in the current app and has no effect on price or booking. **ASK CLIENT** whether these are included or optional extras |

**Pedicure is loaded switched off.** The live homepage sold it on 5 December 2026, but it is not in the old code. Switch it on when the owner confirms it. One past visit uses it, so keep the row even if it is retired.

The current app lists services by name. Keep that unless the owner wants a set order.

## addons.json

| Field | Meaning |
| --- | --- |
| `code` | Stable identifier. Never change it: rewards, member discounts and booking snapshots use it |
| `duration_minutes` | Minutes added to the visit. `0` means none |
| `price` | Regular price |

`back-massage` (a service) and `back-massage-30` (an add-on) are different things. Keep both.

## membership-tiers.json

| Field | Meaning |
| --- | --- |
| `rank` | Higher number means higher tier |
| `stars` | Decoration on the card, 0 to 5 |
| `service_discount_percent` | Discount on the service price |
| `addon_discount_percent` | Discount on the add-ons named in `addon_discount_codes` only |
| `vip_room_price` | Member price for the `vip-room` add-on. `null` means no special price |
| `description` | Shown to staff and customers. The birthday and referral parts are true only if you build those two OPTIONAL features. If not, take them out of the text |
| `birthday_treat_label` | Text shown for the perk |
| `birthday_treat_addon_code` | Free add-on for the treat. Use this **or** the service, never both |
| `birthday_treat_service_slug` | Free service for the treat. Turn it into a service id when loading |
| `referral_reward_amount` | Peso credit given to each of the two people for a referral. OPTIONAL |
| `validity_months` | How long a card lasts |

The birthday treat uses the customer's `birth_month` and `birth_day`. The texts were reworded for the new app: amounts show ₱, and both treats say when they apply.

What each benefit does: [memberships and gift vouchers](../../03-rules/memberships-and-gift-vouchers.md).

## customer-groups.json

| Field | Meaning |
| --- | --- |
| `preset_key` | Stable identifier for the five standard groups. Groups the admin adds have `null` |
| `priority` | Checked from the lowest number. The first match wins |
| `min_days_since_visit` to `max_total_spent` | The fixed limits the new app uses. `null` means no limit. **ASK CLIENT**: these are starting numbers, not confirmed |
| `ranking_scores` | The old app's 1 to 5 ranking ranges for recency (R), frequency (F) and money spent (M). OPTIONAL: skip this object unless you build ranking |
| `reward_addon_code` | The free add-on this group earns |
| `recommended_tier_code` | Card to suggest to this group, or `null`. Turn it into a tier id when loading |

The limits come from older numbers still kept in the old code, which it no longer reads. The descriptions were rewritten to match them. How both methods work: [customer groups and rewards](../../03-rules/customer-groups-and-rewards.md).

## settings.json

`editable_settings` is the one row the admin can edit.

| Field | Meaning |
| --- | --- |
| `commission_rate` | Therapist share of the net amount. `0.22` means 22%. Fixed in the old code, editable in the new app |
| `contact_email`, `contact_phone` | Not set in the code. **ASK CLIENT** |
| `company_history` | Not set in the code. **ASK CLIENT**, or leave the section hidden |
| `opens_at`, `closes_at` | Default hours. `00:00` as a closing time means midnight at the end of the day |
| `reward_validity_days` | Days until a reward expires. `null` means never |
| `gift_voucher_denominations` | Quick-pick amounts on the sale form |
| `gift_voucher_default_expiry_months` | Default expiry offered on the sale form. `null` means none |
| `gift_voucher_combinable` | Whether a gift voucher can be used together with member benefits or a reward |

`fixed_rules` are constants in the current code, not database values. Keep them in one configuration file. Move one to `settings` only when the owner asks to edit it. `new_customer_days` is used only by ranking, which is OPTIONAL. In the new app the New customer group has its own limit of 30 days.

Each commission stores the rate it used, so a later rate change affects new commissions only.
