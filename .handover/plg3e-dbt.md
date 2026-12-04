# plg3e-dbt: scenario tests on the real Supabase Postgres

Status: finished

- Session: plg3e-dbt-a1, model Opus 5.5 (opus), effort high.
- Branch: oracle/plg3e-dbt-a1. Tree tested: oracle/plg3e at **514cc3a0** (`git log --oneline -3` showed it as the head).
- Migrations in `supabase/migrations`: 48 `.sql` files. The test database was built from all 48.
- Stack: `supabase_db_tonightly` was already running (up 4 days, Postgres on 127.0.0.1:54422). I did not start, stop,
  restart or reset it. I built and used only my own database, `plg3e_dbt`.
- No code, test, script or migration changed. No rerun was needed: nothing failed.

## Results

All commands ran through the server's heavy-test gate, on sha 514cc3a0.

| command | pass/fail | counts | first failures |
|---|---|---|---|
| `pnpm install --frozen-lockfile --config.strict-dep-builds=false` | pass | 24 workspace projects, 1192 packages, lockfile up to date | none (esbuild and sharp builds await approval, as before; not needed here) |
| `pnpm --filter @tonightly/geo build` | pass | `tsc -p tsconfig.build.json`, no errors | none |
| `pnpm --filter @tonightly/huddle-engine build` | pass | `tsc -p tsconfig.build.json`, no errors | none |
| `TEST_DB_NAME=plg3e_dbt bash apps/api/scripts/test-db.sh` | pass | `Built plg3e_dbt from 48 migrations.` (48 = `.sql` files in `supabase/migrations`) | none |
| `TEST_DB_REUSE=1 TEST_DATABASE_URL=…/plg3e_dbt timeout 900 pnpm exec vitest run test/scenarios --reporter=verbose` (in `apps/api`) | pass | Test files: 7 passed, 0 failed (7). Tests: 26 passed, 0 failed, 16 expected fail, 0 skipped (42). Duration 42.32 s | none |
| rerun of a failed file | not needed | nothing failed | none |

No other workspace package needed building.

## Expected failures (`it.fails`, 16)

These are recorded product gaps, not failures. Each one failed as expected on the real stack.

1. `sc-01.test.ts`: when K5 is met the organiser is asked 'Lock on X now?'
2. `sc-01.test.ts`: when everyone in has voted the organiser is asked 'Lock on X now?'
3. `sc-04.test.ts`: a tie on In and Pass goes to the shorter trip for whoever travels furthest
4. `sc-05.test.ts`: the options keep the order the organiser offered them, so the first one stands
5. `sc-05.test.ts`: the plan expires at K22 when nobody says anything
6. `sc-05.test.ts`: an invited friend who never answered is also told at the lock
7. `sc-06.test.ts`: the decided line says it was the organiser's pick
8. `sc-19.test.ts`: the organiser is told which shared setting to loosen
9. `sc-19.test.ts`: the concierge offers 2 new options
10. `shapes-bc.test.ts` (shape B: row 1): everyone in has answered the slots: the organiser's tap is an early lock
11. `shapes-bc.test.ts` (shape B finding: the winning slot is never applied): a slot tie goes to the earlier slot: the table time is that slot
12. `shapes-bc.test.ts` (shape C finding: the winning slot is never applied): a slot tie goes to the earlier slot: the table time is that slot
13. `shapes-bc.test.ts` (row 19 on shapes B and C): shape B: the only place breaks a limit, so the Plan does not lock
14. `shipped-app.test.ts`: the organiser can record their own booking
15. `shipped-app.test.ts`: "We're here" moves the plan to happened
16. `shipped-app.test.ts`: the check-in writes a visits row

`shapes-bc.test.ts` holds 16 tests, 4 of them `it.fails` (items 10 to 13); the other six files hold 26 tests, 12 of
them `it.fails`. This matches the context pack.

## First failures

None. No test failed, so no file was rerun.

## For the merge seat

The plg3e scenarios are green on the real Supabase Postgres at 514cc3a0 (7 files passed; 26 passed, 16 expected
fail, 42 tests), exactly the same counts as the stand-in run.

## Founder said

Nothing.
