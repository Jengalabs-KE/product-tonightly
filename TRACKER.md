# Workstream tracker

The orchestrator (Mac session) keeps this current. Every workstream ends merged into `main` on the Mac after review; nothing is left on a branch.

Status: Running → Pushed (done, waiting review) → Reviewing → Fixing → Merged.

| ID | Workstream | Where | Branch | Owns folder | Model | Status | Merged |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | Product docs (19 files) | Mac agent | main | `docs/product/` | Opus | Merged | 45f4d90 |
| D2 | Business plan, tiers, defensibility | Mac agent | main | `docs/business/` | Opus | Merged | afe6f04 |
| D3 | Brand v1 (logo, tokens, voice, sheet) | Mac agent | main | `brand/` | Opus | Merged | 4d02513 |
| D4 | UI prototype, every screen | Mac agent | main | `design/` | Opus | Merged | a574f96 |
| D5 | Docs consistency review (39 issues, all majors fixed) | Mac agent | main | `docs/` | Opus | Merged | 50400da |
| D6 | Build plan | Mac agent | main | `plan/` | Fable | Merged | 8586bce |
| D7 | Pitch deck (Slides artifact, copy in `design/deck/`) | Mac agent | artifact L91odNWY84oMWnQMEBvEWw | `design/deck/` | Opus | Merged | d275925 |
| B01 | Code skeleton + Nairobi places import | Server `tn-skeleton` | `oracle/tonightly-skeleton` | root, `apps/`, `packages/` (tokens, core), `supabase/`, `services/ingest/` | Opus | Merged | 1951e5f |
| B02 | Discovery pipeline | Server `tn-discovery` | `oracle/tonightly-discovery` | `services/discovery/` | Opus | Merged | 901b5a8 |
| B03 | Huddle engine (98 tests; review fixed 6 majors) | Cloud | `claude/tonightly-huddle-engine` | `packages/huddle-engine/` | Opus | Merged | 6d03175 |
| B04 | Tilly agents service | Cloud | `claude/tonightly-tilly-agents` | `services/agents/` | Opus | Running | |
| B05 | Landing page + waitlist | Server `tn-site` | `oracle/tonightly-site` | `apps/site/` | Opus | Merged | 4bf75e6 |
| B06 | WhatsApp gateway | Cloud | `claude/tonightly-whatsapp` | `services/whatsapp/` | Opus | Merged | bfd262b |
| B10 | Design system in code | Cloud | `cloud/tonightly-ui-kits` | `packages/ui-native/`, `packages/ui-web/` | Opus | Merged | d00161d |
| B11 | Maps, areas, travel time | Cloud | `cloud/tonightly-geo` | `packages/geo/` | Opus | Merged | ef63fca |
| B23 | M-Pesa sandbox + Square up | Cloud | `cloud/tonightly-payments` | `services/payments/` | Opus (Fable review) | Merged (sandbox only) | 1481ab7 |
| B33 | Test fixtures + harness | Cloud | `cloud/tonightly-fixtures` | `packages/fixtures/`, `tests/` | Opus | Merged | 24885d7 |
| B37 | Privacy and legal pack (drafts) | Cloud | `cloud/tonightly-legal` | `docs/legal/` | Opus | Merged (draft for advocate) | 742670b |
| B08 | Schema v1, RLS, audit (124 tables, 1,403 checks, 3 Opus rounds) | Server `tn-schema` | `oracle/tonightly-schema` | `supabase/` | Opus (Fable review) | Merged | d99bc8d |
| B09 | API, worker, sign-in | Server `tn-api` | `oracle/tonightly-api` | `apps/api/`, `packages/contracts/` | Opus | Merged | 05a262f |
| B34a | CI on GitHub Actions (part 1) | Mac agent | `ci/tonightly-ci` | `.github/`, `scripts/ci/` | Sonnet | Merged | see log |
| B21 | Admin console + verification queue | Server `tn-admin` | `oracle/tonightly-admin` | `apps/admin/` | Opus | Running | |
| B25 | Search, feeds, ranking v1 | Server `tn-ranking` | `oracle/tonightly-ranking` | `packages/ranking/`, `b25` migrations | Opus | Running | |
| B32 | Warehouse and analytics | Server `tn-warehouse` | `oracle/tonightly-warehouse` | `services/warehouse/`, `packages/analytics/` | Opus | Merged | 4f47263 |
| B18 | Consumer web app | Server `tn-web` | `oracle/tonightly-web` | `apps/web/app/(consumer)/`, `apps/web/src/consumer/` | Opus | Running | |
| B19 | Guest vote page + party RSVP | Server `tn-guest` | `oracle/tonightly-guest` | `apps/web/app/(guest)/` | Opus | Merged | a28c674 |
| B22 | WhatsApp go-live (API side; live step needs Meta account) | Server `tn-whatsapp-live` | `oracle/tonightly-whatsapp-live` | `services/whatsapp/`, `apps/api/src/modules/whatsapp/` | Opus | Running | |
| B30 | Takes, trust, moderation | Server `tn-takes` | `oracle/tonightly-takes` | `apps/api/src/modules/takes/`, `services/trust/` | Opus | Running | |
| B31 | Parties + event submission | Server `tn-parties` | `oracle/tonightly-parties` | `apps/api/src/modules/parties/`, `.../submissions/` | Opus | Running | |
| B25 | Search, feeds, ranking v1 | Server | `oracle/tonightly-ranking` | `packages/ranking/` | Opus | Merged f771f00; CI check 14 waits founder | |
| B21 | Admin console + queue (done) | Server | `oracle/tonightly-admin` | `apps/admin/` | Opus | Waits B25 CI fix, then merge | |
| B12 | Mobile shell, sign-in, onboarding | Cloud | `cloud/tonightly-mobile-shell` | `apps/mobile/app/`, `apps/mobile/src/shell/`, `apps/mobile/src/features/onboarding/` | Opus | Waits founder go | |
| B24 | Notifications | Server `tn-notify` | `oracle/tonightly-notify` | `services/notify/` | Opus | Running | |
| B07 | Merge train 1 | Mac | main | root files | Opus review | Merged (train 1: B01 + huddle-engine wired) | 96ab3a6 |

