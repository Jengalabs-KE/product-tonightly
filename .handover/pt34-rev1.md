# Hand-over: pt34 rev1 (review round 1)

Status: finished
Model and effort: opus, high
Branch: claude/pt34-rev1-a1-kzt185 (from origin/oracle/pt34 at 00a5f857)
Report: `.review/pt34-r1.md`. 12 findings: 0 blockers, 4 majors, 6 minors, 2 lows. Tests: pass. Verdict: fix needed.

## Round 1 earned (decision 144 (6))

- The build brief's "Done when" has a test for each edge case: yes (copied into the review brief; the builder's self-check answers each line).
- `.handover/pt34-build.md` pastes the test, typecheck and lint output for what the diff touches: yes. Lint: 7 packages done. Typecheck: 6 done; `tests` is red at the base and not touched by this part. Counts are pasted for huddle-engine, contracts, notify and api.
- It has a self-check and known limits: yes (sections "Self-check against the brief" and "Known limits").

Round 1 was earned.

## Each build "Done when" line

- Reminder times are half-way and 1 hour before closing, for both flows, with the short-vote edge cases: **holds** in the engine (tests pass). Two gaps: an older-flow re-open with the default 1-hour deadline gets no reminder (finding 6), and a re-open with the same closing time skips its reminders (finding 5).
- Only people who still owe a vote are chosen: **does not hold on the group loop**. Friends invited from the app who have not replied are never chosen (finding 1, major). It holds on the older flow.
- A group-loop plan now gets reminders; a moved deadline replaces them; a closed plan sends none; a repeated timer sends no second message: **holds in the code**. The claim, the send and the commit are in one transaction, with a unique key; the timer's due time is checked against the closing time; locked and cancelled plans are checked under the row lock. The database tests for this are written but not run here. Old timers set before this change may send at the wrong time (finding 9).
- Only the organiser or co-organiser can nudge; a second nudge inside the window is refused, also when two arrive together: **holds**. The plan row is locked, and READ COMMITTED means the second tap sees the first one's row. The `nudge` block is null for everyone else.
- No response or message tells anyone else who has not voted: **holds**. Only counts are shown, and only to the organiser and co-organiser. The reminder's own "N of M voted" counts do not match the reminder rule (finding 7), but they name nobody.
- The message names the closing time and obeys the person's switch, quiet hours and daily limit: **partly**. The words name the closing time and the switch works. But a reminder held by quiet hours can still go out after the vote closes (finding 3, major), and there is no per-plan cap. On the plan's own day the daily limit does not apply either (finding 2, major, from the architecture note).

Architecture note (plan/21 section 6): checked. Nothing caps one person's messages about one plan; see finding 2.
The older flow's "answer the time" and "pitch" nudges are gone, which drops an MVP promise (docs/product/03 D15): see finding 4.
Rules: no secrets, no real people's data, no workflow files and no `main` changes in the diff. The coverage-test edit is in a different hunk from ps29's and merges cleanly. `main` has not changed the files this part touches since the branch was cut.

## Tests run (targeted, each wrapped in `timeout 900`)

- `pnpm install --frozen-lockfile`: links everything, then exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp). This is the environment, not the change.
- `pnpm --filter @tonightly/huddle-engine exec vitest run`: `Test Files  15 passed (15)` / `Tests  190 passed (190)`
- `pnpm --filter @tonightly/contracts exec vitest run`: `Test Files  3 passed (3)` / `Tests  26 passed (26)`
- `pnpm --filter @tonightly/notify exec vitest run test/vote-nudge.test.ts test/templates.test.ts test/policy.test.ts test/config-catalogue.test.ts test/plan-cap.test.ts`: `Test Files  5 passed (5)` / `Tests  172 passed (172)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-nudges-pure.test.ts test/coverage.test.ts test/route-table.test.ts test/plans-repick-pure.test.ts`: the first run failed (4 files) because `@tonightly/huddle-engine` had no build. After `pnpm --filter @tonightly/huddle-engine --filter @tonightly/contracts --filter @tonightly/geo run build`: `Test Files  4 passed (4)` / `Tests  31 passed (31)`

Not run here (no database): `test/contract/plans-nudges.test.ts`, `test/worker/worker.test.ts`, and `supabase/tests/001_coverage_test.sql`. They are not counted as run. I did not run typecheck or lint (not in the review brief's test list).

## Founder said

Nothing so far.
