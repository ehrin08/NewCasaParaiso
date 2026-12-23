# Cloud session handover

Written 2026-12-23. How to set up a Claude Code cloud session for this project, and what that session must know. `CLAUDE.md` still sets the rules; this file only covers what is different in the cloud.

This setup has not been tried in a real cloud session yet. The first session should do the checks in part 2 and correct this file if something differs.

## 1. Setup, done by the user

1. **Finish and push the current work.** The cloud copies the project from GitHub, so uncommitted files are missing there. The push must include:
   - `.claude/skills/` and `.claude/skills-licenses/`
   - `scripts/cloud-setup.sh`
   - `.gitattributes`
   - this file
2. **Create the environment.** On the new session screen, open the environment selector under the message box and add an environment:

   | Setting | Value |
   |---|---|
   | Name | `casa-paraiso` |
   | Network access | **Limited**, with **Allow package managers** checked (the default) |
   | Setup script | Select **Choose file** and pick `scripts/cloud-setup.sh` |
   | Environment variables | Leave empty |

   Do not enter keys or passwords as environment variables. Anyone who can use the environment can read them.
3. **Start the session** in that environment, on the `ehrin08/NewCasaParaiso` repository and the branch you want to continue.
4. **Paste this as the first message:**

   ```text
   Read CLAUDE.md, then docs/cloud-sessions.md. Do the first-session checks in part 2 and report the results. Do not change any files yet.
   ```

If you change `scripts/cloud-setup.sh` later, load it into the environment again. The environment keeps its own copy.

## 2. First-session checks, done by Claude

Run these in order and report each result.

1. **Branch:** `git status -sb` and `git log --oneline -3`. Confirm it is the branch the user wants, with their latest commit.
2. **Node:** the project needs 24.15 or newer, and the cloud default is 22. The setup script writes the right path to `~/.claude/CLAUDE.md`. Put it in front of every `node`, `npm` and `npx` command, normally:

   ```bash
   export PATH=/opt/node24/bin:$PATH && node --version
   ```

3. **Packages:** `npm ci`
4. **Checks:** `npm run lint`, `npm run typecheck` and `npm test`. None of them needs keys.
5. **Agents and skills:** confirm the 8 agents in `.claude/agents/` are available, and that every skill in their `skills:` lists has a folder in `.claude/skills/`.
6. **Model:** `.claude/settings.json` asks for Opus 5.6. Tell the user if the session is using another one.

If a check fails, report the output before fixing anything.

## 3. What works where

| Work | Cloud | User's PC |
|---|---|---|
| Requirements, design documents, code review | Yes | Yes |
| Code checked by lint, types and `npm test` | Yes | Yes |
| `npm run test:e2e:standin` | Not as configured: it uses Microsoft Edge, and the cloud has Chrome | Yes |
| `npm run test:e2e`, `npm run test:db`, `npm run db:push` and the account scripts | No: they need the `casa-test` keys file, and the database ones need its certificate | Yes, with those files in place |
| Looking at screens in a browser | Claude can take screenshots; the user cannot open the cloud's `localhost` | Yes |
| Old source in `docs/handover/08-reference-source/` | No | Yes |
| Saving notes to Obsidian | No | Yes |

Do not work around a "No" by editing the test settings, adding keys or loosening a check. Finish what can be checked, then list what still has to run on the PC. Never call a feature done while those checks are outstanding.

Connecting `casa-test` to the cloud is a separate decision for the user. The scripts also connect straight to the database, and it is not known whether the cloud's network allows that.

## 4. Rules that do not load by themselves

The user's personal rules stay on their PC. In the cloud:

- **Notes:** do not try to save to Obsidian. When something is worth keeping, end with a short summary the user can save from the PC.
- **Best practices:** after finishing a user-visible feature, suggest what is missing, but add nothing without a yes.
- **Public repository:** everything pushed can be seen by anyone. Never commit keys, personal details or customer data. Run `npm run check:secrets` before every commit.

## 5. Moving between the PC and the cloud

- Use one place at a time per branch. Before switching, commit and push there, then pull in the other place.
- Commit messages and the pull request are the record of what was done. State which checks ran and which are still waiting for the PC.
- Only the user merges into `main`.

## 6. Where to find the current work

Do not rely on this file for progress. Read:

1. `CLAUDE.md`: roles, process, stack and commands
2. `git log` and any open pull request: what is finished
3. `docs/requirements/foundation-and-sign-in.md` and `docs/requirements/google-sign-in.md`: what is being built
4. `docs/decisions/0003-foundation-and-sign-in-design.md`: the design. Section 13 is the build order, 14 the trials and 15 what was carried forward

## Sources

- [Cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web)
- [Cloud environments](https://code.claude.com/docs/en/cloud-environments)
