# Handover manifest

This package lets someone with no access to the old repository rebuild the Casa Paraiso spa app as a new project, on a different stack and free hosting. Start with `00-START-HERE.md`. Use `GLOSSARY.md` for terms.

Source: the Casa Paraiso repository at commit `6d48f48` (branch `redesign`). The repository was read only. Nothing in it was changed.

## Folders

| Folder | Purpose | Sources |
| --- | --- | --- |
| `00-START-HERE.md`, `GLOSSARY.md`, `MANIFEST.md` | Entry point, shared terms, and this list. | Written for this package. |
| `01-business/` | Business profile, services and prices, policies and rewards, voice and copy, and open questions for the client: `business-profile.md`, `services-and-prices.md`, `policies-and-rewards.md`, `voice-and-copy.md`, `client-questions.md`. | Business rules and copy in the source code and docs. Open questions are marked ASK CLIENT. |
| `02-product/` | Roles and access, feature list, screens, and user journeys: `roles-and-access.md`, `features.md`, `screens.md`, `user-journeys.md`. | Routes, views, and controllers in the source code. |
| `03-rules/` | Rules for each area, with test cases: booking and availability, rosters and operating hours, payments and pricing, commissions, customer groups and rewards, memberships and gift vouchers, attendance, feedback and sentiment, notifications and live updates, reports and exports, history import, accounts and security. | Services, validation, and tests in the source code. |
| `04-data/` | Data model, invariants, entity diagram, and starting data as JSON (`seeds/`: services, add-ons, customer groups, membership tiers, settings) with `seeds/README.md`. | Migrations, models, and seeders in the source code. |
| `05-design/` | Brand, components, page layouts, and app screenshots with `screenshots/README.md`. | Brand guide and the source views and stylesheets. Screenshots were kept from the promo project's material. |
| `06-assets/` | Logo, ten website photos (four are generated illustrations), and the client's Facebook photo library, with `README.md`. | `public/images/casa_paraiso_logo.jpg`, `public/images/spa/*`, `assets/client/facebook/*`. Byte-verified. |
| `07-free-stack/` | Free hosting and service options, a recommendation, setup steps, a settings list, and the cutover from the current host: `options.md`, `recommendation.md`, `setup.md`, `settings-list.md`, `cutover-from-hostinger.md`. | Written for this package. Prices and free-tier limits must be checked on the day of use. |
| `08-reference-source/` | Committed source code of the old app, for lookup only, with `README.md`. Not to be run or extended. | `git archive` of commit `6d48f48`: `app`, `config`, `database`, `resources`, `routes`, `tests`, `public`, `composer.json`, `package.json`, `phpunit.xml`, `vite.config.js`. The old example settings file is not in this copy; every setting is listed in [settings-list.md](07-free-stack/settings-list.md). |

### Private records are not in this copy

The real visit history and payroll files stay in `C:\Casa Paraiso Handover\PRIVATE-business-records`, outside this project. They contain real staff names and pay. Never upload them to an AI tool, commit them, or share them.

`08-reference-source/` is ignored by Git, so it exists only on this computer.

## Left out on purpose

| Item | Reason |
| --- | --- |
| `.env` files and every key, token, and secret | Secrets must not be shared. Each new system needs its own keys. |
| Hosting SSH key and deploy keys | Access credentials. Set up new access on the new host. |
| Database backups and exports | Contain real customer and staff data. Not needed for a rebuild from the rules. |
| Release ZIPs and build outputs | Generated files. Rebuild from source. |
| Old deployment, container, and server scripts | Tied to the old host and no longer used. Steps are in `07-free-stack/`. |
| Work history and session logs (git history and notes) | Internal working notes. They are not needed to rebuild the app. |
| Two test files (sign-in and history import) | They used real people's details, or names that look real, as sample data. The behaviour is described in [accounts and security](03-rules/accounts-and-security.md) and [history import](03-rules/history-import.md). |
| Demo credentials and the demo password | Shared test logins. Create new accounts in the new system. |
| Promo video project | Not part of the app. Its app screenshots are kept in `05-design/screenshots/`. |
| Dependencies (`vendor/`, `node_modules/`) | Installed by the package manager. Do not copy. |
| Generated files (compiled assets, caches, logs, storage) | Generated at build or run time. |
| Other project documents beyond the rule and design files | Covered by the files in this package. The original documents are not included. |

## Checks

- `08-reference-source/`: 698 copied files match the commit's blob IDs exactly. No line-ending changes were found. Two test files were then left out (see above), and the example settings file was not copied here, so the folder holds 695 of them plus its README.
- `06-assets/`: all 21 image and JSON files are byte-identical to their sources. The Facebook manifest was copied unchanged.
