Status: finished
Model and effort I ran as: sonnet, medium
What I did: A moved plan now stores `settings.moved_at`, and `loadLoop` counts K1 from the later of created_at and moved_at, so a plan moved to tonight gets a future cutoff (major).
The booking keeps its offset inside the new window (minor 3), and a moved booking slot must be from 2 hours ago to 90 days ahead, with 400 and no change otherwise (minor 7).
Tests added for each; the first run of the major test failed before the stored value was read correctly, then passed.
Files changed: apps/api/src/modules/plans/move.ts, apps/api/src/modules/plans/loop.ts, apps/api/test/contract/plans-move.test.ts, .handover/plg3m1b-fix1.md
Wiring files touched: apps/api/src/modules/plans/loop.ts (K1 input only: a `movedAtOf` helper and `createdAt: max(created_at, moved_at)`; `sharedAt` unchanged)
Tests run and result:
- `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:54422/tonightly_api_test TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/plans-move.test.ts test/contract/plans.test.ts test/contract/plans-lifecycle.test.ts test/contract/plans-timers.test.ts test/contract/bookings-self.test.ts`: pass. "Test Files  5 passed (5)", "Tests  87 passed (87)".
- `pnpm --filter @tonightly/api lint`: pass.
- `pnpm --filter @tonightly/api typecheck`: pass.
Test database: local Postgres 16 on port 54422 with PostGIS from apt, pgvector 0.8.0 built from source, hand-written stand-ins for auth, realtime, storage and vault, and every migration applied. The set-up is outside the repo.
Self-check against the brief:
- Moved to tonight gets a future cutoff, pending `plan_deadline` and `plan_lock_confirm`: test "moved to tonight gets a future cutoff" (plan backdated 3 days, moved to start in 1 hour). Before the stored `moved_at` could be read, this test failed with the deadline at 12:00 (past).
- A later recalculation (a member answering) keeps the cutoff in the future: same test.
- A plan never moved gets the same cutoff: test "a plan never moved keeps its own cutoff" (no `moved_at`, deadline unchanged after an answer), plus the existing loop and timer tests, which pass.
- Table one hour after the start keeps that offset, in the text and the booking: test "table keeps its time inside the window".
- Offset that does not fit a shorter window gives a slot inside it (the window start): same test.
- Slot over 2 hours in the past or over 90 days ahead is refused with 400 and nothing changes, with no `venueSaid`, "yes" and "no": test "booking slot limits".
- Earlier tests, lint and typecheck pass: see above.
- Finding 1 (major): fixed. Minor 3: fixed. Minor 7: fixed.
Known limits:
- `timers.ts` `clockPlan` (used for K3, "suggestions close") still reads `created_at`. It was off limits, so K3 for a moved plan is still counted from the day it was made. Nothing is scheduled from K3 in this part.
- The new slot is the old offset from the old window's start (the agreed window's start, else the proposed one's). If there is no old window start, the offset is 0. A negative offset, or one that does not fit, gives the new window's start.
- The slot limits are checked on the first call too, so the organiser is not given text to send for a move that would be refused.
- `moved_at` is a JSON string of the database time in `settings`; it is not shown to users.
What is left or risky: Left on purpose as the brief says: minor 2 (`venueSaid` not tied to the text seen; needs a contract change), 4 (`timers.ts` K4 and K13 send once per plan), 5 (notification words), 6 and 8. A plan that is moved a second time resets K1 from that second move.
Blocked on (only if blocked): n/a

## Founder said
nothing
