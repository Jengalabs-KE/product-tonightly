Status: finished
Model and effort I ran as: sonnet, medium
What I did: Cherry-picked fix1's commit fa267369 (author line kept, my Part-Token trailer on the commit) onto oracle/g2keys. Checked its tests, built a local Postgres 16 and ran them. I added no new code or tests.
Files changed: supabase/migrations/20261206100000_g2_05_vote_keys.sql (new, task id g2_05); supabase/tests/g2_vote_keys_test.sql (new); supabase/tests/g2_group_loop_test.sql; apps/api/src/modules/votes/routes.ts; apps/api/test/contract/votes-keys.test.ts (new); .handover/g2keys-fix1b.md
Wiring files touched: none
Tests run and result (local Postgres 16 + PostGIS + pgvector 0.8.0 + pgTAP, stand-in auth/realtime/storage/vault, all 49 migrations applied; DB `tonightly_g2k_test` on port 54433, my own, not a preset URL):
- pgTAP `g2_vote_keys_test.sql`: pass. `1..17`, 17 ok, 0 not ok.
- pgTAP `g2_group_loop_test.sql`: pass. `1..132`, 132 ok, 0 not ok.
- `TEST_DB_REUSE=1 vitest run test/contract/votes-keys.test.ts plan-rules.test.ts plans.test.ts`: pass. `Test Files  3 passed (3)`, `Tests  37 passed (37)`.
- `pnpm --filter @tonightly/api typecheck`: pass (tsc --noEmit, no output).
- Not run: the other pgTAP files, the full API suite, turbo.
Scratch check (not committed): in a copy of the database I undid the migration (dropped `id` on both tables, the partial index, and the (pitch,user,kind) key; restored (pitch,user)). Then `g2_vote_keys_test.sql` failed 4 of 17: tests 1 and 2 (primary keys), 4 (re-pick beside the pick) and 5/14 (both rows stored). So the key and re-pick lines fail without the change.
Self-check against the brief:
- fix1's commit on the branch with its author line: `git log` shows fa267369's content as one commit, author Jenga Labs, with my trailer.
- Both tables have primary key id: pgTAP tests 1 and 2; fail without the change (scratch check).
- Pick and re-pick both store; open vote and re-pick both stay: pgTAP tests 4, 5, 14 (fail without) and votes-keys.test.ts.
- Second pick upserts to one row; open vote replaces pick (one row, never both); second re-pick 23505; guest one vote per pitch: pgTAP tests 6 to 17 and votes-keys.test.ts, all pass. These also pass on the old schema (the old (pitch,user) key already gave one row), so they guard against regression, not the change itself. The new partial index is what lets the pick/vote upsert coexist with a re-pick row; test 4/14 cover that.
- Existing vote routes pass: plan-rules.test.ts and plans.test.ts passed (37 tests with votes-keys).
- Migration version unique: `git ls-tree -r --name-only origin/main supabase/migrations | grep -c 20261206100000` printed 0; scanning every other remote branch, only `origin/claude/g2keys-fix1-a1-5h3db6` (the source of this work) holds that file.
Known limits:
- I did NOT merge origin/main. It brings many commits without this part's Part-Token, so the pre-push token check would fail. The branch is on oracle/g2keys's tip (77790df) plus my commits. The cherry-pick applies cleanly there; collect will need to merge it with main.
- Stand-in database, not the real Supabase stack. The tables and migrations are real. pgTAP ran with plain psql, not `supabase test db`.
- Migration is a plain `alter table`, no backfill (existing rows get a generated id).
What is left or risky (from fix1, still true, files not in my list):
- `supabase/README.md` still says the vote key is (pitch, person) and needs a row for g2_05.
- For plg3s3: vote totals and reads that do not filter by `kind` (`private.plan_totals_payload` / `plan_vote_totals` per-pitch counts, `openVotes` and `myVotes` in votes/routes.ts) would count a re-pick row twice. Guest re-pick shares the one-vote-per-pitch rule, so a guest cannot re-pick a place they voted on; check that matches plan/02.
- g2_04 (`oracle/g2schema-mac`) was not on this base; if it touches the vote keys, re-check when it merges.
Blocked on (only if blocked): n/a

## Founder said
nothing
