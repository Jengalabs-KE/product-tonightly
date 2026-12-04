Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] packages/analytics/src/sql.ts:18 (`MIGRATION_PENDING = true`) The database does not know the new events or the new words yet.
   - `private.event_reject_reason` (supabase/migrations/20261130120000_b32_warehouse.sql:145-205) returns `unknown_event` or `bad_property` for them. Anything that ships sending them before the migration (pbp98's mute tap, the Explore screens, a server sending `alert_sent` with `in_app`) loses those events without an error. The rejection is a returned reason, not a raised error, so no user action breaks; only the counts are wrong.
   - Nothing outside this package's own test enforces the order.
   - The builder names this and could not write the migration (supabase/ is outside the part).
   - Suggested fix: a follow-up row that runs `pnpm --filter @tonightly/analytics plan:sql` into a new migration sorting last, and sets the flag to false. Mark pbp97, pbp98 and any screen that sends these events as depending on that row.
2. [low] packages/analytics/test/plan.test.ts:58-61 While the flag is on, the exact-match test does `return` and so shows as passed, not skipped, and the generated SQL text (`trackingPlanSql()`) is compared with nothing. The additive test (:68-88) does hold the line on events, properties, words and required, which is what matters for older apps. Suggested fix: `it.skipIf(MIGRATION_PENDING)` so the run shows the test as skipped while the migration is owed.
Tests: pass
Verdict: minors only

Reviewed: oracle/pbp96 at e17129f9 (`git diff e5260c04...e17129f9`: packages/analytics src and tests, plus the hand-over).

## Round 1 earned (decision 144 (6))
Yes. Each "Done when" line has its test: the contract tests, every catalogue alert mapped, no typed words or precise location. The hand-over pastes the package's full test, lint and typecheck runs (`Tests 122 passed (122)`, lint and tsc clean). It has a self-check, the doc differences and the known limits. The package has no database tests.

## What held
- Scope: the nine events of the row plus `alert_unmuted` and `watch_ended`, which doc 22 part 5 names with them; four existing events only widened; one alert name map. `contract.ts` untouched. Nothing outside packages/analytics. The three other doc-22 events (`did_you_go_answered`, `account_deletion_requested`, `recap_viewed`) are rightly left out: they are not in the row's goal, and one needs a privacy decision.
- Widening only adds: old words stay, no property becomes required (`plan_shared` keeps `mode` and `shape` as its only required ones). The reworked test checks this against the newest migration's plan for every deployed event: from, area, every property and word, and required.
- Privacy: every new property is a fixed word list, a whole number, a yes/no or a uuid. No free text and no point: `position` is a rank, `minutes_from_create` and `reasons` are counts. `run_id` (uuid) is already carried by the six ask events in the deployed plan, so it opens no new join.
- Alert map: `satisfies Record<string, AlertType>` makes every tracked name a real word, and the test reads `services/notify/src/catalogue.ts` and fails on a catalogue alert with no name (plus a guard test so a changed file shape cannot pass empty). `trackedAlertName` uses `Object.hasOwn`, so `"toString"` and the like are not names.
- Other users of the package: apps/mobile imports it, but its own feed and route types are separate. `TRACK_FEED` in apps/mobile/src/features/explore/hub/nav.ts is a `Partial<Record<...>>` of its own words, so adding words cannot break it. No exhaustive switch over these unions was found in apps or services.

## Tests (this Mac, load about 21, worktree of e17129f9 using the main checkout's installed packages; the lockfile change on main does not touch this package)
- `TEST_DB_REUSE=1 timeout 900 npx vitest run` in packages/analytics (the package's 5 test files, including the new explore-events.test.ts and the changed plan.test.ts): `Test Files 5 passed (5)`, `Tests 122 passed (122)`.
- `npx tsc --noEmit` in packages/analytics: exit 0, no output.
- Not run: lint (the builder's clean run stands), apps/mobile typecheck (the builder did not run it either; nothing found by reading that the wider unions break). No database test exists for this part.
