Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Listed `categorise.py` in `PYTHON_NETWORK_FILES` (just before `osm.py`) with a reason that matches the code.
Found the cause of test 9: the test, not the product code, was wrong (it used one transaction, so the old and new subcategory values tied on `fetched_at`). I dated the earlier load back in the test, as a real earlier run would be.
Files changed: services/agents/src/guardrails/cost-map.ts, supabase/tests/ps203_place_kinds_test.sql, .handover/ps203fx-build.md
Wiring files touched: none (the ps203 migration is unchanged)
Tests run and result:
- `heavy -- pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass. `Test Files 1 passed (1)`, `Tests 54 passed (54)`.
- `heavy -- node_modules/.bin/supabase test db supabase/tests/ps203_place_kinds_test.sql --remote=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_ps203fx`: before the fix `Failed test 9: "a place whose source category changed is sorted again"`, `Failed 1/45`. After the fix on a freshly built database: `ps203_place_kinds_test.sql .. ok`, `All tests successful.`, `Files=1, Tests=45`, `Result: PASS`.
- `heavy -- pnpm --filter @tonightly/agents typecheck`: pass (`tsc --noEmit`, no errors).
- `heavy -- pnpm --filter @tonightly/agents lint`: pass (`eslint .`, no output).

Cause of the test 9 failure (product code was right, the test was wrong):
- Once a place has our own `category` value (source `staff`, licence `ours`), another source's value exists, so `private.place_capture_fields` (migration `20261130101700_b08_18`) takes its "other sources" branch. It adds the new `subcategory` row as not current and calls `recompute_place_fields`.
- `recompute_place_fields` picks the winner by licence rank, then confidence, then `fetched_at desc`. The old `coworking_space` row and the new `event_venue` row had the same licence (`open`), both had no confidence, and the same `fetched_at`. `fetched_at` defaults to `now()`, which is fixed for a whole transaction, and the pgTAP file is one transaction. The old row stayed the winner, so `places.subcategory` went back to `coworking_space`, `seen_subcategory` matched it, and the place was not pending.
- Probe on the freshly built database: after the update, `subcategory = coworking_space`, `seen_subcategory = coworking_space`, pending 0, and both `subcategory` field-value rows had the identical `fetched_at` 04:56:17.573753+00. With the earlier rows dated one day back, the new value won (`event_venue`), the place was pending (1), and recording the new kind gave back `category = business`.
- A later reload is newer, but the recompute ranks confidence before `fetched_at`, so a reload at lower confidence can still lose to the older value (older than ps203fx, made common by it). The ps203 migration is unchanged here and the gap needs its own task.
- Fix: one line in the test, `update public.place_field_values set fetched_at = now() - interval '1 day' where place_id = pg_temp.k('1');`, placed before the `update ... set subcategory`, with a comment saying why. The assertion is unchanged.

Cost-map line (said plainly): "Asks the model host set in TILLY_MODEL_* (a free host or a small open model on our own server) about unclear place kinds; no host set, no call; answers cached; at most CATEGORISE_DAILY_CALLS (default 500) calls per answer-cache file. The code does not check that the host is free: a paid host would need its own line here." This is true to the code: `model_from_env` takes any OpenAI-compatible host with an optional key, and the code cannot tell a free host from a paid one. The test checks only that the file is listed. If Nilay points `TILLY_MODEL_*` at a paid host, the map's rules want a paid entry too (breaker and price per unit). I did not add one, because no paid host is configured and `cost-map.ts` has no line shape for a Python job's model calls other than the discovery readers. The daily cap (500 calls of up to 20 places each) can also be raised through `CATEGORISE_DAILY_CALLS`; the code has no upper limit on it.

Self-check against the brief:
- `categorise.py` is listed in `PYTHON_NETWORK_FILES` with a true reason: yes. `cost-map.test.ts` passes, 54 of 54.
- Test 9 and every other test in the file pass on a clean database: yes. 45 of 45, on a database built from zero from all 70 migrations on this branch. It was built by `apps/api/scripts/test-db.sh` and not by `pnpm db:reset`; see Known limits.
- The hand-over states the cause and whether product code or test was wrong: yes, above. The test was wrong.
- Neither of main's two migrations is committed: true. `git diff --stat ed80b95e..HEAD` lists only `cost-map.ts`, `ps203_place_kinds_test.sql` and this hand-over. I never added main's migrations, because test 9 did not pass on this branch alone, so that step did not apply.
- The hand-over says `Status: finished` and is committed: yes.

Known limits:
- I did not use `pnpm db:start` and `pnpm db:reset`. `docker ps` showed a Supabase stack (`supabase_db_tonightly`, up 9 days, ports 54421-54424) that I did not start. I did not stop or reset it. Waiting would not have freed it: it is the shared stack all worktrees use. Instead I built my own database `tonightly_ps203fx` on that server with `apps/api/scripts/test-db.sh`, ran the test file there with `supabase test db --remote=...`, and dropped the database afterwards. The `postgres` database was not touched. A fresh `supabase db reset` should behave the same, because this database is built from the same migrations, but I did not run that exact route.
- The fix was not run with main's two newer migrations (`20261208171000_ps14_collections.sql`, `20261209112100_pdwkd_wikidata_source.sql`). The cause is the `fetched_at` tie, which they do not change as far as I read, and the brief only asks for that run if test 9 passes on the branch alone. If test 9 still fails after landing on main, the orchestrator should re-run it with them.
- I ran only the four commands in the brief, not the full suites.

What is left or risky: nothing blocking. Optional follow-up for Nilay: if a paid model host is ever set for `categorise.py`, add a paid cost-map line before turning it on.

## Founder said
nothing
