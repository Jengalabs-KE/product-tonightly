Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added one helper `loopStartOf(row)` = max(created_at, settings.moved_at) in timers.ts (with `movedAtOf` moved there). `clockPlan` and `suggestionsCloseAt` now use it, and `loadLoop` (loop.ts) imports it. Fixed the loop.ts comment to "K1, and K4 for shape D". Added 4 tests in plans-move.test.ts; the main one fails without the fix.
Files changed: apps/api/src/modules/plans/timers.ts, apps/api/src/modules/plans/loop.ts, apps/api/test/contract/plans-move.test.ts, .handover/plg3m1b-fix2.md
Wiring files touched: none
Tests run and result:
- `vitest run test/contract/plans-move.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-timers.test.ts test/contract/bookings-self.test.ts test/contract/plan-rules.test.ts`: pass. "Test Files 6 passed (6) / Tests 114 passed (114)" (87 before this part, plus the 4 new tests, plus plan-rules.test.ts which also calls createPitch).
- Without the fix, plans-move.test.ts: "Tests 1 failed | 18 passed (19)"; the failing one is "a friend can still suggest after an older open-vote plan is moved to tonight". With the fix: "Tests 19 passed (19)".
- Other files that call createPitch: worker.test.ts, sc-19.test.ts, no-leak.test.ts, guest-routes.test.ts pass; plan-flow.test.ts "goes from create to locked at the deadline, with a web guest" fails ("expected false to be true"), and it fails the same way with my change stashed, so it is not from this fix (probably this container's setup).
- lint: `pnpm exec eslint .` in apps/api: pass (exit 0). The `pnpm --filter @tonightly/api lint` wrapper exits 1 here with no eslint output, because pnpm's install check fails in this container.
- typecheck: `tsc --noEmit` in apps/api: fails, but every error is in other packages (services/notify, services/agents, packages/ranking) from modules missing in this container's node_modules. No error in timers.ts, loop.ts or the test file. I could not run a clean typecheck here.
Self-check against the brief:
- Friend's suggestion accepted after an older open-vote Plan is moved to this evening: test "a friend can still suggest after an older open-vote plan is moved to tonight" (fails without the fix, passes with it). It backdates created_at by 3 days and moves to a window 3 hours ahead. Independent of the time of day (K1 gives a cutoff of yesterday 20:00 or today 12:00 or earlier for the unmoved plan in every case).
- Never-moved Plan closes as before: test "a plan never moved closes suggestions as before" (accepted while open, refused once its own deadline has passed), plus the existing "a plan never moved keeps its own cutoff" and plan-rules suggestion tests.
- Refused once the new cutoff has passed after a move: test "suggestions are refused once the new cutoff after a move has passed" (sets the organiser's own deadline in the past after the move).
- Missing or unreadable moved_at falls back to created_at: test "a missing or unreadable moved_at falls back to the made time" (not a date, a number, JSON null).
- loadLoop and clockPlan use the one helper (`loopStartOf`); earlier tests and lint pass; typecheck limits as above.
Known limits: Typecheck not clean in this container (other packages). plan-flow.test.ts fails before and after my change. The test database here was built with stand-in schemas (auth, realtime, storage, vault) and pgvector 0.8.0 from the PGXN source, so it may differ in small ways from the earlier parts' database. One small edit to the test file was made with a python one-liner instead of the Edit tool.
What is left or risky: nothing. No change needed in pitches/routes.ts. K4 for shape D also reads the helper's value through clockPlan, as the finding 2 comment says.

## Founder said
nothing
