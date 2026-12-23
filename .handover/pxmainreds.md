# PXMAINREDS: the failures that also happen on plain main

Status: finished

Model: the one the brief set (model names are kept out of the repository). Effort: high.

## In short

- **The WhatsApp service build is a real fault.** It does not stop a staging release: the build commands of the
  staging API and web images pass. It does make the whole-repository `pnpm build` fail.
- **One failure was only a date** (nairobi_listings). It is fixed with a fixed clock in that one test.
- **The rest are real faults** in tests or made-up data. None is fixed here. Each is described below.
- None of them comes from the machine.

## How they were run

Code: `origin/main` at dfcf13d55. A cloud container, Node 22.24.0, the repo's local database stack (Postgres 17).

- "Today": the real clock, 23 December 2026, about 20:55 to 21:20 UTC (around midnight in Nairobi).
- "20 Dec": the clock set to 20 December 2026, about 09:00 UTC, ticking. The test processes and the database
  were both moved. Both must use the same offset: with about five minutes between them, one buzz test failed
  that passes when they agree.

| Failure | Today | 20 Dec | What it is |
|---|---|---|---|
| WhatsApp service build | fails | fails | real fault (code) |
| visible-name test | fails | fails | real fault (test's allowed list) |
| ranking database tests | fail | fail | real fault (made-up data) |
| ranking SQL checks | 2 not ok | 2 not ok | real fault (rule and code disagree) |
| warehouse fixtures rebuild | fails | fails | same cause as ranking database tests |
| warehouse pytest, 1 test | fails | fails | follows from the rebuild |
| meetup, 1 test | fails | fails | real fault (test is out of date) |
| nairobi_listings, 1 test | fails | fails | **date in a test**, fixed |

## What changed

`services/scrapers/nairobi_listings/tests/test_gate.py`, `test_resting_host_is_not_asked` only. The test rests a
host until 24 hours after its `NOW` (10 December 2026). The job ends a rest by the wall clock (`job.py`), so from
11 December the rest was already over. The test now holds the job's clock at `NOW`. No assertion changed.
With the clock at 10 December, main's unchanged file passed, which shows the date was the only cause.

No product code, migration or setting changed. No database step.

## Real faults, one task each

**1. WhatsApp service build** (`pnpm --filter @tonightly/whatsapp-gateway build`), since the merge of 3 December
(7cf1cff0f).
- `src/people/cli.ts` imports `../../evals/people-run.js`. The build allows only files under `src/`, so it stops
  with two `error TS6059`. Type check and tests do not see it.
- The failed build also leaves four compiled files in `services/whatsapp/evals/`, which git does not ignore. Delete
  them after trying it.
- Release: no package depends on this one, and the API imports its source by path. Nothing in the repo reads its
  `dist/`. `pnpm --filter "@tonightly/api..." build` and `pnpm --filter "@tonightly/web..." build` pass (run on the
  host; the Docker images themselves were not built). The CI workflow has no build step.
- Likely fix: move `cli.ts` out of `src/`, or leave it out in `tsconfig.build.json`.

**2. visible-name test** (`tests/unit/visible-name.test.ts`): six lines say the old name. All six are storage key
names, the pattern that clears them, or a code comment. A person does not see them on screen.
- `apps/mobile/src/features/plan/data/remindSheet.ts:5`
- `apps/mobile/src/shell/leaving.ts:13`
- `apps/mobile/src/shell/push.ts:13` and `:15`
- `apps/web/src/consumer/session/SessionProvider.tsx:45`
- `apps/web/src/consumer/session/browserKeys.ts:14`

The test's list of allowed code names was not extended when these were written. Likely fix: add each, file by
file. Renaming the keys would lose what people have saved. This widens what the test lets through, so it was not
done here.

**3. Made-up data against the removed-place rule** (ranking database tests, warehouse rebuild, warehouse pytest).
- The made-up Nairobi gives one menu (14 dishes) to a place marked `removed`.
- The database drops a menu for a removed place without an error (pf18, 23 December). The dishes are still
  inserted, and fail: `menu_items_menu_id_fkey`.
- So 8 of 9 ranking database files do not load and 135 tests are skipped. The warehouse rebuild stops, 12 pytest
  tests are skipped, and `test_build_needs_no_database` finds no files and fails.
- The rule is doing its job. Likely fix: in `packages/fixtures/src/world.ts`, drop the menus and dishes of removed
  places after they are generated (the random sequence stays the same).
- Tried in a temporary edit, not committed: **ranking 137 of 137 and warehouse 64 of 64 pass, today and on 20 Dec.**
  So no date fault hides behind this one. The fixtures package's own tests were not run with the edit.

**4. Ranking SQL checks** (`packages/ranking/sql-tests/b25_001_rights_test.sql`):
- Check 3: the rule says no role has a direct right on a `ranking` table. Migration
  `20261209116000_pdttc_tiktok_trend_counts.sql` gives the service key direct rights on `tiktok_trend_counts` and
  `tiktok_trend_optouts`. The app roles have none. Decide: keep the rights and name the two tables in the check, or
  move the access into functions.
- Check 14: the test's list of functions the app roles may call is behind. It lacks `activity_has_source`,
  `event_source_live`, `is_going_out`, `plan_kept_place`, `plan_votes_hidden`, `source_quality_extra` and
  `take_listed`. `supabase/tests/001_coverage_test.sql` already lists all seven. Likely fix: bring this list level.

**5. meetup** (`tests/test_gate.py::test_purge_source_before_the_first_run_stops_it`), since 155609f86
(23 December). Line 163 asserts that `purge-source` on an empty store leaves no source row
(`purged_sources() == set()`). It now makes the row on purpose, so the kill switch is better than the test says.
The other assertions pass (tried with that one line skipped in a throwaway copy). Likely fix: change line 163 to
expect `{"scrape:meetup"}`. That changes what the test asserts, so it was not done here.

## Tests run

No full suite, no journeys, no API or phone tests, no type check or lint of the whole repo.

```
visible-name            today and 20 Dec:  Tests  1 failed | 4 passed (5)
ranking database        today and 20 Dec:  Test Files 8 failed | 1 passed (9); Tests 2 passed | 135 skipped (137)
ranking SQL             today and 20 Dec:  total 299 checks, 2 failed, 1 files with problems
warehouse rebuild       today and 20 Dec:  failed (menu_items_menu_id_fkey)
warehouse pytest        today and 20 Dec:  1 failed, 51 passed, 12 skipped
meetup                  today and 20 Dec:  1 failed, 75 passed, 1 skipped (the skip needs DISCOVERY_TEST_DATABASE_URL)
nairobi_listings before today and 20 Dec:  1 failed, 68 passed
nairobi_listings after  today and 20 Dec:  69 passed
test_gate.py after      June 2030:         16 passed
ruff on test_gate.py:                      All checks passed!
with the temporary edit for fault 3 (not committed):
ranking database        today and 20 Dec:  Test Files 9 passed (9); Tests 137 passed (137)
warehouse pytest        today and 20 Dec:  64 passed
```

## Done when

| Line of the brief | State |
|---|---|
| Start from current origin/main | Done: dfcf13d55; main had not moved at the end. |
| WhatsApp build first; say if main can be released | Done: real fault; staging build commands pass (fault 1). |
| Run each on main as it is and on 20 December 2026 | Done: table above. |
| Say for each: date, machine or real fault | Done: table above. |
| Fix the date-only ones with a fixed clock | Done: one (nairobi_listings). |
| Never skip, delete or weaken a test | Held. |
| Describe real faults, do not fix them | Done: five above. |
| Leave the late-close API test and the Ask (answer) snapshot | Left to pxtworeds; not run. |

## Known limits

- The database was Postgres 17 from the local stack, not the server's.
- The warehouse image could not fetch Python packages from inside Docker here. It was built outside the
  repository from the same Dockerfile, with this container's proxy certificate added.
- `scripts/db-start.sh` failed on this machine's newer Docker when the network did not exist yet. The network was
  made by hand with the same localhost bind. Worth a small look if a new server is set up.

## What is left

Land the branch. Open one task for each of faults 1 to 5.

## Founder said

Nothing typed in this session.
