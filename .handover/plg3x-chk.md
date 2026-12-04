# Hand-over: plg3x chk (targeted check 1)

Status: finished
Model: opus, effort: high

What I did: a targeted check of fix1b against the two majors from round 1 (`.review/plg3x-r1.md`, commit 7bfec43; still the newest review). I read `git diff 539c131a 778f6994`, built a stand-in database, ran the targeted tests and the typecheck, and wrote `.review/plg3x-c1.md`. I fixed nothing.

Result: Fixed 2, Still open 1, Tests: fail.
- Major 1 (K8 in the lock decision): fixed in code. I checked it with a throwaway debug test (not committed). With the places in the plan's city, the capped K2 job locks the plan; with the fix switched off, the plan stays `voting`.
- Major 2 (walk-in places on the plan view): fixed. All 4 walk-in tests ran and pass.
- New, still open: 2 of the 4 new K8 tests fail. `movedPlan` in `apps/api/test/contract/plans-booking-side.test.ts` moves the plan to a new city but not its places, so every place breaks a limit and the engine returns `nothing_passes`, which never locks. The fix is one line in the test: move the 3 seeded places into the new city, as `bookedPlan` does.

## Tests run

All runs were in `apps/api`, against a stand-in database at `postgresql://postgres:postgres@127.0.0.1:54432/tonightly_api_test`, with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL` set on the command line.
- `timeout 900 npx vitest run test/contract/plans-booking-side.test.ts test/contract/plans-lifecycle.test.ts test/contract/bookings-self.test.ts test/contract/plans.test.ts`: fail. `Test Files  1 failed | 3 passed (4)`, `Tests  2 failed | 76 passed (78)`. `plans-booking-side.test.ts` is 29 tests with 2 failed (lines 327 and 346, both `expected 'voting' to be 'locked'`). The run gave the same result twice.
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass.
- Setup: `pnpm install --frozen-lockfile --ignore-scripts`, then built `@tonightly/huddle-engine` and `@tonightly/geo`. `@tonightly/contracts` has no build step; it exports its source.

## How the stand-in database was built

All of it is outside the repo; nothing was committed.
- Postgres 16 from Ubuntu, plus `postgresql-16-postgis-3` from apt.
- pgvector 0.8.0 built from the PGXN source zip. Ubuntu's 0.6 lacks `halfvec`, which the b25 search migrations need, and GitHub is outside this session's scope.
- Cluster in `/var/lib/postgresql/plg3x-chk`, on port 54432, postmaster PID 1825. I left it running.
- Roles: `supabase_admin` (superuser), `anon`, `authenticated`, `service_role` (bypassrls) and `authenticator`.
- Stub schemas `auth`, `storage`, `realtime` and `vault`, with the extension and default-privilege grants from `apps/api/scripts/test-db.sh`.
- Then all 48 migrations in order, one connection each.
- This is a hand-made stand-in, not the real Supabase stack. The tables and migrations are the real ones.

## Left to do

- Fix the two failing K8 tests (move the places in `movedPlan`), then re-run `plans-booking-side.test.ts`.
- Optional: make the d = 5 "deadline job" test check `prompt: "cutoff"`. As written, it also passes on the old code.
- Before acceptance, run the four files once on jenga-cloud against the real Supabase stack.

## Founder said

nothing
