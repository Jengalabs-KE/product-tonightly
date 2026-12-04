Status: finished
Model and effort I ran as: sonnet, medium
What I did: M2: guests now count in `overridden` on Keep (decide.ts), so the "kept this place although N" line shows. M1: new helper `cantRemovedIds` (loop.ts) gives places a Can't or the organiser's Remove took off an open plan; listPitches, planTotals and the guest card drop them, and member votes/picks (404) and guest votes (400) on them are refused.
Files changed: packages/huddle-engine/src/v2/decide.ts, packages/huddle-engine/test/v2/open.test.ts, apps/api/src/modules/plans/loop.ts, apps/api/src/modules/pitches/routes.ts, apps/api/src/modules/votes/routes.ts, apps/api/src/modules/guests/routes.ts, apps/api/test/contract/plans-cant.test.ts, .handover/plg3k-fix1.md
Wiring files touched: apps/api/src/modules/pitches/routes.ts, apps/api/src/modules/votes/routes.ts, apps/api/src/modules/guests/routes.ts, packages/huddle-engine/src/v2/decide.ts
Tests run and result:
- `pnpm --filter @tonightly/huddle-engine exec vitest run test/v2`: pass, "Test Files 6 passed (6) / Tests 77 passed (77)"
- `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts` (apps/api): pass, "Tests 10 passed (10)"
- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: pass, "Test Files 2 passed (2) / Tests 16 passed (16)"
- typecheck and lint of huddle-engine and api: pass (no output errors)
Database tests:
- apps/api/test/contract/plans-cant.test.ts: not run, needs the database. Command: `TEST_DB_REUSE=1 npx vitest run test/contract/plans-cant.test.ts` in apps/api. New cases: guest-only Keep line (M2), "a removed place is gone for everyone else" (3 cases, M1).
Self-check against the brief:
- Another member's listPitches, planTotals and the guest card drop a Can't-removed place: helper + wiring in code, test written (not run). loopView itself lists no places; its `yourSay` count still counts own votes on removed places (see risky).
- Member and guest votes refused, nothing written: castLoopVote calls refuseRemovedPlace (404); voteGuestPlan refuses with 400 (same code the route uses for an unknown option); test written.
- Kept place, guest-only flag, floor of 2 stay listed and votable: helper uses engine `removed` with reason "cant" only; test written.
- Organiser's Remove hides it; getCants still lists it: same helper (engine returns reason "cant" for remove); test written. getCants unchanged.
- Guest-only Keep: `cantsOverridden: 1` and the line: engine test run here and passing; API test written (asserts the line; the contract `why` type has no cantsOverridden field, so only the line is checked there). No Keep, no line, removals unchanged: engine test covers all three.
Known limits:
- The helper returns an empty set once the plan is decided, so a winner never disappears, but a removed place also reappears in lists after the lock.
- The helper loads the whole loop (scoring) per call, only when the plan is an open loop plan with at least one Can't.
- Guest vote refusal is 400 ("not on this plan"), matching that route's unknown-option answer.
What is left or risky:
- Realtime broadcast: `private.plan_totals_payload` (SQL, migration, off limits) still counts removed places, so the `totals` realtime event still carries them; only the planTotals API response is filtered. Fix would be a migration that excludes places with a Can't removal, or the client ignoring them.
- `planCard.yourSay` (plans/card.ts, not in my list) counts own votes on removed places; change: join out removed ids there.
- Votes already cast on a place before it was removed stay stored; the engine ignores them.
- Review findings 3 to 8 not touched.

## Founder said
nothing
