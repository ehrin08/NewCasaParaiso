# Casa Paraiso: start here

Everything needed to build a new booking and management app for Casa Paraiso Body and Wellness Spa, from an empty folder, on free hosting. This is a new project. You do not need the old one.

## What the app does

Customers see the spa's treatments and book a time online. The front desk books walk-ins and phone or Messenger requests, finishes visits and records payments. Therapists see their schedule and commissions. The owner manages services, hours, rosters, commissions, cards, vouchers and reports.

It is for one spa: about 5 therapists and roughly 100 visits every two weeks. It records payments. It never charges anyone.

## Do these first

1. **Save the live data.** The live site was not being served on 22 December 2026, and its database holds the only current copy of bookings, therapist accounts and settings. Follow step 0 of [moving off Hostinger](07-free-stack/cutover-from-hostinger.md) today. Hostinger keeps an expired plan's backups for only 30 days.
2. **Ask the owner** the first four groups in [client questions](01-business/client-questions.md). Prices, the Pedicure service, hours and contact details need a yes before launch.
3. **Keep the private records out of this folder.** They stay in `C:\Casa Paraiso Handover\PRIVATE-business-records`, because they have real names and pay. They are needed only once, in phase 7. Never upload them to an AI tool or commit them.

## What is in each folder

| Folder | Use it for |
| --- | --- |
| [01-business](01-business/business-profile.md) | Who the spa is, prices, policies, wording, open questions |
| [02-product](02-product/features.md) | Which features to build, who can do what, every screen, main journeys |
| [03-rules](03-rules/booking-and-availability.md) | Exact behaviour, messages and test cases |
| [04-data](04-data/data-model.md) | Tables, constraints, diagrams, starting data |
| [05-design](05-design/brand.md) | Colours, type, components, layouts, screenshots |
| [06-assets](06-assets/README.md) | Logo and photos, with what may be published |
| [07-free-stack](07-free-stack/recommendation.md) | What to build it with, setup, moving off the old host |
| [08-reference-source](08-reference-source/README.md) | The old code, for looking things up only. Git ignores it, so it exists only on this computer |

Words are defined in the [glossary](GLOSSARY.md). Sources and what was left out are in the [manifest](MANIFEST.md).

## When two files disagree

| Question | This one decides |
| --- | --- |
| Is it in the first version? | [features.md](02-product/features.md) |
| How does it behave? | The file in `03-rules/` |
| What is a table or column called? | [data-model.md](04-data/data-model.md) |
| What does it cost, or say in public? | The owner, then `01-business/` |
| How did the old app do it? | `08-reference-source/`. Copy the outcome, not the code |

Sections called "Fix these in the new app", "Quirks" or "Problems to fix" beat the description of current behaviour above them.

## Decisions already made

| Decision | Why |
| --- | --- |
| New stack: React, Vite and TypeScript; a small Hono API on Cloudflare Workers; Supabase for database, sign-in and photos | Free for this size, and Postgres can prevent double booking by itself. Compared in [options](07-free-stack/options.md) |
| Booking and money rules run inside database functions, and the app can reach the data only through them | All-or-nothing saves, little work for the free server, and one place to check who may do what |
| The weekly roster is the only source of working hours | The old app had two sources, and one silently switched the other off |
| Payments are unpaid, paid, refunded or void | The old "partial" status never said how much was received |
| Customer groups start with fixed limits, not rankings | Easier to explain, and rankings are unstable with few customers |
| Sentiment labels and Gemini are left out at first | Star ratings are enough, and the free Gemini tier may use customer comments |
| One live payment per visit | Two payments would pay commission twice |
| The commission rate is a setting | It was fixed in the old code |
| Not Vercel's free plan | It does not allow business use |

You can change any of these. Change them before phase 2, because the tables depend on them.

## Build in this order

KEEP and SIMPLIFY features are built in the phase shown here. OPTIONAL ones wait until someone asks. Finish and test each phase before starting the next. Give your builder or AI tool only the files listed, not the whole package.

