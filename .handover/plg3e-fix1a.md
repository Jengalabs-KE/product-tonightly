Status: finished
Model and effort I ran as: sonnet, medium
What I did: Shape B walks for rows 1 and 6 no longer cast a place vote (slot answers only via `works()`); row 6 on B is still walked to booked. Row 1 on B is now an `it.fails`; row 1 on C is its own plain test (3 of 5 on one place and a slot).
Then I built a stand-in Postgres 16 and ran the scenario tests for real (output below).
Files changed: apps/api/test/scenarios/shapes-bc.test.ts, .handover/plg3e-fix1a.md
Wiring files touched: none

Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/huddle-engine build`: pass (contracts build not needed).
- `TEST_DB_REUSE=1 TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5481/tonightly_api_test pnpm --filter @tonightly/api exec vitest run test/scenarios`: pass. Run twice, same result:
  ```
   Test Files  7 passed (7)
        Tests  26 passed | 16 expected fail (42)
  ```
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/api exec eslint test/scenarios`: pass (no output).
- Stand-in database: Postgres 16 (Ubuntu packages) in its own cluster at /var/lib/pgstandin, port 5481, outside the repo. PostGIS from apt; pgvector 0.8.0 built from source (the apt one is 0.6, with no `sparsevec`, which migration b25 needs). Stub `auth` (users, uid, role, jwt), `storage`, `realtime` (messages, topic, send), `vault` (secrets, decrypted_secrets, create_secret) schemas, roles `anon`, `authenticated`, `service_role`, `supabase_admin`, and the default grants from `test-db.sh`. All 48 files in `supabase/migrations` applied in order with no error. Nothing of this is committed; `test-db.sh` is unchanged.

Finding (row 1, shape B): everyone in answering the slots never gives `early_agree`. The API refuses place votes on B (409), a slot answer does not count in `everyoneVoted` (`packages/huddle-engine/src/v2/plan.ts:326-338`), and K5 has no ranking on B. Why the `it.fails` fails: I ran it as a plain test once. After all five answered slots, the organiser's `lockPlan` returned `lockReason: "organiser_pick"`, where the test expects `early_agree`. (The winning place was right.) Product gap, recorded, not fixed.

Self-check against the brief:
- Rows 1 and 6 on B make no place vote: row 1 on B uses `works()` only; row 6 uses `say()` only when the shape is `pick_both`. The shape B cases pass in the run above.
- Row 6 on B still walked to booked: both row 6 cases still end in `w.bookAndGo()` and pass on B and C.
- Row 1 on B is an `it.fails` that fails for the stated reason: shown above (`organiser_pick` not `early_agree`).
- `vitest run test/scenarios` passes with the count lines pasted: yes.
- No `it.fails` that passes is left: vitest reports an `it.fails` that passes as a failure, and the run is green (16 expected fail are the recorded gaps).
- Typecheck and eslint pass: yes.

Known limits: the database is a stand-in with stubbed Supabase schemas (`realtime.send` does nothing, `vault` has no encryption). Nothing in the scenario run depended on those. The earlier fix1 hand-over's expected count was wrong; this is the real count (26 pass, 16 expected fail, 42 total).
What is left or risky: the suite still needs one run on the real stack (Docker Supabase). I did not touch the two other recorded gaps (winning slot never applied; shape B locks without a limit check).

## Founder said
nothing
