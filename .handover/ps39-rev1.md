# Hand-over: ps39 review round 1

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/ps39-rev1-a1-mkv9jm (started from origin/oracle/ps39 at 67df6857)
Kind: review, round 1. Report only; nothing fixed.

## Result

Report: `.review/ps39-r1.md`. Findings 14: 0 blockers, 5 majors, 7 minors, 2 low. Tests: pass (every targeted test that could run here). Verdict: fix needed.

Round 1 was earned: the build brief had a "Done when" with a test per edge case, the builder pasted test, typecheck and lint output, and the self-check and known limits are in `.handover/ps39-build.md`.

Majors, in short:
1. Pitch a spot never checks hours: a place known to be closed at the Plan's time is offered as an idea.
2. An advisory hides or warns a day early on windows that run past midnight (a Tuesday CBD hide empties CBD from Monday's For You).
3. The 50-ask set runs `askPicks`, which no live route calls; Tilly's chat (`find_things`) still orders its own cards, reads no advisory and keeps started events.
4. For You drops every event after tonight (its SQL picks events for 7 days; the engine window ends at 05:00).
5. T6 and T22 hold only in the eval: live rows carry no weekly hours, friends' saves or activity, and `trendRow` is not used by any route.

Decision for Nilay (T25): lists keep an event that is on now until it ends; picks drop it at its start. Written up in the report.

Every build "Done when" line and every "Look for" 5 point is answered in the report, in its own sections.

## Tests run (commands and counts)

Setup: `pnpm install --frozen-lockfile` (exits 1 on ERR_PNPM_IGNORED_BUILDS for esbuild/sharp; packages installed, as on the builder's Mac), then `pnpm --dir packages/geo run build`, `pnpm --dir packages/huddle-engine run build`, `pnpm --dir packages/fixtures run build` (a fresh container has no `dist`; `turbo run build` failed here with "Exec format error").

- `timeout 900 pnpm --dir packages/ranking exec vitest run test/engine.test.ts`: Test Files 1 passed (1), Tests 32 passed (32).
- `TEST_DB_REUSE=1 timeout 900 pnpm --dir apps/api exec vitest run test/engine-paths.test.ts test/picks-eval.test.ts`: Test Files 2 passed (2), Tests 10 passed (10). The 50-ask runner inside it: 48 of 50; English 34 of 35; Swahili, Sheng and mixed 14 of 15, failure rate 6.7%.
- `timeout 900 pnpm --dir packages/contracts exec vitest run`: Test Files 3 passed (3), Tests 26 passed (26).
- `TEST_DB_REUSE=1 timeout 900 pnpm --dir apps/api exec vitest run --config src/modules/ask/vitest.config.ts`: not complete. No database here (no Docker daemon). 1 file passed (12 tests); 5 files (64 tests) could not connect (ECONNREFUSED 127.0.0.1:54422).
- API contract tests: not run (need the database). Left out: contract/wiring, contract/plans, contract/plans-lifecycle, privacy/no-leak, integration/plan-flow, scenarios/sc-19, route-table.
- Scratch checks (not committed, in the session scratchpad): Tuesday hide removes CBD on Monday 10:00 For You; a `open_now: false` row comes back as a Pitch idea; a Saturday event is dropped from Wednesday's For You; a started event shows on For You with "starts 20:00".

No GitHub Actions run. No `main` changes.

## Founder said

(nothing)
