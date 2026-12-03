Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added migration g2_05_vote_keys (id primary key on `votes` and `plan_slot_answers`; `votes` unique on (pitch, user, kind) plus a partial unique on (pitch, user) for pick/vote).
Both upserts in `votes/routes.ts` now name that partial index. New pgTAP file and API contract test file.
Files changed: supabase/migrations/20261206100000_g2_05_vote_keys.sql (new); supabase/tests/g2_vote_keys_test.sql (new); supabase/tests/g2_group_loop_test.sql (upsert predicate); apps/api/src/modules/votes/routes.ts; apps/api/test/contract/votes-keys.test.ts (new); .handover/g2keys-fix1.md
Wiring files touched: none beyond the migration above
Tests run and result:
- `pnpm db:start` (needed the network `supabase_network_tonightly` created by hand first, then OK), `pnpm db:reset`: pass, g2_05 applied.
- `pnpm exec supabase test db`: pass. "Files=24, Tests=2684 ... Result: PASS" (g2_vote_keys_test.sql ok, g2_group_loop_test.sql ok).
- `pnpm --filter @tonightly/api test:db`: FAILS on this base, not caused by my change: "Copying the managed schemas failed" (`schema "private" does not exist`). The pg_dump of auth/realtime/storage includes policy `plan_topic_members_listen` on realtime.messages (from g2_01) that calls `private.plan_topic_member`. I built the test database with `TEST_DB_FROM_TEMPLATE=1` after stopping the other supabase containers instead: "Built tonightly_api_test as a copy of postgres."
- API tests (`TEST_DATABASE_URL=...54422/tonightly_api_test TEST_DB_REUSE=1 vitest run`; the sandbox env var TEST_DATABASE_URL pointed elsewhere): "Test Files 1 failed | 29 passed (30); Tests 3 failed | 328 passed (331)". The 3 failures are all in test/contract/linkouts.test.ts (e.g. "expected 21 to be 25", link-out counts per IP/cookie); that file does not touch votes. I did not run it on the untouched base. votes-keys.test.ts: 4 of 4 pass.
- `pnpm --filter @tonightly/api run typecheck` and `run lint`: pass (no output errors).
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: could not run. There is no `origin/main` ref here, and with the base sha as filter turbo fails "Exec format error" spawning builds in this container. I built geo, huddle-engine and contracts with pnpm and ran the api lint/typecheck/test directly. The root `//` package was not linted.
Self-check against the brief:
- Both tables have primary key `id`: g2_vote_keys_test.sql `col_is_pk` x2, ok.
- Pick and repick both store; open vote and repick both stay: pgTAP (bob picks A, repicks A: 2 rows; after an open-vote upsert still 2 rows) and API test "re-pick vote beside...", ok.
- Second pick upserts, one row, new value: pgTAP (via changes to swipe), API test "second pick keeps one row", ok.
- Open vote on a picked place replaces the pick: pgTAP (one pick/vote row, now vote/pass; plain pick insert beside it refused 23505) and API test (simple pick, then updatePlan to open, castVote maybe: one `vote` row), ok.
- Second repick on the same pitch refused with 23505: pgTAP, ok.
- Guest keeps one vote per pitch: pgTAP (second vote and a repick both 23505), ok.
- Simple, open and non-loop routes work with the new key: votes-keys.test.ts plus the existing plan, lifecycle and guest tests (all passed).
Known limits:
- Migration is a plain `alter table`, no backfill (existing rows get a generated id). Nothing else added.
- The non-loop `castVote` upsert only touches pick/vote rows; a repick row is never changed by it (by design).
What is left or risky:
- g2_04 (`20261205150000_g2_04_review_fixes.sql`, branch `oracle/g2schema-mac`) was not on my base. I did not copy or merge it. My migration (20261206100000) sorts after it. If g2_04 touches the vote keys, check them when it merges.
- `supabase/README.md` still says the key is (pitch, person) and needs a row for g2_05 (not in my file list, because g2_04 edits that file).
- For G3 / plg3s3: vote reads and totals that do not filter by `kind` would count a repick row twice. Examples that do not filter: `private.plan_totals_payload` / `plan_vote_totals` (`count(distinct coalesce(user_id, guest_id))` for voters is safe, but per-pitch counts join `votes v` with no kind filter, g2_01 lines ~181-192), `openVotes` and `myVotes` in `votes/routes.ts`. Guest re-pick votes still share the one-per-pitch rule (`votes_pitch_guest_key` applies to every kind, as tested), so a guest cannot repick a place they already voted on; check that this is what plan/02 wants.
- I did not change any of these.
- Local setup notes: `scripts/db-start.sh` fails when the supabase network does not exist yet (create it by hand); `test-db.sh` fails on `private` as above.
Blocked on (only if blocked): n/a

## Founder said
nothing
