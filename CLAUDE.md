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
- `casa-test` exists (Singapore, no tables yet). `casa-prod` does not exist yet. Never touch the account's other project, "ehrin08's Project".
- Ask the user before every deployment, test included. Do not set up automatic deploys.

## Decisions

Read `docs/decisions/0002-pre-build-decisions.md` before planning a feature. It settles conflicts in the handover, adds rules for the single VIP Room, the cleaning gap, therapist privacy and staff invitations, and lists what is still open. Nail services are in `docs/requirements/nail-services.md`.

## Before building

Write no app code until the user has approved the first round of work. Add the build, test and lint commands here when the project is scaffolded.
