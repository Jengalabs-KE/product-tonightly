# Hand-over: ps29 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/ps29-rev1-a1-zwcgog (from origin/oracle/ps29 at 6cf96c49)
Report: .review/ps29-r1.md (8 findings: 0 blockers, 1 major, 5 minors, 2 lows; Tests: pass; Verdict: fix needed)

## Round 1 earned (decision 144 (6))

1. Build "Done when" with a test per edge case: yes. The build hand-over maps each line to unit tests and to database test
   steps in supabase/tests/ps29_editorial_test.sql.
2. Test, typecheck and lint output of what the diff touches: test count lines are pasted; typecheck and lint only say
   "pass" / "Done", no output pasted (finding 5, minor).
3. Self-check and known limits: both present.

## Build "Done when", judged

- Publish refused with 9 or 21, allowed with 10 and 20: holds (action count check, table trigger at 20, unit and database tests).
- No or too short a reason, a duplicate, a place outside the area refused: holds (function, check constraint, unique key, trigger).
  Small gap: reason length counted differently in app and database (finding 7, low).
- Month turns at midnight Nairobi, not UTC: holds (`date_trunc` on the city's time zone in SQL, `Intl` with the city's zone in
  the API and admin; tests at 20:59:59Z and 21:00Z).
- GET /editorial gives only this month's published picks of live places, in order, else an empty list: holds. It reads with the
  service key but filters on published, this month, this area and `editorial_showable`, and returns only PlaceCard fields.
  Direct REST reads of the table are wider (finding 4, minor).
- Only curator and founder run the actions, each writes an audit row: holds (`admin_begin` with curator/founder first in all five
  functions; `admin_log` in each; app-role execute revoked). Concurrency: two curators adding the 20th and 21st are serialised by
  the advisory lock and the trigger, so it holds; removes and publish/unpublish can deadlock (finding 2, minor).
- Admin page shows the count, adds, removes and publishes: holds. Database refusals (takedown, opt-out) reach the curator in
  words through the action's error message.
- Method doc exists and matches the numbers: holds (10, 20, 10 to 200, 90 days, 2 months ahead, Africa/Nairobi); one sentence
  about ended months does not match the functions (finding 6, minor).

## Main finding

Finding 1 (major): the drop trigger deletes picks whenever a place goes to `hidden`, which in B21 also happens on a moderation
hide (overturnable on appeal), a place merge (undoable) and a takedown hide that is later rejected. The curator's picks are lost
for good though the read already hides non-live places. Delete only on `removed`; let the read-time check handle `hidden`.

## Other checks

- Migration order: newest migration on origin/main is 20261208123000; this one (20261209092900) applies after it. ps25's
  migration (20261209092500) and ps30's (20261209093000) do not touch the same objects.
- No `ranking.*` function redefined. Security definer functions all pin `search_path = ''`. All 15 new functions are revoked
  from public, anon and authenticated.
- Venue checks match the collections' `admin_collection_problems` (live, takedown, opt-out incl. STOP and paused, closed,
  checked within 90 days), with area in place of city. The collections' per-collection "never" rules are not carried over; the
  brief did not ask for them.
- Merge with ps30 (git merge-tree): text conflicts in apps/admin/src/contract/admin.ts, apps/admin/test/db/rights.test.ts and
  apps/api/src/app.ts, all from both parts appending at the end of the same list; keep both sides. roles.ts, routes.ts and
  index.ts merge on their own. Merge with ps25: no conflicts. 001_coverage_test.sql: no conflict with either.
- Rules: no secrets, no real people's data (fixtures are "Test Editorial Place n", a fake number), no workflow or `main` changes.

## Tests run (targeted, each under `timeout 900`)

Install: `pnpm install --frozen-lockfile` exited 1 on ignored build scripts (esbuild, sharp) but linked. Built
`@tonightly/huddle-engine` and `@tonightly/geo` first.

- `pnpm --filter @tonightly/api exec vitest run --config src/modules/editorial/vitest.config.ts`
  ` Test Files  1 passed (1)` / `      Tests  6 passed (6)`
- `pnpm --filter @tonightly/admin test`
  ` Test Files  6 passed (6)` / `      Tests  61 passed (61)`
- `pnpm --filter @tonightly/contracts exec vitest run test/editorial.test.ts`
  ` Test Files  1 passed (1)` / `      Tests  3 passed (3)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/coverage.test.ts test/route-table.test.ts`
  ` Test Files  2 passed (2)` / `      Tests  13 passed (13)`

Could not run (no database here; not counted as run): supabase/tests/ps29_editorial_test.sql, supabase/tests/001_coverage_test.sql,
apps/api/test/contract/editorial.test.ts, apps/admin/test/db/rights.test.ts. The migration was not applied to the full chain.

## Founder said

Nothing was said in this session.
