# Department: Build

Owner: Founder (merges to `main` are done by the Mac orchestrator on the founder's Mac)
Data class: red (the code handles users' phone numbers, contacts, location and consent; this knowledge holds methods only, and fixtures are made up)
Interface: ask via a task to the owner. Read this README, `TRACKER.md`, `STATUS.md` and the briefs in `briefs/`. Other departments never reach into `apps/`, `services/` or `packages/`.

## What this department does

It builds the Plansy apps (mobile, web, admin, site), the API and the services behind them: the group decision engine (Huddle), Tilly's agents, the WhatsApp gateway, notifications, payments sandbox, discovery, vendor import, trust rules, and the warehouse. One brief per workstream; a builder session writes it, a different reviewer session reviews it.

## Facts other agents need

- It is a pnpm and Turborepo monorepo: Expo for iOS and Android, Next.js for web and admin, Supabase Postgres 17 locally, TypeScript and Python workers. (source: `README.md`, `supabase/README.md`)
- Each workstream owns its own folder; see the "Owns folder" column in `TRACKER.md`.
- Tabs in the app are Today, Explore, Plans, Activity, Me. (source: `DECISIONS.md` #41)
- Code names still say `tonightly_*` until a rename pass. (source: `services/discovery/README.md`)
- The build plan: `plan/00-BUILD-PLAN.md`; architecture `plan/01-architecture.md`; data model `plan/02-data-model.md`; the beta scope `plan/13-mvp-and-phases.md`.

## Rules for this department

- Test lean and run no GitHub Actions. (source: `CLAUDE.md` rule 11)
- Work on your own branch (`oracle/tonightly-<task>` on the server, `cloud/tonightly-<task>` in cloud), push only that, never force-push. (source: `CLAUDE.md`)
- Nothing paid while Plansy is not live. (source: `DECISIONS.md` #40)
- Hard rules for the booking agent, M-Pesa, verification and takedown are in `plan/03-ai-and-agents.md` sections 8 to 11.
- Ready means verified on the founder's link, with proof. (source: `plan/06-testing-and-quality.md` section 1)

## Skills

| Skill | File |
| --- | --- |
| Test lean before a push | `CLAUDE.md` rule 11 |
| Run the app and database | `README.md`, `supabase/README.md` |
| Review a build | `plan/06-testing-and-quality.md` section 4 |
| Workstream briefs | `briefs/`, `plan/04-workstreams.md` |
