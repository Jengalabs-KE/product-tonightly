Review: plrank round 1 (head 19fa2b8)
Reviewer: opus, high
Result: clean (no blocker, no major)

## What was reviewed

- Plan: agency-plan origin/main `plans/JENGA-OS-BUILD-PLAN-2026-12-02.md`, section 3. There is no row named `plrank`. The work on this branch is exactly row 131.00 `b46fix`: "Fix the failing pgTAP test `packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql` on product-tonightly `main` (gates ranking work)". It is reviewed against that row (see finding 1).
- Hand-over: `.handover/plrank-fix.md`.
- Diff `git diff origin/main...HEAD`: two files. `packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql` (+6/-2) and the hand-over. No migration or product code changed.
- Code the test covers: `ranking.record_buzz` (`supabase/migrations/20261203120000_b46_01_buzz.sql:131-178`) and the first-seen rule and `refresh_buzz` (`supabase/migrations/20261203130100_b46_03_buzz_first_seen.sql`).

## Is the diagnosis right? Yes

- `ranking.buzz_observations` is unique on `(kind, item_id, source_id, channel, day, voice_key)` (`b46_01_buzz.sql:48`). `record_buzz` takes `day` from the input, or else from `observed_at` in the city's time zone, with Nairobi as the fallback (`b46_01_buzz.sql:142-146`).
- In the old test, the first ticket signal is at `h0 - 2h` and the retry in step 4b is at `h0 + 20 min`. When those times fall on different Nairobi days, the retry inserts a second row. The scalar subqueries at test lines 79 and 81 then return two rows and the file errors out.
- I checked this in plain Postgres with the test's own expressions, every 30 minutes over one Nairobi day:
  - `sday==first_day all: true`: the new `pg_temp.sday()` always equals the first signal's local day.
  - `old split at Nairobi times: 01:00 01:30 02:00 02:30`: the old test split the row only when run between 01:00 and 02:59 Nairobi time.
- The product code is right as it stands. A signal seen again after local midnight is a new day's row. Its `first_observed_at` comes after the run hour, so re-running that hour ignores it (`b46_03_buzz_first_seen.sql`, `where ... o.first_observed_at <= as_of`). The hour's labels do not change. So fixing the test, not the SQL, is correct.
- The fix only pins `day` on the two ticket-signal records. No check was removed, skipped or weakened. `at time zone 'Africa/Nairobi'` does not depend on the session time zone.
- Sister file `b46_001_buzz_test.sql` uses a fixed clock (`pg_temp.t0()` = 2027-02-05 16:00 UTC, line 6), so it cannot fail this way.

## Tests run on this Mac

- `packages/ranking` (after `pnpm install --frozen-lockfile` in the worktree, and building `@tonightly/fixtures` and `@tonightly/geo`):
  - `pnpm run lint`: `$ eslint .`, no output (pass)
  - `pnpm run typecheck`: `$ tsc --noEmit`, no output (pass)
  - `pnpm run test`: `Test Files  8 passed (8)` / `Tests  85 passed (85)`
- `bash packages/ranking/scripts/run-sql-tests.sh` **not run.** It needs Docker and the Supabase container. The local Postgres 16 at localhost:5432 has no pgTAP, PostGIS, pgvector or supabase_vault, so no private test database could hold the migrations. Installing those would be a global change, which this lane forbids. The pgTAP evidence is the builder's run, quoted in the hand-over: `pass b46_002_buzz_hourly_test.sql: 27 checks`, `total 130 checks, 0 failed, 0 files with problems`. It was run at 01:2x Nairobi, inside the failing window shown above. Run the SQL tests once more on the server before merging (see the "Done when" section).

## Findings

| # | Finding | Severity (blocker, major, minor, low) | Evidence (file:line or test output) | Suggested fix |
| --- | --- | --- | --- | --- |
| 1 | The task name `plrank` has no row in the plan. The work is row `b46fix` (131.00), whose status still says "claimed: server b46fix". `pex15` is gated on `b46fix`, so if the tracker only records "plrank merged", the gate may not open. | minor | `git show origin/main:plans/JENGA-OS-BUILD-PLAN-2026-12-02.md`: no match for `plrank`; line 287 is `b46fix`; line 299 `pex15` says "gated: b46fix" | On merge, mark row `b46fix` done (naming branch `oracle/plrank`) and open `pex15`'s gate. Or add `plrank` as an alias in the row. |
| 2 | Pinning `day` means step 4b always hits the same row. The real case, a signal seen again after local midnight (a second row whose first-seen time is after the run hour), is now tested at no hour. The code handles it correctly by reading, but nothing proves it. | minor | `b46_002_buzz_hourly_test.sql:29,75` both pass `'day', pg_temp.sday()`; no check uses a different day | Add one check that records the same ticket signal with `'day', pg_temp.sday() + 1` and an `observed_at` after `h0`. Assert there are two rows, and that re-running `h0` leaves `snap_core` unchanged and the label `selling_fast`. |
| 3 | The hand-over's wording of the failing window is loose: "before 03:00 Nairobi" and "the hour after Nairobi midnight". The real window is 01:00 to 02:59 Nairobi (two hours, starting one hour after midnight). The hand-over also says the old failure was not reproduced. The arithmetic above now confirms it. | low | `.handover/plrank-fix.md`, "What I did" and "Known limits"; reviewer query output `old split at Nairobi times: 01:00 01:30 02:00 02:30` | Optional: correct the window in the merge note. The test comment ("the hour after midnight") could say "01:00 to 03:00 Nairobi". |

No blocker or major issues. Commit messages carry no AI credit (decision 146). No personal data was added. The file list matches the row ("that test and the code it covers").

## "Done when" (row `b46fix`): "The test passes on `main`; review under decision 144"

- **The test passes on `main`: not yet met.** The fix is on `oracle/plrank`, not on `main`. On the branch it passes per the builder's server run (27 checks, 130 total, 0 failed, run inside the failing window). The cause and the fix are confirmed above, but this review could not re-run pgTAP. It is met when the branch is merged and `run-sql-tests.sh` passes on `main` on the server. That run should ideally be between 01:00 and 03:00 Nairobi time, or with a pinned clock.
- **Review under decision 144: met.** This round found no blocker and no major, so the review loop stops here (`Result: clean`).
