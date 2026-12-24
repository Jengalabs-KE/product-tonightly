# PXRANKREDS: the ranking faults on plain main

Status: finished

Model: the one the brief set (model names are kept out of the repository). Effort: high.

## In short

- Faults 3 and 4 of `.handover/pxmainreds.md` are fixed. Faults 1, 2 and 5 are not in this task.
- **One new migration:** `supabase/migrations/20261224070000_pxrankreds_01_trend_tables_rights.sql`.
- **No product rule changed.** No test was skipped, deleted or loosened.

## What changed

**Made-up data (fault 3).** `packages/fixtures/src/venues.ts`: menus and dishes of removed places are dropped after
every place is made. The database keeps no menu for a removed place, so the made-up world now has none either.
Only the menu tables differ from before: 73 to 72 menus, 801 to 787 dishes. Every other table and made-up file is
identical. One new test in `packages/fixtures/test/world.test.ts`; it failed before the fix.

**Check 3, direct rights on ranking tables: the rule was right, the code was wrong.**
- The documents put schema `ranking` with the service key only, through functions (`packages/ranking/README.md`,
  `docs/product/19-social-buzz.md`). The first ranking migration and the buzz migration take every direct table
  right from the service key.
- One later migration (trend counts, 9 December) gave it direct rights on two tables. No other ranking table has
  them. Its own note says "service role only", which holds without them.
- Nothing documented uses them: takedown, removal, opt-out, purge and the staff view run through functions, and
  the trend-count job connects as the database owner.
- The new migration takes them back. The check itself is unchanged. Three notes updated to match:
  `services/ingest/TIKTOK_TRENDS.md`, and new checks in `supabase/tests/pdttc_tiktok_trend_counts_test.sql`
  (no direct right; takedown and purge still work for the service key). Two of those checks failed before the
  migration.

**Check 14, what the app roles may call: the code was right, the test's list was behind.**
- The seven names are read rules added after the check was written. Each runs as the reader, so the reader must
  be allowed to call it.
- `supabase/tests/001_coverage_test.sql`, the whole list of what the app roles may call, already names all seven
  with a reason. The ranking check now names the same seven. It still demands the exact set.
- The check reported extra names only, none missing.
- For Nilay, if wanted: unlike some older entries in that list, these seven cite no numbered decision.
  `source_quality_extra` returns a count and a time rather than yes or no, and answers zero to anyone not staff.

## Tests run

Only the changed files and those beside them. No full suite, no journeys, no API, web or phone tests, no
whole-repository type check or lint.

Before, on `origin/main` code:

```
fixtures (with the new test)   Tests  1 failed | 37 passed (38)
ranking database               Test Files  8 failed | 2 passed (10); Tests  3 passed | 135 skipped (138)
ranking SQL                    total 299 checks, 2 failed, 1 files with problems
warehouse rebuild              failed: violates foreign key constraint "menu_items_menu_id_fkey"
warehouse pytest               1 failed, 51 passed, 12 skipped
trend-count SQL (new checks)   40 ok, 2 not ok, 0 errors
```

After:

```
fixtures                       Test Files  2 passed (2); Tests  38 passed (38)
ranking database               Test Files  10 passed (10); Tests  138 passed (138)
ranking SQL                    total 299 checks, 0 failed, 0 files with problems
warehouse rebuild              finished (exit 0)
warehouse pytest               64 passed
trend-count SQL                42 ok, 0 not ok, 0 errors
trend-count job pytest         71 passed
plansy-names migration test    Tests  4 passed (4)
fixtures tsc, eslint on the two changed files   clean
```

## Done when

| Line of the brief | State |
|---|---|
| Start from current origin/main | Done; main had not moved at the end. |
| Fix the made-up data behind the ranking database tests | Done: 138 passed. |
| Fix the warehouse rebuild and its pytest | Done: rebuild finishes, 64 passed. |
| Fix the two ranking SQL checks; decide which side is right and say why | Done: above. |
| If the product rule would change, stop and say so | It does not change. |
| Never skip, delete or weaken a test | Held. Check 14's list grew to match the list already on main. |
| Show the failing run first; tests and type checks of what changed | Done: above. |

## Known limits

- The database was Postgres 17 from the local stack, not the server's. The new migration has not run on staging.
- If the trend-count job is ever given a login that is not the database owner, it reads and writes those two
  tables with plain SQL and would be refused. It would then need functions. No document plans such a login; the
  job also makes no web request today.
- `scripts/db-start.sh` still fails when its Docker network does not exist yet (seen by pxmainreds too). The
  network was made by hand with the same localhost bind.
- The warehouse image was built outside the repository from the same Dockerfile, with this container's proxy
  certificate added.
- The branch name given to this session does not follow the repository's branch naming rule (rule 8). Land the
  commits without keeping that name in the merge message.

## What is left

Land the branch, and apply the one migration wherever main's migrations are applied. `STATUS.md` has a new entry.

## Founder said

Nothing typed in this session.