## Merge order

1. B01 first (it creates the workspace root). 2. B03, B04, B06 (stand-alone packages; add to the workspace). 3. B02 (its SQL moves into `supabase/migrations`). 4. B05. Each merge: fetch, review (Opus for logic, Sonnet for checks), fix, run `pnpm check` and tests, merge on the Mac, push `main`, delete nothing until the founder agrees.

## Log

- 29 Nov 2026: D1–D3 merged; B01–B04 started; B05–B06 starting.
- 30 Nov 2026: D4 prototype, D5 review, D6 build plan, D7 deck merged; B03 done, in review; later workstreams B07–B41 are listed in plan/04-workstreams.md and get a row here when they start.
- 30 Nov 2026: B03 merged (6d03175) after Opus review; open product question: can a place with unknown allergen data win (spec says yes, flagged, -0.1).
- 30 Nov 2026: Train 1: B01 merged (1951e5f, no conflicts); huddle-engine added to the pnpm workspace and turbo checks (96ab3a6). `pnpm check` on the Mac: 15 of 15 tasks pass (lint, type-check, tests in tokens, core, web, mobile, huddle-engine); tests 114 of 114 (tokens 4, core 4, web 5, mobile 3, huddle-engine 98). Web build and huddle-engine build pass; mobile type-check passes. `services/ingest` lint and Python tests (31, incl. database security tests) need Docker, which is not on this Mac: they were run on the server by B01 (STATUS.md says they pass); to re-run in CI (B34). Open: `pnpm check` fails on a Mac without Docker until then.
- 30 Nov 2026: B01 merged (1951e5f) with huddle-engine wired (96ab3a6), 114/114 tests on Mac; ingest DB tests re-run in CI later. B08 started on the server.
- 30 Nov 2026: B04 merged after Opus review (2 blockers, 9 majors fixed; 179 tests); not ready for live use until plan 03 rules in its README are built
- 30 Nov 2026: B02 merged (901b5a8; STATUS.md kept both sections). Python tests (71) passed on the server per its STATUS.md; no Python 3.12 or uv on this Mac, so re-run in CI (B34). Turborepo ignores `services/discovery/` (no package.json); `pnpm check` still passes. Open: its SQL stays in `services/discovery/sql/`; B08 (schema) folds it into `supabase/migrations`.
- 30 Nov 2026: B05 merged (4bf75e6) and wired into the workspace (ada1388: npm lockfile removed, lint and typecheck scripts, shared TypeScript, `vite` added as a dev dependency because `astro.config.ts` imports it; one unused import fixed). `pnpm check --filter='!@tonightly/ingest'`: 21 of 21 tasks pass, site tests 12 of 12, astro check 0 errors, site build 8 pages. Open: site still uses its own `--c-*` CSS copy of the tokens (shared `@tonightly/tokens` uses `--color-brand-*`, not a simple swap); site e2e and a11y runs (need browsers and a running server) not re-run on the Mac; pnpm reports ignored build scripts for esbuild and sharp (build works).
- 30 Nov 2026: B06 merged after Opus review (9 majors fixed; 319 tests); before go-live move state, dedupe ids and idempotency keys to the database
- 30 Nov 2026: B10 merged (d00161d, wired in 0c19777), B11 merged (ef63fca, wired in 2f94eac), B33 merged (24885d7, wired in f1eb1c1; `tests/` added to pnpm-workspace.yaml). `pnpm check --filter='!@tonightly/ingest'`: 39 of 39 tasks pass. Tests: ui-web 294, ui-native 348, geo 122, fixtures 34, tests 23. Open: ui-kits still read `brand/tokens.json` plus their own `extra.json` (not a straight swap to `@tonightly/tokens`; TODO in their READMEs); eslint rule `react-hooks/refs` is switched off for the two kits until their refs are reworked; Playwright and Maestro flows in `tests/` are pending specs and not part of `pnpm check`; geo `build:*`, `fit` and `extract:wards` tool scripts not re-run on the Mac.
- 30 Nov 2026: B37 merged (742670b) after Opus review (9 majors fixed); deletion now 14 days in docs/product/12 and plan/02; 13 questions for the advocate in docs/legal/README.md.
- 30 Nov 2026: B23 merged after Fable review (3 blockers, 10 majors fixed; 190 tests). Sandbox only: live money needs a recorded Daraja sandbox run, plan 03 section 9.5 items, and B08 conditional-update claims for payment intents and refund sends.
- 30 Nov 2026: B34 part 1 (CI) merged; green run 46319543213, about 3 min runner time. Open: ruff config for services/discovery (115 style errors, lint off), pnpm approve-builds allowlist, branch protection (repo setting, founder's call). Part 2 (staging, EAS builds) later.
- 30 Nov 2026: B08 merged (d99bc8d) after 3 Opus rounds and a Fable review (1 blocker: one bad privacy value could break people search for everyone; 9 majors incl. photo path pointing at another user's file, plan results exposing votes, a purged vendor writing back, deletion sweep halting). 1,575 pgTAP checks. 25 minors handed over in STATUS.md. B09 next.
- 30 Nov 2026: B09 merged (05a262f, no conflicts) after 3 Opus rounds. Fixed on merge: `packages/geo` build (Node types, f0f1a43). CI now has an `api (database tests)` job (pgTAP plus the API suite on a database copied from the migrated `postgres`; the JS job skips `@tonightly/api`). Tests: API 104, contracts 8, pgTAP 1,674 (CI), all other JS tests pass on the Mac; `pnpm check` on the Mac fails only at API tests (no Docker, they run in CI). CI run on main green after 3 fix rounds (final push eac0c30). Open from STATUS.md: B08 sensitive-profile policy gap, storage buckets, JWT signing check before staging.
- 30 Nov 2026: B32 merged (4f47263) after 3 Opus rounds. Conflicts only in STATUS.md and pnpm-lock.yaml (both sides kept). Migration 20261130120000 sorts after B09's 20261130110000, no change needed. CI: new `warehouse (python, database tests)` job (52 Python tests, ruff, 15 pgTAP files in `tonightly_b32`, 1,066+ coverage checks); needed 4 fix rounds in test-db.sh for B09's `realtime` schema (stand-in). On the Mac the warehouse lint/test skip without Docker. Analytics 39 tests pass on the Mac. CI on main green (run 46345991138). Open: `tonightly_b32` drop is for the server stack; B09 to add `POST /v1/events`.
- 30 Nov 2026: B19 merged (a28c674, no conflicts) after 3 Opus rounds plus a verification pass. Tests: web 55 (guest 50), `pnpm check` (without ingest, api, warehouse) 54 of 54 tasks pass on the Mac. CI on main (run 46353169441): all jobs green except ranking, which fails only `b25_001_rights_test.sql` check 14 (known, waits for the founder). Playwright: B19's browser scripts in `apps/web/app/(guest)/_e2e/` are plain scripts needing the API and a database, not run in CI; listed open (B33 stubs may call them). Route requests from B19: B31 parties API (`partyPreview` GET /parties/link/:linkCode, `getMyParty` GET /parties/:planId, `rsvpParty` PUT /parties/:planId/rsvp; party page runs on a mock until then); B09 `listAreas` route, area name on `PlanPreview` and pitch targets, `deadline` on `PlanPreview`, server-to-server preview allowance (secret header plus forwarded visitor IP), session refresh re-send inside the 10 s grace; integrator or B18 frame-ancestors/X-Frame-Options on /p/* and /party/* in next.config.ts; B37 or B05 public Terms page; B33 stubs to call `_e2e/flow.mjs` and `party.mjs`. Founder: link-card domain, store links, screenshot look. Drop database `tonightly_b19` on the server.
