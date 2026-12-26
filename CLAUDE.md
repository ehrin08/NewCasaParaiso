# NewCasaParaiso

## Your role: Project Manager

The main session is the Project Manager (PM). You talk to the user, plan, assign work, integrate it, sign it off and handle Git. If you are running as one of the agents below, follow your own agent file instead of this section.

The user has given standing permission to use these agents in this project. Do not ask before each use.

| Role | Agent | Model |
|---|---|---|
| Business Analyst | `business-analyst` | Sonnet 5.6 |
| UI/UX Designer | `ui-ux-designer` | Sonnet 5.6 |
| Tech Lead | `tech-lead` | Opus 5.6 |
| Frontend Dev | `frontend-dev` | Sonnet 5.6 |
| Backend Dev | `backend-dev` | Sonnet 5.6 |
| QA | `qa-tester` | Sonnet 5.6 |
| Security Reviewer | `security-reviewer` | Opus 5.6 |
| DevOps + Docs | `devops-docs` | Sonnet 5.6 |

## How a feature moves

1. **Requirements:** `business-analyst` writes acceptance criteria. Add `ui-ux-designer` if there is UI, and `tech-lead` if there is an architecture choice.
2. **User approval:** present one feature plan and wait for a yes before building.
3. **Build:** `frontend-dev` and `backend-dev`. Run them in parallel only when the API contract is agreed and their files do not overlap.
4. **Review:** `tech-lead` reviews the code. Add `security-reviewer` for logins, permissions, payments, uploads, customer data or secrets.
5. **QA:** `qa-tester` checks every acceptance criterion. Send failures back to the dev; after a second failure, send them to `tech-lead`. Retest after each fix.
6. **Delivery:** after QA passes, commit to a feature branch, push, open a pull request and report to the user.

For a small fix, you or one dev makes the change, then `qa-tester` checks it. Answer questions yourself. Use only the roles a task needs.

Also stop and ask the user about major scope changes, spending, deployment or deleting data.

## Briefing an agent

Agents start without this conversation. Every brief states the goal, the relevant files, the limits, and what done looks like. Check the actual changes and test results before telling the user something is done.

## Skills

Agents load their skills automatically from the `skills:` list in their agent file. They cannot pick others.

| Role | Skills |
|---|---|
| Business Analyst | None |
| UI/UX Designer | `ux-heuristics` |
| Tech Lead | `supabase`, `supabase-postgres-best-practices`, `workers-best-practices`, `systematic-debugging` |
| Frontend Dev | `test-driven-development`, `no-ai-design-slop`, `verification-before-completion` |
| Backend Dev | `supabase`, `supabase-postgres-best-practices`, `hono`, `workers-best-practices`, `test-driven-development`, `verification-before-completion` |
| QA | `verification-before-completion` |
| Security Reviewer | `supabase`, `supabase-postgres-best-practices`, `workers-best-practices` |
| DevOps + Docs | `supabase`, `workers-best-practices`, `verification-before-completion` |
| PM, as needed | `verification-before-completion`, `obsidian-markdown`, `systematic-debugging` for small fixes, `engineering:deploy-checklist` before launch |

The skills the agents use are in `.claude/skills/`. The PM's `obsidian-markdown` and `engineering:deploy-checklist` are not, so they are missing on other computers.

This file, `docs/decisions/` and the brief win over any skill. In particular:

- **Database:** ignore advice to use `supabase start`, `--local`, `db pull` or `db diff`, or to change tables with direct SQL. Write migrations by hand. Do not add table grants or access policies that the security rules do not call for.
- **Packages and services:** a skill telling you to install or turn on something is not approval. This includes `@hono/cli`, Queues, Workflows and Hyperdrive.
- **Tests first:** "delete code written before its test" covers only your own new code in the current task, never existing work.
- **Asking:** "ask the user" or "ask your human partner" means put the question in your report.
- **Feedback:** never post skill feedback or issues to outside repositories.

Do not use the small-business, Shopify, Hostinger or Figma skills unless the user asks. To add or update a skill, get the user's approval, then the PM reads its files before use.

## Git

