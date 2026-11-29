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
| D6 | Build plan | Mac agent | main | `plan/` | Fable | Running | |
| D7 | Pitch deck (Slides artifact, copy in `design/deck/`) | Mac agent | artifact L91odNWY84oMWnQMEBvEWw | `design/deck/` | Opus | Merged | d275925 |
| B01 | Code skeleton + Nairobi places import | Server `tn-skeleton` | `oracle/tonightly-skeleton` | root, `apps/`, `packages/` (tokens, core), `supabase/`, `services/ingest/` | Opus | Running | |
| B02 | Discovery pipeline | Server `tn-discovery` | `oracle/tonightly-discovery` | `services/discovery/` | Opus | Running | |
| B03 | Huddle engine | Cloud | `claude/tonightly-huddle-engine` | `packages/huddle-engine/` | Opus | Running | |
| B04 | Tilly agents service | Cloud | `claude/tonightly-tilly-agents` | `services/agents/` | Opus | Running | |
| B05 | Landing page + waitlist | Server `tn-site` | `oracle/tonightly-site` | `apps/site/` | Opus | Starting | |
| B06 | WhatsApp gateway | Cloud | `claude/tonightly-whatsapp` | `services/whatsapp/` | Opus | Starting | |

## Merge order

1. B01 first (it creates the workspace root). 2. B03, B04, B06 (stand-alone packages; add to the workspace). 3. B02 (its SQL moves into `supabase/migrations`). 4. B05. Each merge: fetch, review (Opus for logic, Sonnet for checks), fix, run `pnpm check` and tests, merge on the Mac, push `main`, delete nothing until the founder agrees.

## Log

- 29 Nov 2026: D1–D3 merged; B01–B04 started; B05–B06 starting.
