Status: finished
Model and effort I ran as: fable, medium
Commit tested: 087019416 (`oracle/p10b29`), plus my one include line in `tests/vitest.config.ts`.

What I did: Ran the five suites on the server. The database suites pass: pgTAP 2317, API 148, B22 50.
The booking agent suite has 4 real failures: its tests read a migration and plan wording that are not on this branch.
Fixed two environment problems (a test include; two workspace packages not built). Nothing in product code or migrations changed.

Files changed:
- tests/vitest.config.ts
- .handover/p10b29-dbtest.md (new)

Wiring files touched: tests/vitest.config.ts (the `include` line only; now the same line as on `origin/oracle/p10b29-main-mac`)

Tests run and result (each vitest, test and build command through the heavy gate):
1. `pnpm --filter @tonightly/agents exec vitest run src/booking test/booking.test.ts`: FAIL.
   `Test Files  1 failed | 2 passed (3)`
   `Tests  4 failed | 1240 passed (1244)`
   `src/booking/state-machine.test.ts (1159 tests | 4 failed)`. `test/booking.test.ts` and `rules.test.ts` pass.
2. `pnpm --filter @tonightly/tests exec vitest run fake-venues scenarios`:
   - Before my fix, red: `No test files found, exiting with code 1` (`include: unit/**/*.test.ts`).
   - After, green: `Test Files  1 passed (1)`, `Tests  50 passed (50)`.
   - Only `fake-venues/venues.test.ts` ran. There is no `tests/scenarios/` folder on this branch, so the scenario tests did not run (see Known limits).
3. `pnpm exec supabase test db`: not run against the shared `postgres` database. It has 22 migrations applied (up to `20261130102000`); this branch has 40 files (up to `20261203130000`). 18 are missing there: `20261130110000_b09_01_api` through `20261203130000_b28_01_tilly_live`. I did not reset it.
   Run against my own database instead (`tonightly_p10b29dbt`, built from all 40 migrations):
   `pnpm exec supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_p10b29dbt`: PASS.
   `Files=20, Tests=2317`, `All tests successful.`, `Result: PASS`. 003, 004, 012, 013 and `b22_whatsapp_test.sql` are all `ok`.
4. `pnpm --filter @tonightly/api test` (script: `vitest run`; its global set-up builds the database). Run with `TEST_DB_NAME=tonightly_p10b29dbt_api` and the matching `TEST_DATABASE_URL`, so the shared `tonightly_api_test` was left alone:
   - First run, red: `Test Files  14 failed (14)`, `Tests  no tests`. `Failed to resolve entry for package "@tonightly/huddle-engine"` (no `dist/` in a fresh folder).
   - After `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build` (output is gitignored), green: `Built tonightly_p10b29dbt_api from 40 migrations.`, `Test Files  14 passed (14)`, `Tests  148 passed (148)`.
5. From `apps/api` (`pnpm -C apps/api exec vitest run --config src/modules/whatsapp/vitest.config.ts`): PASS.
   `Built tonightly_b22 from 40 migrations.`, `Test Files  6 passed (6)`, `Tests  50 passed (50)`.
Checks for the package I changed: `pnpm --filter @tonightly/tests typecheck` exit 0; `pnpm --filter @tonightly/tests lint` exit 0.

Environment failures and fixes:
- E1, command 2: the tests package only included `unit/**`. Fix: added `fake-venues/**/*.test.ts` and `scenarios/**/*.test.ts` to `include`. Red before, green after, as above.
- E2, command 4: `@tonightly/huddle-engine` and `@tonightly/geo` export `dist/`, which a fresh folder does not have. Fix: built them. No file changed. Red before, green after, as above.
- `pnpm install --frozen-lockfile` ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp). Known and harmless; I approved no build script.

