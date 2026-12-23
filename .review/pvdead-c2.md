# Review pvdead, round 2: check of the first fix

Round: 2
Blockers: 0
Majors: 0
Minors: 4
Tests: pass

No test fails because of this fix. A few tests fail with it and without it; they are listed under "Tests".

**The counts are for the patch, not for the branch. `claude/pvdead-fix1-nqctcr` holds no code.** It is main (`ce05c6e8`) plus three documents, and it is not built on pf20. On that branch as it stands, the major is not fixed. The fix is in the file `.handover/pvdead-fix1.patch`. Merging the branch would land nothing.

Reviewed: that patch, applied with `git am` on `claude/pvdead-etgzol` (`c329ada7`), as its hand-over says. It applies cleanly. Main was not merged.
Reviewer: a session that did not write this code. Model opus, effort high. Report only, nothing fixed. Made-up data only.

## The three questions

**1. Is the major closed? Yes, in the patch.** I ran the same late tries on a real database, before and after the patch, in the older flow and the group loop.

| Plan started | Lock time was | Before the patch | With the patch |
| --- | --- | --- | --- |
| 2 days ago | 3 hours before the start | locked, 2 people told "It's on" | stays open, nobody told |
| 1 hour ago | 3 hours (older flow), 2 h 45 min (group loop) before the start | locked, 2 told | stays open, nobody told |
| 1 minute ago | about 3 hours ago | locked, 2 told | stays open, nobody told |
| in 5 minutes | about 3 hours ago | locks | locks, as it should |

**2. Can a late try still lock or announce a plan whose time has started? Only for a plan whose lock time falls at or after its start.**
- That is a plan made at short notice, or one whose 30-minute extension runs past its start. Such a plan locks when its time comes, and for 5 minutes after. This is by design, and round 1 did not ask to stop it.
- In that case the group loop can also ask the organiser "Lock on X?" after the start, while the lock time is still ahead. Only the organiser gets it.
- A vote does not lock a late plan either. The organiser's own tap still does, in both flows. I also tried calling the plan off (both flows) and moving it to another day (group loop): both work, and the move sets new timers.

**3. Did the fix break anything? Nothing major.** Findings 1 and 2 are the two side effects.

Round 1's finding 2 is closed as well: when a try has failed and the plan has changed, the next try decides it.

## Findings

1. [minor] `apps/api/src/modules/plans/timers.ts:51`. **The 5-minute grace is shorter than the gap between tries.** After five failed tries, the sixth comes 7 and a half minutes after the first (measured waits: 10, 20, 40, 80 and 300 seconds). So for a plan made at short notice, a fault longer than two and a half minutes means it never decides itself.
   - Proved: a plan that had started, with a fault through five tries. Before the patch the sixth try locked it. Now it ends as `too_late`.
   - Why minor: it needs a fault and a short-notice plan together, and the organiser can still lock it.
   - Smallest fix: make the grace 10 minutes. Tried: the sixth try locks the plan, and all 28 worker tests pass. A job whose worker died waits 10 minutes, so it would need a little more than that.

2. [minor] `apps/api/src/modules/plans/lock.ts:171`. **The last vote no longer locks an older-flow plan after its start, even with no fault.** If the lock time was before the start and the plan is still open, everyone voting used to lock it at once. Now it stays open and nobody is told.
   - Proved before and after the patch. The hand-over lists it as a known limit.
   - Why minor: a plan is rarely still open then. The main case is one that waited for a place, and its message already says "Add one, then lock it."
   - Smallest fix: none needed if this is the wanted rule. Write it in `DECISIONS.md`.

3. [minor] `apps/api/src/worker/handlers.ts:51`. **Nobody can see that a plan ended too late.** The organiser gets no message, the alert says RECOVERED, and the runbook gives no way to find these plans. Nothing closes the plan later (by reading: `expirePlan` skips open plans).
   - Why minor: silence is what round 1 asked for, and the runbook does say it can happen.
   - Smallest fix: add a query to case F of `docs/runbooks/outage.md` for jobs with `result ->> 'action' = 'too_late'`. Whether to tell the organiser is Nilay's decision.

4. [minor] `apps/api/test/worker/worker.test.ts`. **One part of the new check has no test.** In the older flow the check uses the time most people can make, not only the proposed time. With that taken out, all the deadline tests still pass. The code itself is right by reading: it uses the same rule as the lock.
   - Smallest fix: one test where the proposed time has started and the most popular time has not.

## The new tests, with each part of the fix taken out

| Taken out | Tests that fail |
| --- | --- |
| The check in the older flow | 3 |
| The check in the group loop | 2 |
| Reading the plan as it is now from the second try | 1 |
| Using the winning slot of a "when?" plan | 1 |
| The 5-minute limit on short-notice plans | 1 |
| The grace itself | 1 |
| Using the most popular time | 0 (finding 4) |

## Still open from round 1, not counted

- Finding 3 (RECOVERED after 7 days): the runbook covers the new case only.
- Findings 4 (`Night.tsx.orig`), 5 (the runbook query) and 6 (two head counts on the web): not changed.
- The bug on main where "Most people" or the "then:" line stops a plan from deciding itself: not fixed here, on purpose. The first try still ends as "stale". Main at `ce05c6e8` still has it.

## Tests

Run on the patched code, on a real database.

| What | Result |
| --- | --- |
| API, all of `apps/api/test`, part 1 | `Test Files 44 passed (44)`, `Tests 502 passed, 1 expected fail (503)` |
| Part 2 | `Test Files 44 passed (44)`, `Tests 525 passed, 9 expected fail (534)` |
| Part 3 | `Test Files 2 failed, 41 passed (43)`, `Tests 2 failed, 556 passed (558)` |
| Worker tests alone | `Test Files 1 passed (1)`, `Tests 28 passed (28)` |
| API WhatsApp, three full runs | `Tests 2 failed, 71 passed (73)`, then `Tests 1 failed, 72 passed (73)` twice |
| Plan rules engine | `Test Files 20 passed (20)`, `Tests 271 passed (271)` |
| Typecheck, API | clean |
| Lint, API | clean |

**These fail without the patch too**, run on `c329ada7`:
- Standing approvals: "a table time outside the window asks the organiser".
- Cost map: "lists every paid call in this package in the cost map".
- WhatsApp webhook: "stores each event once, sealed".
- WhatsApp: "keeps the delivery and cost rows of what it sent". It comes and goes: it failed once in three runs with the patch, and in both runs without it.

Not run: web, phone, notify, contracts, browser journeys and pgTAP (the patch changes none of their files), and GitHub Actions. The "It's on" text itself was not rendered again; I counted the queued messages.

## For landing

- Take the patch, not the branch: on `claude/pvdead-etgzol`, `git am .handover/pvdead-fix1.patch`.
- pf20 still goes first.
- A dry merge with main at `ce05c6e8` conflicts in `apps/api/src/modules/plans/close.ts` and `services/agents/src/finder/extract.ts`. `claude/pvdead-etgzol` has the same two without the patch. The conflict in `close.ts` is in plan code, so run the worker and plan tests again after it is settled.
- The patch adds no migration and no setting. Its commits have the right author and no AI credit.

Verdict: the patch is ready to land after pf20. The four minors can follow; finding 1 is one number and worth doing at the same time.