| Phase | Build | Files to read | Done when |
| --- | --- | --- | --- |
| 0. Prepare | Live data saved, owner's answers, accounts created | [client-questions](01-business/client-questions.md), [cutover](07-free-stack/cutover-from-hostinger.md), [setup](07-free-stack/setup.md) | Two encrypted copies of the old database exist |
| 1. Foundation | Project, database, sign-in, roles, page shell | [recommendation](07-free-stack/recommendation.md), [setup](07-free-stack/setup.md), [settings-list](07-free-stack/settings-list.md), [accounts-and-security](03-rules/accounts-and-security.md), [roles-and-access](02-product/roles-and-access.md), [data-model](04-data/data-model.md) (people tables), [brand](05-design/brand.md), [components](05-design/components.md) | Each role signs in and is refused other roles' pages |
| 2. Tables and starting data | All tables, constraints, access functions, seeds | [data-model](04-data/data-model.md), [invariants](04-data/invariants.md), [seeds](04-data/seeds/README.md) | Overlapping bookings are refused by the database itself |
| 3. Catalogue, hours, rosters | Business settings, services, add-ons, therapists, opening hours, weekly roster | [rosters-and-operating-hours](03-rules/rosters-and-operating-hours.md), [screens](02-product/screens.md) | Its test cases pass |
| 4. Booking | Customer records, staff booking, then online booking and its alerts | [booking-and-availability](03-rules/booking-and-availability.md), [user-journeys](02-product/user-journeys.md), [notifications](03-rules/notifications-and-live-updates.md) | Two simultaneous requests for one slot give one booking |
| 5. Finish and pay | Finish visit, payments, commissions, payouts, a Today page for each role | [payments-and-pricing](03-rules/payments-and-pricing.md), [commissions](03-rules/commissions.md) | Every test that has no card, credit or voucher passes, to the centavo |
| 6. Public website | Homepage, privacy page | [page-layouts](05-design/page-layouts.md), [voice-and-copy](01-business/voice-and-copy.md), [services-and-prices](01-business/services-and-prices.md), [assets](06-assets/README.md) | Works on a phone, prices come from the database |
| 7. **First launch** | Backups, old data, domain | [setup](07-free-stack/setup.md), [cutover](07-free-stack/cutover-from-hostinger.md), [history-import](03-rules/history-import.md) | Launch checklist complete and one backup restored |
| 8. Loyalty | Cards, gift vouchers, customer groups, rewards | [memberships-and-gift-vouchers](03-rules/memberships-and-gift-vouchers.md), [customer-groups-and-rewards](03-rules/customer-groups-and-rewards.md), [payments-and-pricing](03-rules/payments-and-pricing.md) | Their test cases pass, and the rest of the payment tests |
| 9. Insight | Feedback, reports, CSV export, attendance | [feedback](03-rules/feedback-and-sentiment.md), [reports-and-exports](03-rules/reports-and-exports.md), [attendance](03-rules/attendance.md) | Totals match a hand count for one week |

Phases 8 and 9 can wait until the spa is using the app. Until phase 9, the owner can download data from the Supabase dashboard. If cards or vouchers are already in use, move phase 8 before the launch.

## How this project's team uses it

This folder is input. Do not edit it while building: write new decisions in `docs/requirements/`, `docs/design/` and `docs/decisions/`, and cite the handover file each rule came from. If the owner changes a rule, the newer document wins.

| Role | Start with |
| --- | --- |
| Project Manager | This file, then the phase table above. One phase is several features: plan and approve them one at a time |
| Business Analyst | [features](02-product/features.md), the rule file for the feature, [client-questions](01-business/client-questions.md). Its test cases become acceptance criteria |
| UI/UX Designer | [brand](05-design/brand.md), [components](05-design/components.md), [page-layouts](05-design/page-layouts.md), [screens](02-product/screens.md), [screenshots](05-design/screenshots/README.md) |
| Tech Lead | [recommendation](07-free-stack/recommendation.md), [data-model](04-data/data-model.md), [invariants](04-data/invariants.md). First job: confirm the stack as a decision record |
| Backend Dev | [data-model](04-data/data-model.md), [setup](07-free-stack/setup.md), the rule file for the feature |
| Frontend Dev | [components](05-design/components.md), [screens](02-product/screens.md), [voice-and-copy](01-business/voice-and-copy.md) |
| QA | The "Test cases" section at the end of each rule file |
| Security Reviewer | [accounts-and-security](03-rules/accounts-and-security.md), [roles-and-access](02-product/roles-and-access.md) |
| DevOps + Docs | [setup](07-free-stack/setup.md), [settings-list](07-free-stack/settings-list.md), [cutover](07-free-stack/cutover-from-hostinger.md) |

Before the first Worker secret is created, add `.dev.vars*` to the project's `.gitignore`.

### First message to the Project Manager

> The handover is finished and is in `docs/handover`. Read `docs/handover/00-START-HERE.md` and follow its reading order. Have the Tech Lead confirm the recommended stack as a decision record, then bring me the plan for the first feature of phase 1. Before that, list anything unclear or contradictory and every ASK CLIENT item that blocks phase 1. Do not invent business facts.

## What has not been checked

- The database definitions and access functions were reviewed by reading, twice, by separate reviewers. They have not been run. Run them on an empty test database in phase 2 and expect small fixes.
- The setup commands and backup job follow the official guides of 22 December 2026 but have not been run.
- Prices, hours and texts come from the old code and from screenshots of the live homepage on 5 December 2026. The live settings may be newer.
- Free plan limits change. Check them again before signing up.
