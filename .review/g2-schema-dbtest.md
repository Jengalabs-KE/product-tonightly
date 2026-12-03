# G2 schema: database test record (Mac, 4 Dec 2026)

**Result: PASS.** No failure that comes from this branch.

Tree: `oracle/g2schema-mac` 6bb9afc3 merged onto `origin/main` 453b523c (local merge, not pushed; main has since moved to 0d35a481). Fresh database `tonightly_g2_dbtest` (49 migrations) in the local `supabase_db_tonightly` container. The server orchestrator had no run for this branch.

## Database tests (pgTAP)
All 24 files pass: 2,688 ok, 0 not ok, 0 errors. Includes g2_review_fixes 21, g2_group_loop 132, g2_holds_approvals 88, g4_self_booking 42, 001_coverage 1464, 012_deletion 47.

## API suite
327 tests: 322 passed, 5 failed.
- 4 fail the same way on plain main (same machine, fresh database from main): 3 in `linkouts.test.ts` (counts per day) and `places-approvals-system.test.ts` "the organiser's tap is recorded..." (expiry 154 ms over the 30-minute cap: clock gap between the database container and the host).
- 1, `plan-rules.test.ts` "a re-opened Plan starts its vote again...", failed once in the full run, then passed in 3 of 3 reruns of that file on this tree (23/23 each): flaky.

## Note on the set-up
`apps/api/scripts/test-db.sh` fails on this Mac: the shared local `postgres` database has app policies on `realtime.messages`, which the script copies before schema `private` exists. A temporary copy of the script that skips copied `CREATE POLICY` lines was used (the migrations create them again). The repo script is unchanged.
