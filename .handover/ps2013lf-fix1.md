Status: finished
Model and effort I ran as: sonnet, medium
What I did: Rebuilt `private.admin_takedown_act` in the ps2013 migration from pt41's definition (album photo target, hide sets `held_at`, remove calls `album_photo_remove`, reject/correct list and release album photos), keeping ps2013's `items_left` changes. Added the album photo clause to the `pending` check in `admin_takedown_item`. Added a new database test for the second finding.
Files changed:
- supabase/migrations/20261209120000_ps2013_01_takedown_gaps.sql (edited in place, no new migration)
- supabase/tests/ps2013_album_takedown_test.sql (new)
- .handover/ps2013lf-fix1.md
Wiring files touched: supabase/migrations/20261209120000_ps2013_01_takedown_gaps.sql (the one migration, as the brief allows)

Tests run and result (all on a scratch merge of this branch into `origin/main`, never committed; local Postgres 16.16 with PostGIS, pgTAP and pgvector 0.8, Supabase roles and schemas stubbed by hand because Docker is not available in the cloud session; all 74 migrations applied cleanly, ps2013 after pt41):
- `psql -f supabase/tests/pt41_plan_album_test.sql`: pass, 19 `ok`, `1..19`
- `psql -f supabase/tests/ps2013_takedown_drill_test.sql`: pass, 172 `ok`, plan `1..175`, 3 `not ok` (168 to 170), all `# TODO ps209 S11` (same as before the fix)
- `psql -f supabase/tests/ps2013_album_takedown_test.sql` (new): pass, 8 `ok`, `1..8`. With the new `pending` clause removed from the function, tests 5 and 6 print `not ok` (checked), so the test does catch finding 2.
- `apps/api` `npx vitest run test/contract/album.test.ts`: pass, `Tests 15 passed (15)` (was 14 of 15)
- `apps/api` `npx vitest run test/submissions`: pass, `Test Files 2 passed (2)`, `Tests 19 passed (19)`
- `apps/admin` `npx vitest run --project db test/db/review-fixes.test.ts`: pass, `Tests 34 passed (34)`
- Lint and typecheck: not run, no TypeScript changed.

Self-check against the brief:
- Hide, remove, correct, reject, escalate on an album photo no longer raise the target error: album.test.ts 15 of 15 and pt41 test 19 `ok` on the scratch merge.
- `items_left` behaviour kept (variable, `hidden` on remove with items left, audit detail, answer untouched): drill 172 `ok` and 3 TODO, same as before; new test R1 shows remove with a named Take left gives `hidden`.
- `admin_takedown_item` does not close while a named album photo is up: new test R2 (tests 5, 6 fail without the clause, pass with it).
- Places, events, activities still work: review-fixes 34 of 34, drill unchanged.
- No file outside the list changed, no new migration: `git diff --stat` shows only the migration, the new test file and this hand-over.
- This hand-over says `Status: finished` and is pushed.

Known limits:
- Database was hand-built (no Docker), so it is not the Supabase image; storage, realtime and vault are stubs. All the targeted tests still passed on it.
- The new test needs pt41's table, so it fails on a branch without pt41; it is meant for the merged tree. (The drill is untouched, so it still runs on the bare ps2013 branch.)
- The hide path's `held_at` update and the correct/reject release for album photos are covered by pt41's and album tests as before, not by new ps2013 cases.

What is left or risky: nothing for this part. The minors named in the brief (backfill for earlier removals, Python writers' `fetchone()[0]`, `finally` around `commit()` in `removed-match.test.ts`) were not touched.

## Founder said
nothing
