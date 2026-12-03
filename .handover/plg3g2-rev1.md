# Hand-over: plg3g2 review, round 1

Status: finished
Model and effort I ran as: Opus 5.5, high

Target: `origin/oracle/plg3g2-build-mac` at `59a7b13e`, reviewed in a detached worktree. Report: `.review/plg3g2-r1.md`.

## Verdict

fix needed. Findings: 13. Blockers: 0. Majors: 4. Minors: 6. Low: 3.

The majors:
1. A claimed name can vote and its votes show in the card totals, but `plans/loop.ts` leaves every named guest out of
   the winner rule, so the card and the decision can disagree. The fix needs `loop.ts`, which is outside the build's
   file list.
2. A claim "can never mark Brian out" (plan/12 1.4), but the claimant can answer "out" with the token straight away.
3. Resetting the link frees a claimed name but keeps the claimant's votes, Can'ts, slot answers and state; the next
   claimant inherits them.
4. After a reset, light guests from before it still count; when they rejoin through the new link they count twice.

Round 1 was earned: the brief has a Done when with a test per edge case, the builder gave its test and lint count lines,
and its self-check and known limits are there.

## Tests run

- `packages/contracts`: `npx vitest run test/guests.test.ts`: 1 file passed, 4 tests passed.
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts test/guests/window.test.ts`:
  3 files passed, 12 tests passed (after building geo and huddle-engine).
- Tests: pass (targeted no-DB set only).
- DB tests: pending. Not run: `test/contract/plans-guests.test.ts`, `test/contract/plans-lifecycle.test.ts`,
  `test/guests/guest-routes.test.ts`, `test/guests/guest-rules.test.ts`. The new SQL has never run; I checked it by
  reading against `20261204130000_g2_01_group_loop.sql`.

## Not checked

- Nothing ran against a database, so the SQL, the approval trigger and the cascades are checked by reading only.
- Lint and typecheck were not re-run (the builder reported them as passing; I changed no code).
- No screens (none in this part).

## Founder said

nothing
