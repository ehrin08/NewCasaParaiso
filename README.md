# NewCasaParaiso

The web app for Casa Paraiso Body and Wellness Spa. It is built with React, Vite and TypeScript, an API in Hono on Cloudflare Workers, and Supabase for the database and sign-in.

## Status

- Sign-up, sign-in, email confirmation, password reset and a home page for each role are built and working against the test project, `casa-test`. Some checks are still open: see [design 0003, section 14](docs/decisions/0003-foundation-and-sign-in-design.md#14-risks-and-what-to-try-first).
- **Nothing is deployed.** There is no live project yet.
- **Google sign-in is off** until its trials pass.

## How to start

On Windows you need Node.js 24.15 or newer, Git and Edge. Docker is not used.

```powershell
npm ci
npm test
```

`npm test` needs no keys. To run the app, first create the local settings files as described in the [setup guide](docs/setup.md), then run `npm run dev` and open `http://localhost:5173`.

## Where the documents are

| Document | Contents |
| --- | --- |
| [docs/setup.md](docs/setup.md) | Setting up a PC, commands, test accounts, common problems |
| [docs/decisions/](docs/decisions/) | Technical decisions and the sign-in design |
| [docs/requirements/](docs/requirements/) | What each feature must do |
| [docs/design/](docs/design/) | Screens, visual design and email templates |
| [docs/handover/](docs/handover/00-START-HERE.md) | Business facts and rules from the old app. Do not edit |
| [docs/cloud-sessions.md](docs/cloud-sessions.md) | Working in a Claude Code cloud session |
| [CLAUDE.md](CLAUDE.md) | Working rules for this project |
