# Hand-over: pt35 review, round 1

Status: finished
Model: Opus 5.5, effort: high
Branch: claude/pt35-rev1-a1-fxnmv2 (from origin/oracle/pt35 at 96d8c91c)
Report: `.review/pt35-r1.md`. 10 findings: 0 blockers, 3 majors, 6 minors, 1 low. Tests: pass. Verdict: fix needed.

## Round 1 earned (decision 144 (6))

1. The build brief had a "Done when" with a test per edge case: yes (copied in the review brief).
2. `.handover/pt35-build.md` gives the test, typecheck and lint results of what the diff touches: yes. Test counts are pasted. Lint and typecheck are reported as passing ("print nothing"), with no output pasted. I re-ran `tsc --noEmit` for `@tonightly/api`: it passed.
3. It has a self-check and known limits: yes.

## Build "Done when", line by line

- Going, Maybe and Can't go for members and guests; a Maybe not counted as going: the routes hold; six counts elsewhere still count a Maybe as going (finding 3, major).
- Check due 3 hours before, moves with the time, not sent for closed or late-decided plans: holds; edge cases in findings 5, 6 and 9 (minor).
- Yes, no and late set the state; own answer only: holds.
- A "no" lowers the counted head count and leaves a hand-set one: holds for the head count; the resize offer ignores the hand-set count (finding 2, major).
- Resize offer to organiser and co-organiser only, only when the booking is larger, a difference of 1 does not push: who sees it and the push rule hold; a hand-set count gives a wrong offer (finding 2); Going to Maybe gives no push (finding 4, minor).
- No booking changed without the tap, no table released by a timer: holds.

The friend cap (look-for item 3): the check does not do its job for plans made ahead (no friend is pushed), and for same-day plans it takes the leave-now reminder's slot (finding 1, major). This needs Nilay's call.

## Tests (targeted only, each run under `timeout 900`)

Set-up: `pnpm install --frozen-lockfile` (exit 0); built geo, ui-web, fixtures, payments, analytics. I also had to build `@tonightly/huddle-engine`: without it, 4 of the 5 API test files failed with "Failed to resolve entry for package @tonightly/huddle-engine". After building it, all passed.

- `pnpm --filter @tonightly/huddle-engine exec vitest run`: ` Test Files  15 passed (15)` ` Tests  187 passed (187)`
- `pnpm --filter @tonightly/contracts exec vitest run`: ` Test Files  3 passed (3)` ` Tests  26 passed (26)`
- `pnpm --filter @tonightly/notify exec vitest run test/templates.test.ts test/config-catalogue.test.ts test/plan-cap.test.ts test/api-written-types.test.ts`: ` Test Files  4 passed (4)` ` Tests  82 passed (82)`
- `pnpm --filter @tonightly/web exec vitest run "app/(guest)/_tests"`: ` Test Files  11 passed (11)` ` Tests  126 passed (126)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-still-coming-pure.test.ts test/plans-repick-pure.test.ts test/route-table.test.ts test/night-window.test.ts test/fix1-wire.test.ts`: ` Test Files  5 passed (5)` ` Tests  50 passed (50)`
- Extra: `pnpm --filter @tonightly/api exec tsc --noEmit -p .`: exit 0.

Not run: every database test (no database here). That includes `test/contract/plans-still-coming.test.ts`, the migration, and the notify database cap test. They gate later on the server.

## Founder said

(nothing)
