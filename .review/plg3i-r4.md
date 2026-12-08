# Review plg3i, round 4

Reviewer: fresh session, opus, effort high. Not the builder.
Head reviewed: 26675cb8 (`origin/oracle/plg3i`). Round 3 head: 25c8020b. Merge base with main: 69504b0e.

Round: 4
Findings: 0
Blockers: 0
Majors: 0
Tests: (running)
Verdict: (pending tests)

## Scope

`git diff 25c8020b origin/oracle/plg3i -- . ':!.handover' ':!.review'` shows one file:
`packages/contracts/test/guests.test.ts`, 3 lines in and 2 out. Nothing else changed, so nothing else is reviewed.

## What I checked

1. **The test says eight and names `hereGuestPlan`; nothing was loosened.** The title and count moved from seven to
   eight, and a new `toContain("hereGuestPlan")` line was added. The loop that checks every name for the
   `/guest/plans/:linkCode` prefix and `access: "public"` is unchanged and still runs over all eight. No assertion was
   removed or weakened.
2. **The eight routes are the intended ones.** `packages/contracts/src/guests.ts:149-166` lists `getGuestPlan`,
   `joinGuestPlan`, `voteGuestPlan`, `answerGuestPlan`, `answerGuestSlots`, `renameGuest`, `claimGuestName` and
   `hereGuestPlan`. The first seven were there at the merge base; the task added only `hereGuestPlan`
   (`POST /guest/plans/:linkCode/here`, public, limit `write`), matching plan/12 T11 and the doc comment at
   `guests.ts:47-50`. `hereGuestPlan` is defined once in the contracts and has one handler
   (`apps/api/src/modules/guests/routes.ts:376`), so the spread into `routes` (`routes.ts:309`) is not shadowed.
3. **`guestAdminRoutes` stays at 7 on purpose.** The task added no organiser guest route; the seven at
   `guests.ts:170-185` are all `access: "user"`. Test result below.
4. **Rules.** The fixm commit touches only the test and its hand-over. No secrets, no personal data (the test uses
   made-up first names already present), no `main` changes, no workflow changes, no vendor name in the diff.

## Tests

(running; results follow)

## Open items (carried, not counted)

- Round 3 low: no committed test for slot answers on a happened plan.
