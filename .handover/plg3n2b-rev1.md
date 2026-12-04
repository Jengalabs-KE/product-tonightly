# Hand-over: plg3n2b review round 1

Status: finished
Model and effort: opus, high
Branch: claude/plg3n2b-rev1-a1-gjnjcw (from oracle/plg3n2b at 981cd41)
Report: .review/plg3n2b-r1.md

## Result

Verdict: fix needed. 8 findings: 1 blocker, 4 majors, 3 minors. Tests: fail.

- Blocker: a real vote on a group-loop Plan never queues `plan.check_lock` (`castLoopVote` and the guest vote skip `queueLockCheck`). So the lock prompt, the first-reply notice and the new-places notice never run in real use. The two SC-1 tests the builder flipped from `it.fails` fail. The notices API tests pass only because they call the check by hand.
- Majors:
  - Round 1 was not fully earned: the database tests were not run, and that hid the blocker.
  - Simple mode with no head count set raises the prompt after the first friend's tap.
  - Up to three lock prompts per Plan eat the organiser's cap of 5.
  - Adding a place never triggers the new-places notice.

## Tests run

Local Postgres 16 on port 54422 (both `tonightly_api_test` and `tonightly_b24`), every migration applied, `TEST_DB_REUSE=1` / `NOTIFY_DB_REUSE=1`:

- API `plans-notices` + `sc-01` + `sc-05`: 40 passed, 2 failed (the SC-1 flips), 1 expected fail.
- API `plans`, `plans-lifecycle`, `plans-timers`: 50 passed.
- notify unit tests: 232 passed. notify `test/db/plan-checkin.test.ts`: 2 passed.
- contracts: 25 passed.
- Not run: lint and typecheck (the builder ran them), the rest of the database suites.

## Test database set-up (outside the repo, for the next round)

- Postgres 16 from `/usr/lib/postgresql/16/bin`, cluster in the session scratchpad, run as the `postgres` system user.
- PostGIS 3.4.2 from apt. pgvector 0.8.0 built from source (git clone of the v0.8.0 tag; the GitHub tarball was blocked by the proxy).
- Stand-in `auth`, `storage`, `realtime` and `vault` schemas and the Supabase roles. `postgres` is a superuser.
- `service_role` must have `bypassrls` (as on Supabase). Without it every sign-in fails on `auth_codes` row-level security.
- `tonightly_b24` was made from `tonightly_api_test` as a template.

## Founder said

(nothing)
