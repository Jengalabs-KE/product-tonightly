Status: finished
Model and effort I ran as: sonnet, medium
What I did: K22 (`expirePlan`) now also expires self-route bookings waiting for the OK (`draft` or `counter_offered` with `awaiting_approval` set), through the same `changeBooking` call that clears both columns. Added tests a, b, c to `plans-timers.test.ts`. Doc comments on K4 and K13 now name once per plan for each organiser (plan-wide is a founder choice).
Files changed: apps/api/src/modules/plans/timers.ts, apps/api/test/contract/plans-timers.test.ts, .handover/plmn04-fix2.md
Wiring files touched: none
Tests run and result:
- `npx tsc --noEmit -p apps/api/tsconfig.json` (after install and building geo, huddle-engine, contracts): pass, exit=0, no errors.
- `npx eslint` on timers.ts and plans-timers.test.ts: pass, exit=0, no output.
- `pnpm exec vitest run test/contract/plans-timers.test.ts`: NOT RUN. No Docker daemon here (`/var/run/docker.sock` missing). The new tests (K22 draft, K22 counter_offered, K4 and K13 dedupe key) were written but never run; they go to the batched server database gate.
Self-check against the brief:
- draft awaiting the OK becomes `expired`, both columns null: query change in timers.ts plus test a (not run).
- counter_offered the same: test b (not run). It builds the booking with a standing approval (2 people), a `message` booking for 2, then "another time" outside the window.
- handed_off still expires: unchanged existing K22 assertions, same query branch.
- draft not awaiting approval is left alone: test a inserts a plain draft row and asserts it stays `draft` (not run).
- K4 and K13 dedupe key and no second send: test c, added to the existing "once" tests; checks `dedupe_key` and `already_sent` (not run).
- typecheck passes: pasted above.
Known limits: the tests were not run against a database, so test details (for example the exact answer body or approval window) may need a fix at the server gate. Left, because they need `bookings/self/routes.ts` (off limits): the booking log says cause `'user'` for the K22 expiry (`changeBooking` hard-codes it; the database allows `'timer'`); and no walk-in offer is made when `booked` falls back to `locked` after the K13 time. Finding 4: rows sent before the dedupe key existed have no key, so one extra K4 or K13 notification can go out; no migration (founder's call).
What is left or risky: run `plans-timers.test.ts` on the server database gate; then the fresh reviewer.

## Founder said
nothing
