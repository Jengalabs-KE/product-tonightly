# pfgapm: check of the vote-rule gaps (round 1)

Checked by a reader who did not write it: the piece's branch (`pfgapm`) at 4e0aa4c4f against `main` at f2e09489a. The branch sits on top of `main`, so the merged tree is the branch itself.

Blockers: 0. Majors: 0. Minors: 5 (2 new or left by this branch, 3 there before it).

Verdict: clean. It can land. The new migration must be applied where the app runs.

## What was asked

| Claim | Holds? | How it was checked |
| --- | --- | --- |
| Phone totals show as loading until they arrive | Yes. See minor 2 for a failed read | New test read and run; own probe |
| Old vote-rule words are gone | Yes, in apps, packages, brand and marketing | Own search; the two redrawn pictures looked at. The privacy notice draft still has them (known, legal text) |
| Ended with no decision: no counts for someone who did not vote | Yes | Own probe, below |

## Who gets what on a plan that ended with no decision

Run on a local database, with a real cancel and with the status set to cancelled and to expired.

| Person | Totals from the API | Totals view | Decision | Plan answer |
| --- | --- | --- | --- | --- |
| Member who did not vote | none | none | none | no counts |
| Organiser who did not vote | none | none | none | no counts |
| Member who voted | counts | counts | none | not looked at |
| Someone not in the plan | not found | none | not found | not asked |

- The live message carried only the plan's id after a real cancel.
- No voter names came back to anyone, except where open voting is on. That is the known question for Nilay (pfgaps minor 2). It is the same on ended plans.
- Guests with the link: read in the code only. A called-off vote plan gives them no counts and no names.

## Minors

1. **New with this branch.** `apps/mobile/src/features/plan/screens/Vote.tsx:56` (`countsKnown`). On a cancelled or expired plan the phone tells someone who did not vote "0 of 3 voted", though people did vote. The API now sends that person no counts, and the screen reads this as nobody voted. Fix: treat the count as known only when the plan is decided or `voters` is above 0.
2. **Left by this branch.** `Vote.tsx:57-60` and `data/usePlan.ts` (`askTotals`). If the totals cannot be read just after your vote, the screen keeps saying "Loading the totals…" until a later read works (it tries again every 15 to 60 seconds). The code comment and the hand-over say no count line shows then. A failed read keeps the old totals, so the screen cannot tell the two apart. Fix: record the failed read, or correct the comment.
3. **There before.** `apps/api/src/modules/plans/loop.ts:397` (`resultOf`). After the voting time ends and before the plan is locked, the plan answer gives the leading place with its counts to members who did not vote, while `planTotals` gives them none. No names. Showing the result once time is up looks intended (`PlanLoopResult` in the contracts), so the two rules need one answer. Votes the organiser hid stay hidden from members here, but an organiser who did not vote gets them.
4. **There before.** `apps/api/src/modules/votes/routes.ts` (`readResult`) and the read rule on `plan_results`. A decision that was later undone by opening the vote again stays readable, with its counts, to members who have not voted, including people who joined afterwards. No names. Fix: give no result unless the plan is decided now, in the API and in the read rule.
5. **There before.** Hidden votes on a called-off plan: guests get no counts ("Calling the plan off does not open them", `guests/routes.ts:290`), but a member who voted does. Pick one rule.

## Notes, not faults

- "Expired" is also the end of plans that were decided but where nobody checked in. Someone who did not vote loses the totals on those too. The hand-over says this for cancelled plans only. The screens already hid them.
- The new migration sorts last on `main`. It replaces one view and one function, with the same columns, and changes no data.

## Tests

```
api        vote-totals-own-vote, plans-seats-hidden-votes, plan-rules   Test Files 3 passed (3)    Tests 43 passed (43)
api        plans-lifecycle, integration/plan-flow                       Test Files 2 passed (2)    Tests 29 passed (29)
database   001, 003, 015, g2, pt36_pt39                                 Files=5, Tests=2225, Result: PASS
mobile     src/features/plan                                            Test Files 16 passed (16)  Tests 236 passed | 2 skipped (238)
web        src/consumer/plan, first run                                 Test Files 1 failed | 32 passed (33)  Tests 1 failed | 695 passed (696)
web        src/consumer/plan, run again alone                           Test Files 33 passed (33)  Tests 696 passed (696)
brand      python3 brand/social/check.py                                All checks passed.
typecheck  api, contracts, mobile, web                                  no errors
eslint     changed code                                                 no errors
```

The one web failure was `lastAnswer.test.tsx` ("are kept while signed in and gone at a sign-out"). This branch does not touch it. It failed while the phone tests ran at the same time, then passed 3 times out of 3 by itself and in the full rerun. It waits a fixed number of ticks, so it is probably a timing slip; the cause was not proved.

Not run: the rest of the suites, the browser walks, a real phone, a live site. The probes were temporary and are not committed.
