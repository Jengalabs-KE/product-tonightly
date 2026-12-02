Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed major 1: `produceSavedPlaceAlerts` now also takes often-visited places (2+ visits in 90 days, personalisation on, `via: "visits"`), same one-per-place-per-day cap; a saved place wins over a visited one. Fixed low 4: job counts now report `saved_place`.
Files changed: services/notify/src/jobs.ts, src/producers/saved-place.ts, src/producers/rules.ts, test/jobs-wiring.test.ts, test/al-producers.test.ts, test/db/al-producers.test.ts, .handover/plalerts-fix2.md
Tests run and result:
- `pnpm exec tsc --noEmit` (services/notify): exit 0
- `pnpm test` (services/notify): Test Files 7 passed (7), Tests 163 passed (163)
- `pnpm exec eslint .` (services/notify): exit 0, no output
- NOT run: database tests (`vitest.db.config.ts`), because this cloud session has no Docker or Supabase. The new DB test is written but unrun.

| Finding | Change | Test |
|---|---|---|
| 1 major: visited places lost | saved-place.ts events query unions saves and visits; payload `via` follows the source | test/db/al-producers.test.ts "a visited, unsaved place..." (via `notify.alerts`, unrun here); unit: test/al-producers.test.ts "a saved place wins over the same place often visited" (passes) |
| 4 low: mislabelled count | jobs.ts reports `saved_place` | test/jobs-wiring.test.ts (passes) |
| 2, 3, 5 | Not changed: minor/low, not on a line I changed (go to OPEN-ITEMS). | - |

Self-check against the brief:
- Each blocker and major has a fix and a test: finding 1 above (no blockers). The DB test is unrun, so only the unit test and typecheck prove it here.
- No file outside the list changed: only the files above, and all of them are in the allowed list or its folders (src/producers/**, test/**).
- Hand-over says finished and is pushed.
Known limits: DB tests not run (no Docker). Findings 2 and 3 left open (minor).
What is left or risky: Finding 3 (send-time event switch for offers) and 2 (dry-run parity).

## Founder said
nothing
