Status: finished
Model and effort I ran as: sonnet, medium
What I did: In the agent-booking re-open test I added `confirmed_by = 'venue'` and `confirmed_slot` (the booking's slot) to the booking insert. No assertion changed.
  I started Docker and the database-only stack, then built the test database from the template and ran the database tests against it.
Findings: major 1: fixed (the case "from booked with an agent booking: refuses and nothing changes" now passes).
Files changed: apps/api/test/contract/plans-cancel.test.ts (two lines), .handover/plg3r-fix1b.md
Wiring files touched: none
Tests run and result:
- `vitest run test/contract/plans-cancel.test.ts test/contract/plans.test.ts test/contract/plan-rules.test.ts test/contract/bookings-self.test.ts`: pass. `Test Files 4 passed (4)`, `Tests 75 passed (75)`
- `vitest run test/route-table.test.ts test/coverage.test.ts`: pass. `Test Files 2 passed (2)`, `Tests 11 passed (11)`
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. `Test Files 2 passed (2)`, `Tests 12 passed (12)`
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass
- `eslint apps/api/test/contract/plans-cancel.test.ts`: pass, no output
Self-check against the brief:
- Agent-booking case passes and still asserts re-open refuses with nothing changed: yes (inside the 75 passed).
- All four database test files pass, count lines pasted: yes.
- No file outside the list changed: yes. `git diff --stat origin/oracle/plg3r HEAD` shows only plans-cancel.test.ts and this hand-over. (The local `oracle/plg3r` branch in the container is behind the remote, so I compared against the remote one.)
- Hand-over says finished and is pushed: yes.
Known limits: Vitest's global setup rebuilds the database in plain mode, and that failed here. I built the database with `TEST_DB_FROM_TEMPLATE=1 bash apps/api/scripts/test-db.sh` and ran the tests with `TEST_DB_REUSE=1`. The session's own `TEST_DATABASE_URL` points at a wrong database (127.0.0.1:5432/transport_os_test), so every run sets it to `postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`. `scripts/db-start.sh` first stopped on a leftover network check; I created the network by hand with the same localhost bind, then it ran.
What is left or risky: nothing. The code needed no change.

## Founder said
nothing
