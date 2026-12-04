Round: 2
Findings: 4
Blockers: 0
Majors: 3
1. [major] apps/api/src/modules/pitches/routes.ts:146 Draft, test pending. `createPitch` now queues the check at once. In real use the worker runs that job between the organiser's taps, so the first new place gets its own notice right away and the next two wait 30 minutes for a second notice: two notices for three places. The test passes only because it adds all three places before it runs the worker once. Fix: hold the first new-places notice for a short gathering window (queue the check under the new-places key with a delay), and test with `env.worker.tick()` after each `createPitch`.
2. [major] apps/api/src/modules/plans/routes.ts:198 Draft, test pending. The fix makes Simple mode with no head count wait while a friend is still invited. The organiser setting the head count (the release T3 names: "the head count the organiser set") goes through `updatePlan`, which queues no `plan.check_lock`. If everyone who is in has already voted, no vote follows and the prompt never shows before the cutoff. The new test sets the head count in SQL and queues the check by hand (`recheck`), so it misses this. Fix: queue the check in `updatePlan` when `headCount` changes on a loop Plan; test through the route.
3. [major] apps/api/src/modules/plans/notices.ts:238 Draft, test pending. The Simple-mode wait also blocks K5's two-hour clause. That clause does not depend on the head count: 2 In on the leader, nobody passed, 2 hours since sharing. In the default mode (Simple, no head count) one friend who never answers stops the K5 prompt until the cutoff. Fix: keep the wait for `everyone_voted` and for K5's "more than half" (Nilay's call), but still prompt when K5 is met by the two-hour clause; add a test.
4. [minor] apps/api/src/modules/guests/routes.ts:283 A guest's "I'm in" or "out" (`answerGuestPlan`) queues no check, although an out guest's pick is cleared and that can complete "everyone voted". Member answers do queue one (`plans/routes.ts:407`). Fix: queue `queueLockCheck` there too.
Tests: fail
Verdict: fix needed

## Round 1 findings: fixed or not

(in progress)
