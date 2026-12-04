# Hand-over: pex33 rev1 (review, round 1)

Status: finished
Model and effort: opus (Opus 5.5), high

What I did: reviewed `git diff e5260c04...0d31a0d7` (oracle/pex33 at 0d31a0d7) against build-plan row `pex33`, doc 20 (weather, scoring, data model) and `.handover/pex33-build.md`. Report only, no fixes. Report: `.review/pex33-r1.md`.

Result: 11 findings: 0 blockers, 3 majors, 6 minors, 2 lows. Verdict: fix needed.
- Major 1: the `compact` MET endpoint very likely has no rain chance, so the 60% rule never fires.
- Major 2: forecasts are used at any age; doc 20 says older than 6 hours is neutral.
- Major 3: the migration, the pgTAP test and the four store queries never ran against a database.

What ran (on 0d31a0d7):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done
- ranking `test/context.test.ts`: 35 passed (35)
- api `src/worker/test/vitest.config.ts` (runs `weather.test.ts`): 21 passed (21)
- typecheck of `@tonightly/ranking` and `@tonightly/api`: clean (after building geo, huddle-engine, fixtures and contracts)
- lint of both packages: clean
- NOT RUN: `supabase/tests/pex_city_context_test.sql`, because there is no Docker daemon or database here
- Read-only fetch of MET Norway's public documentation and API schema, to check the `compact` format. This was not a forecast call.
- No CI and no workflow was run.

## Founder said

(nothing)
