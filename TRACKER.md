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
| B02 | Discovery pipeline | Server `tn-discovery` | `oracle/tonightly-discovery` | `services/discovery/` | Opus | Running | |
| B03 | Huddle engine (98 tests; review fixed 6 majors) | Cloud | `claude/tonightly-huddle-engine` | `packages/huddle-engine/` | Opus | Merged | 6d03175 |
| B04 | Tilly agents service | Cloud | `claude/tonightly-tilly-agents` | `services/agents/` | Opus | Running | |
| B05 | Landing page + waitlist | Server `tn-site` | `oracle/tonightly-site` | `apps/site/` | Opus | Running | |
| B06 | WhatsApp gateway | Cloud | `claude/tonightly-whatsapp` | `services/whatsapp/` | Opus | Running | |
| B10 | Design system in code | Cloud | `cloud/tonightly-ui-kits` | `packages/ui-native/`, `packages/ui-web/` | Opus | Ready, waits founder go | |
| B11 | Maps, areas, travel time | Cloud | `cloud/tonightly-geo` | `packages/geo/` | Opus | Ready, waits founder go | |
| B23 | M-Pesa sandbox + Square up | Cloud | `cloud/tonightly-payments` | `services/payments/` | Opus (Fable review) | Ready, waits founder go | |
| B33 | Test fixtures + harness | Cloud | `cloud/tonightly-fixtures` | `packages/fixtures/`, `tests/` | Opus | Ready, waits founder go | |
| B37 | Privacy and legal pack (drafts) | Cloud | `cloud/tonightly-legal` | `docs/legal/` | Opus | Ready, waits founder go | |
| B08 | Schema v1, RLS, audit | Server `tn-schema` | `oracle/tonightly-schema` | `supabase/` | Opus (Fable review) | Running | |
| B09 | API, worker, sign-in | Server | `oracle/tonightly-api` | `apps/api/`, `packages/contracts/` | Opus | After B08 starts | |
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
