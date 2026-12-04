Status: finished
Model and effort I ran as: sonnet, medium
What I did: Events tonight (API): confirmed the 04:00-05:00 Nairobi cause and moved the test event to "live now" (started 10 min ago, ends in 4 h).
Mobile "starts a plan with the crew": it was NOT a clock failure. The fake Plan API sent a crew without `usualDay`, which the crew contract now requires, so the crew never loaded. Added `usualDay: null` to the fake.
No product code changed; no assertion changed.

Files changed:
- apps/api/test/contract/wiring.test.ts (one start time and a comment)
- apps/mobile/src/features/plan/__tests__/fakePlanApi.ts (`usualDay: null` in the fake getCrew answer)
- .handover/pltod-fix1.md

Wiring files touched: none

Tests run and result:
How the clock was set: container clock happened to read 01:40-01:46 UTC (04:40-04:46 Nairobi) during the first runs, so the "before" runs are at the real clock. For other hours I used libfaketime (`LD_PRELOAD=libfaketimeMT.so.1 FAKETIME='@2026-12-04 HH:MM:SS'`) on Node and on a Postgres 16 server started by hand, so `now()` moved too. Node printed 2026-12-04T01:30:00Z / T09:00:00Z.
Database: local Postgres 16 with PostGIS 3.4 and pgvector 0.8.7 (Ubuntu's 0.6.0 has no `sparsevec`; took 0.8.7 from the PGDG apt repo), stand-in auth/realtime/storage/vault schemas, all migrations applied. Run with `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/tonightly_api_test TEST_DB_REUSE=1`.
- BEFORE fix, API wiring.test.ts, real clock 04:45 EAT: FAIL. `AssertionError: expected [] to include '<eventId>'` at wiring.test.ts:93. Tests 1 failed | 15 passed (16).
- BEFORE fix, mobile screens.test.tsx -t "starts a plan with the crew", real clock 04:40 EAT: FAIL. `expected 'Just you for now...' to contain 'Friday crew'`. Same failure with `Date` pinned to 12:00 Nairobi, so it is not the clock. Cause shown by calling getCrew in the harness: zod issue `crew.usualDay: expected number, received undefined`.
- AFTER, API wiring.test.ts whole file, real clock 04:45 EAT: pass, Tests 16 passed (16).
- AFTER, API whole file, faketime 04:30 EAT (both Node and Postgres): pass, Tests 16 passed (16).
- AFTER, API whole file, faketime 12:00 EAT (both): pass, Tests 16 passed (16).
- AFTER, mobile screens.test.tsx whole file, real clock 04:42 EAT: pass, Tests 15 passed (15).
- AFTER, mobile whole file, faketime 04:30 EAT: pass, Tests 15 passed (15).
- AFTER, mobile whole file, faketime 12:00 EAT: pass, Tests 15 passed (15).
- `pnpm --filter @tonightly/mobile typecheck` and `lint`: clean. `pnpm --filter @tonightly/api typecheck` and `lint`: clean.

Self-check against the brief:
- "Events tonight" passes at 04:30 and 12:00 Nairobi: yes, runs above (Node and database clock both moved).
- "starts a plan with the crew" passes at 04:30 and 12:00: yes, whole file at both hours.
- Each cause stated with product verdict: yes, below, with the failing runs pasted.
- No product code changed, no assertion weakened: `git diff --stat` lists only wiring.test.ts and fakePlanApi.ts (plus this file).
- Other tests in both files pass: whole-file runs above.
- Hand-over finished and pushed: this file.

Causes:
1. API test: the feed asks "what is on tonight" using the Node clock (`at` = `new Date()` in packages/ranking/src/client.ts, passed into the SQL feed). Tonight ends at the next 05:00 Nairobi (`tonightEnd`, and `ranking.tonight_end` in SQL). The test put the event at database `now() + 1 hour`, which is after 05:00 from 04:00 to 05:00. The feed is right to leave it out. Product code is correct at those hours.
2. Mobile test: stale test double, nothing to do with the hour. Commit e2b56e5 (plg3m3) added `usualDay` to the crew contract; `fakePlanApi.ts` was not updated, so response validation in the harness rejected the crew and the screen showed "Just you for now". The report of "4 of 4 around 04:30" matches the time of those runs, not a clock dependency. Product code is correct. (It fails at every hour on current main, so it was probably also red outside the window.)

Known limits:
- The faketime Postgres was a hand-started server (stopped after the runs); a different hour needs the same recipe.
- A plain `Date` pin cannot replace faketime for the whole mobile file: one test (a runner-up booked after the decision) needs two bookings with different timestamps, and a frozen `Date` makes them equal. I did not pin the clock in the committed tests.
- The API event now starts 10 minutes in the past instead of in an hour, so it checks "a live event tonight". It no longer covers "an event starting later tonight". At 23:50-23:59 or other edge times, a start 10 minutes ago is still in the same night, so no edge breaks it.

What is left or risky: other tests that use database `now() + interval` for "tonight" would fail in the same 04:00-05:00 window; I did not search for them. The mobile test itself still uses the real clock in `seedPlan` (a week ahead), which is safe at any hour.

## Founder said
nothing