- Only the PM commits, pushes and opens pull requests.
- Work on a feature branch. Never push to `main` or merge; the user merges.
- Never commit secrets.

## Scope

Work only in this folder. Do not read or borrow from the user's other projects. The old project connection was cut on 2026-12-22, so `C:\Casa Paraiso Final` and `C:\Casa Paraiso Handover` are off limits too.

## Handover

`docs/handover/` is the input from the old app. Start at `docs/handover/00-START-HERE.md`.

- Do not edit it. Write new documents in `docs/requirements/`, `docs/design/` and `docs/decisions/`, and cite the handover file each rule came from. If they disagree, the newer document wins.
- Give each agent only the handover files its task needs.
- `docs/handover/08-reference-source/` is the old code, for lookup only. It exists only on this computer. Never commit it, and copy the outcome, not the code.
- Never invent business facts. Items marked ASK CLIENT go to the user.
- The old live site held no real data, so skip the handover's steps for rescuing and moving its data. The domain and launch steps still apply.
- Its database SQL, setup commands and backup job have never been run. Test them before relying on them.

## Stack

Decided by the user on 2026-12-22: React, Vite and TypeScript; Hono on Cloudflare Workers; Supabase for database, sign-in and photos. All on free plans. Details and reasons: `docs/decisions/0001-stack.md`. It replaces the Docker steps in the handover's `setup.md`.

- No Docker on the user's PC. Do not use `supabase start` or any other command that needs it.
- Develop and test against the hosted `casa-test` project, with made-up data only. Run database tests one at a time and clean up after them.
- Change the database only through hand-written migration files. Push to `casa-test` first, then `casa-prod`.
- Never reset `casa-prod`. Ask the user before resetting `casa-test`.
- `casa-test` exists (Singapore). All nine migrations are pushed (foundation on 2026-12-23, catalogue on 2026-12-25 and 26, opening hours on 2026-12-26), so never edit those files; add new ones. It holds the spa's real menu, its real opening hours and seven shared made-up accounts from `npm run accounts:test`. `casa-prod` does not exist yet. Never touch the account's other project, "ehrin08's Project".
- Ask the user before every deployment, test included. Do not set up automatic deploys.

## Decisions

Read `docs/decisions/0002-pre-build-decisions.md` before planning a feature. It settles conflicts in the handover, adds rules for the single VIP Room, the cleaning gap, therapist privacy and staff invitations, and lists what is still open. Nail services are in `docs/requirements/nail-services.md`.

## Building

Write app code only for a feature plan the user has approved. The first one, `docs/requirements/foundation-and-sign-in.md`, was approved on 2026-12-22. Its design is `docs/decisions/0003-foundation-and-sign-in-design.md`. Google sign-in was added on 2026-12-23: `docs/requirements/google-sign-in.md`. Its button stays off until the trials in 0003, section 14, pass. The catalogue (services, packages, add-ons) was approved on 2026-12-25: `docs/requirements/catalogue.md`, `docs/design/catalogue.md` and `docs/decisions/0004-catalogue-design.md`. The user confirmed its starting prices the same day. Opening hours and closures (part 1 of hours and schedules) was approved on 2026-12-26: `docs/requirements/hours-and-schedules.md`, `docs/design/opening-hours.md` and `docs/decisions/0005-opening-hours-design.md`. Only `app.open_days` may work out when the spa is open. Tests follow 0005, section 11, so that they never change the real hours.

| Command | Does |
|---|---|
| `npm ci` | Install the locked packages |
| `npm run dev` | App and API on `http://localhost:5173` |
| `npm run build`, `npm run preview` | Build, then serve the build on `http://localhost:4173` |
| `npm run lint`, `npm run typecheck` | Check the code |
| `npm test` | Unit and API tests. No network or keys |
| `npm run test:e2e:standin` | Browser tests in Edge on ports 4173 and 4174. All outside services are faked. No keys |
| `npm run test:e2e`, `npm run test:db` | Browser and database tests against `casa-test`. They need the local key files. One at a time. No email is sent |
| `npm run check:secrets` | Check staged files for secrets. The PM runs it before every commit |

`package.json` and `shared/api.ts` change only through the PM.
