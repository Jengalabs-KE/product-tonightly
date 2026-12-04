# pdbgate6-tests: full database pass on main 041f2282 (report only)

Status: finished
Model: opus (Opus 5.5), effort high
Branch: oracle/pdbgate6-tests-a1, folder ~/Work/state/wt/pdbgate6-tests-a1
Subject: main 041f2282 (041f22820cbcb6e615cf63c5903d1007f6bcce1c)
Started: 2026-12-04 05:42 EAT

## Results

| step | command (database) | result | counts | first failures | start (EAT) |
|---|---|---|---|---|---|
| 3 | `TEST_DB_NAME=<db> bash apps/api/scripts/test-db.sh` (pdbgate6_tap, pdbgate6_api, pdbgate6_admin) | pass | 3 of 3 built; `Built pdbgate6_tap from 58 migrations.` `Built pdbgate6_api from 58 migrations.` `Built pdbgate6_admin from 58 migrations.` | none | 05:43 |
| 4 | `supabase test db --remote=postgresql://postgres:postgres@127.0.0.1:54422/pdbgate6_tap` (CLI 3.4.0 from node_modules) | pass | Files=26, Tests=2873, `All tests successful.` `Result: PASS`. Output says `Target: custom Postgres (127.0.0.1:54422)`; pdbgate6_tap shows 26 rollbacks after the run (one per file), so it did not fall back to `postgres` | none (one NOTICE in 005: `relation "b27_purge_touched" already exists, skipping`) | 05:43 |
| 5 | in `apps/api`: `TEST_DB_NAME=pdbgate6_api TEST_DATABASE_URL=…/pdbgate6_api TEST_DB_REUSE=1 npx vitest run` | fail | Test Files 7 failed, 40 passed (47); Tests 23 failed, 472 passed, 6 expected fail, 10 skipped (511); 246.6 s. All 7 failing files are in `test/scenarios` (sc-01, sc-04, sc-05, sc-06, sc-19, shapes-bc, shipped-app). The 10 skipped are later steps in those same failing files (shapes-bc 2, sc-05 3, sc-04 1, sc-06 1, shipped-app 3), not passes. Everything outside `test/scenarios` passed, `test/contract/wiring.test.ts` included | every failure is the same check: `AssertionError: pending timers: expected [ 'K22', 'walkin_offer' ] to deeply equal []` at `ApiWalk.check test/scenarios/driver.ts:274:57`, from `ApiWalk.step driver.ts:318` (e.g. `sc-01.test.ts:29`, `sc-04.test.ts:23/128`, `sc-05.test.ts:86`, `shapes-bc.test.ts:142/160`, `shipped-app.test.ts:43`) | 05:44 |
| 5 rerun | same env, `npx vitest run test/scenarios/sc-01.test.ts` alone | fail | Test Files 1 failed (1); Tests 3 failed, 1 passed, 2 expected fail (6) | the same `pending timers: expected [ 'K22', 'walkin_offer' ] to deeply equal []`, 3 times; so not load | 05:49 |
| 6 | in `apps/admin`: `ADMIN_TEST_DB_URL=…/pdbgate6_admin npx vitest run --project db` | pass | Test Files 5 passed (5); Tests 110 passed (110); 0 skipped; 6.3 s. pdbgate6_admin shows activity after the run (2792 commits, 5 rollbacks) | none | 05:49 |
| 7 | in `services/notify`: `NOTIFY_DB_NAME=tonightly_b24_pdbgate6 NOTIFY_DB_URL=…/tonightly_b24_pdbgate6 pnpm test:db` | pass | `Built tonightly_b24_pdbgate6 from 58 migrations.`; Test Files 5 passed (5); Tests 74 passed (74); 0 skipped; 35.1 s | none | 05:49 |
| 8 | `RANKING_DB_NAME=tonightly_b25_pdbgate6 bash packages/ranking/scripts/db-create.sh --fresh`, then in `packages/ranking`: `RANKING_DB_URL=…/tonightly_b25_pdbgate6 pnpm test:db` | pass | build applied all 58 migrations (`database tonightly_b25_pdbgate6 is up to date`); Test Files 6 passed (6); Tests 48 passed (48); 0 skipped; 60.7 s. The shared `tonightly_b25` does not exist on the server, so no fallback | none | 05:50 |

## Outcome

Tests: fail. Verdict: fix needed (report: `.review/pdbgate6-r1.md`, 1 finding, 0 blockers, 1 major).

- Every database step ran. pgTAP, admin db, notify db and ranking db pass in full. The API passes everything outside
  `test/scenarios`.
- The one fault: the new plg3e scenario walks (ad94a959) fail 23 tests on one check, `pending timers: expected
  [ 'K22', 'walkin_offer' ] to deeply equal []`. plg3t (2e20227f, merged earlier) starts those two night timers at
  lock, but the walk model in `tests/scenarios/harness` does not. It fails the same alone, so it is not load or time
  of day. Product behaviour looks as designed; the test model needs the two timers.

## Set-up and checks

- Tree: main 041f2282 plus only this hand-over and the report (`git diff --name-only 041f2282...HEAD`). origin/main
  was still 041f2282 when the pass began.
- `pnpm install --frozen-lockfile` ended with the known `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp); tests still ran.
  Workspace build: `pnpm --filter "@tonightly/api^..." --filter "@tonightly/admin^..." --filter
  "@tonightly/notify^..." --filter "@tonightly/ranking^..." build` (geo, huddle-engine, fixtures).
- Every install, database build and test ran through `heavy`. The pgTAP CLI was called from `node_modules/.bin` so it
  could not start an install of its own.
- None of the five databases existed before the pass. All five are dropped: a `pg_database` query for `pdbgate6%`,
  `tonightly_b24_pdbgate6` and `tonightly_b25_pdbgate6` returns 0.

## Not run, left and risky

- Nothing in steps 3 to 8 was left unrun. Mobile tests, lint and typecheck were not run (outside this pass).
- Risk: the 10 skipped scenario steps (booked, the night happens) are not checked until the walk model is fixed.
- Gap: no pgTAP file covers pex31's two consent migrations yet.
- Not pushed. The session header says "Commit there; never push (where the brief says push, commit)", while the
  brief's step 0 asks for a push. I followed the stricter header: every step is committed on
  oracle/pdbgate6-tests-a1 and nothing is pushed, so `git status -sb` shows the branch with no upstream.

## Founder said

nothing