Real failures: 4 tests, one cause. Severity: major (blocker for any merge of this branch as it is).
Cause: fix2 copied the booking machine (27 states) from `origin/oracle/p10b29-main-mac` (c2b1876) but this branch does not have the G2 migrations or the newer `plan/03-ai-and-agents.md` that the machine and its tests are written against. On this branch the database check `bookings_state_check` (`supabase/migrations/20261130100500_b08_06_bookings_payments.sql:14`) has the 24 old states: in a database built from this branch it does not allow `handed_off`, `held` or `released` (I read the built constraint: no `handed_off`, no `held`). So the code can produce a booking state that the database refuses. Both fixes need off-limits files (migrations, plan), so nothing was changed.
All in `services/agents/src/booking/state-machine.test.ts`:
1. "the table covers plan/03 8.2 > has the 27 states of 8.2, the same as the bookings.state check in the database", line 333: `ENOENT: no such file or directory, open '.../supabase/migrations/20261204130100_g2_02_holds_approvals.sql'`.
2. "the table covers plan/03 8.2 > DESIGN.md quotes every row of the table and every state of 8.2, and the plan has all 27 states", line 388: `expected Set{ 'draft', 'approved', …(22) } to deeply equal Set{ 'draft', 'handed_off', …(25) }`. The plan on this branch lacks `handed_off`, `held`, `released`.
3. "every 8.3 timer fires at its time and not before > every timer kind is data with a job kind, a plan line and the states it acts in", line 1318: the same `ENOENT` for `20261204130100_g2_02_holds_approvals.sql`.
4. "r3 finding 4 ... > the plan row says "Booked with Plansy" + code, or "Confirmed by you"; the old "You're booked" is gone from the table and DESIGN", line 2435: `expected '| \`confirmed\` | A clear yes. Terminal…' to contain '"Booked with Plansy" + code, or "Conf…'`. The plan row here still says `"You're booked" + code`.
What is missing here and present at c2b1876: `supabase/migrations/20261204130000_g2_01_group_loop.sql`, `20261204130100_g2_02_holds_approvals.sql`, `20261204130200_g2_03_swap_cancel_gate.sql` (and five other later migrations), the newer `plan/03-ai-and-agents.md`, and `tests/scenarios/`.
This is why fix2 saw 1214 pass: it ran in a full tree at c2b1876, not on this branch.

Self-check against the brief:
- Each command has its count lines or a reason: commands 1 to 5 above; pgTAP on the shared database has its reason and the difference.
- Every failure is marked environment or real, with evidence: E1, E2 and the 4 real failures above.
- Every environment fix is red before and green after: E1 and E2 above, same commands.
- No product file or migration changed: `git diff --name-only 087019416..HEAD` shows `.handover/p10b29-dbtest.md` and `tests/vitest.config.ts`.
- The shared `postgres` database was not reset. Every database command I ran: two read-only `select`s on `postgres` (applied migrations, database names, sessions); `test-db.sh` with `TEST_DB_NAME=tonightly_p10b29dbt`; `supabase test db --db-url` on that database; the API tests on `tonightly_p10b29dbt_api`; the B22 tests on `tonightly_b22` (the suite's own fixed name; no session was connected to it); one read of `bookings_state_check` in my database; `drop database` of my two databases at the end. No `db reset`, no `supabase stop`, no `db:start` (the stack was up).
- Status finished, committed, not pushed.

Known limits:
- The scenario tests did not run: `tests/scenarios/` is not on this branch. I did not copy it from another branch.
- pgTAP ran on my own database, not on the shared `postgres`, which is 18 migrations behind this branch.
- The database suites passing says the old 24-state schema is sound. It says nothing about the new booking states, because no migration on this branch knows them and no database test covers `handed_off`, `held` or `released`.
- One slip: I ran `pnpm --filter @tonightly/tests typecheck` (a `tsc --noEmit`) directly, not through the heavy gate. It was a few seconds. Every other heavy command went through the gate.
- The B22 run rebuilt the shared-name database `tonightly_b22` from this branch's migrations (the config fixes that name).
- I did not run the notify, ranking, warehouse, ingest or admin suites, as the brief says.

What is left or risky:
- For the orchestrator: `oracle/p10b29` needs the G2 migrations and the newer `plan/03-ai-and-agents.md` (both on `origin/oracle/p10b29-main-mac`) before the booking suite can be green and before the 27-state machine can write to the database. After that, run this part again, with the scenario tests.
- `tests/vitest.config.ts` now equals the `include` line on `p10b29-main-mac`, so a later merge should not conflict there.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
