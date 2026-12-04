# plg3r rev2 hand-over

Status: finished
Part: plg3r rev2 (review round 1), attempt 1
Model: opus, effort: high
Branch: claude/plg3r-rev2-a1-s8el51, from origin/oracle/plg3r 7f2d264

## What I did

- Read the old report (`git log -p -- .review/plg3r-r1.md`) first, then wrote `.review/plg3r-r1.md` anew with
  `Round: 1`.
- Old major (re-open refused from `booked`): fixed in code. `reopenLoop` ends a self table and returns its text in the
  same transaction, refuses `booking`, an agent booking and shape D before anything changes, and older plans are
  unchanged.
- Result: 13 findings, 0 blockers, 1 major, 9 minors, 3 lows. Tests: fail. Verdict: fix needed.
- The major: fix1's test "re-open from booked with an agent booking refuses" fails in its own setup. The fixture
  inserts a `confirmed` booking with no `confirmed_by`, and the table check refuses it. fix1 never ran its database
  tests. With the fixture corrected locally the test passes, so the code is right. That local edit was reverted, not
  committed.
- Main moved to 5f50a40. It merges with no conflict. A trial merge (aborted) typechecks and gives the same single test
  failure.

## What ran

- Typecheck of contracts and api: pass.
- route-table and coverage: 11 passed. Contracts: 12 passed.
- `plans-cancel.test.ts`: 1 failed, 19 passed (finding 1).
- `plans.test.ts`, `plan-rules.test.ts`, `bookings-self.test.ts`: 55 passed.
- Database: Docker started in this container, database-only stack, test database copied from the migrated one.
  rev1's `signIn` stop came from this container's own `TEST_DATABASE_URL`, which points at a server that is not
  running. Passing the repo's default URL fixes it.
- GitHub Actions: none run, none changed. Nothing deployed or sent.
- The Docker daemon started for the tests was stopped at its time limit after every run above had finished. A fix
  session must start Docker and the database again.

## For the fix part

- Finding 1: add `confirmed_by` and `confirmed_slot` to the agent-booking insert at
  `apps/api/test/contract/plans-cancel.test.ts:390`. Run the four database files and paste the count lines.
- Run the database tests with `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`
  if the session sets another one.

## Founder said

Nothing.
