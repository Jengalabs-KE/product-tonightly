Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/features/me/__tests__/b17Fake.ts:163 The same stale test double fix1 fixed in the Plan fake is still here: the fake `GET /crews/:id` answers a crew with no `usualDay`, which `Crew` in packages/contracts/src/crews.ts:19 has required since e2b56e5. fix1 did not search the other fakes for the same cause. Suggested fix: add `usualDay: null` (or a day) to this fake too, and grep every fake that answers a crew.
2. [low] apps/api/test/contract/wiring.test.ts:91 The API wiring test no longer checks "an event that starts later tonight" (fix1 states this). It is still covered one layer down: packages/ranking/test/db/feeds.test.ts:132 runs Events tonight at a fixed 19:00 Nairobi against fixture events that start 20:00 to 22:00, and packages/ranking/test/client.test.ts:5 checks `tonightEnd`. Suggested fix (optional): if the API layer should keep that case, seed a second event at `tonight_end(now()) - 30 minutes` so it is inside tonight at every hour.

DRAFT: static review done; the test runs at 04:30 and 12:00 Nairobi are next. Tests and verdict follow.

Tests: not yet run
Verdict: in progress
