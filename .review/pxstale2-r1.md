# Review PXSTALE2, round 1: a plan is never left open with no timer

Round: 1
Blockers: 0
Majors: 1 (already on main, not made by this branch)
Minors: 3
Tests: pass

Reviewed: branch `pxstale2-timer-closure-tqgycy` at `0b8694346`, merged locally with `origin/main` at `01bb0f4c530a7c5b55ef722986a4d6cf3ef71af8`. The merge was not pushed. **It has conflicts**, see "For landing".
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only, on a real database with all 139 migrations.

In short: every case in the table is closed. No plan was announced after its start by a timer, and nothing locked twice. One other way to stay open for good is left, on ordinary plans, and main has it too: every place is turned down, the organiser adds a new one after the vote closed, and everyone says In. Nothing ever locks it, while our web page says "it locks on its own".

## The table

The branch's own tests, run on the merged code and on main's code.

| Case | On main | Merged |
| --- | --- | --- |
| Made 4 hours before, one hour earlier confirmed after 75 minutes | stays open | locks before the start |
| Made 8 hours before, 2 hours from now confirmed after 90 minutes | stays open | locks before the start |
| Made yesterday for 19:00, 14:00 confirmed this morning | stays open | locks before the start |
| Every option turned down, then opened to a vote with 9 minutes to go | stays open | locks before the start |
| Vote closed, then a time 15 minutes away confirmed | stays open | locks before the start |
| A setting saved between the close and the worker's look | stays open | locks before the start |
| Every option passed, then only a vote changes (short plan) | stays open | locks before the start |
| A time that has already started is confirmed | silent | one line in the chat, nothing announced |
| The worker is late, the time has started | silent | one line in the chat, nothing announced |

On main's code these tests give `Tests  9 failed | 14 passed (23)`. Those are the nine rows. The builder's claim is right.

## Findings

1. [major, already on main] `apps/api/src/modules/plans/loop.ts:629` and `:645`. **When no place could win at the close, a plan with time to spare gets no more looks. It stays open for good.**
   - Steps, all on our screens: a dinner 8 hours away. Both people pass on both places. The vote closes after 2 hours. The organiser is asked twice, 15 minutes apart, and then no timer is left. The organiser adds a third place, and both people say In.
   - Proved through the API, the same on main and merged:

   | After the second ask | Result |
   | --- | --- |
   | Only the votes change to In | no timer, open after the start |
   | The organiser adds a place, both say In | no timer, open after the start |
   | Simple mode, both options turned down, then a new place, both pick it | no timer, open after the start |

   - Who is told: the organiser was asked before the new place, never after. The friends who said In hear nothing at all.
   - `apps/web/src/consumer/plan/Decided.tsx:80` tells the organiser: "If you don't, it locks on its own after the voting time ends." Here that is not true.
   - The branch fixes this only for a plan that locks as its vote closes. The hand-over lists the vote part as a known limit. It does not mention the added place, which is the natural next step after "Time's up".
   - Why major: ordinary plan, ordinary steps, and it is the fault this work set out to remove. Why not a blocker: the organiser was asked and can still tap "Lock it now", and the branch does not make it worse.
   - Smallest fix, tried in my copy: (a) a vote on a group plan queues `plan.check_lock`, as a vote on an older plan does; (b) in `evaluateLoop`, on that check, when the lock time has passed, a place can now win, and no timer or lock job is waiting, call `settleLoop`. The vote then closes in an hour, by the rule this branch added. All three rows lock, and each person is told once. The organiser is asked one more time, before the lock.
   - With that change 53 test files on plans, votes, guests, the worker and the scenarios pass: 742 passed, 10 expected fail. The API type check is clean. A vote from a guest's page has its own route and needs (a) too; I did not try that.

2. [minor, new here] `apps/api/src/modules/plans/loop.ts:284` (`storeFreshCutoff`). **The fresh closing time stays after the time is put back.** The organiser confirms an earlier time, then a later one. Proved with "tonight" and then "tomorrow evening": the vote closes within the hour and the plan locks today, 28 hours early. Main goes back to 12:00 tomorrow.
   - Why minor: once a time is agreed, neither the web nor the phone shows "Confirm this time" again, and "move to another day" clears it. Only an API call gets there. The hand-over names it.
   - Smallest fix: mark a closing time the rule made, and work it out again when the time changes. Not tried.

3. [minor, new here] `apps/api/src/modules/plans/loop.ts:592` (`sayStarted`). **"The time came before this plan was decided" is a chat line only.** No notification is made, so an organiser who does not open the plan is not told. The hand-over names it. Main says nothing at all, so this is better.
   - Smallest fix: also send the organiser one notification. Not tried.

4. [minor, already on main] `apps/api/src/modules/plans/loop.ts:249` (`settleLoop`). **On a "when?" plan the closing time is worked out from the plan's window, not from its time slots.** With a slot in 30 minutes and a window in 3 hours, the vote closes as the slot starts, so the plan never locks. It now gets the chat line; on main it is silent. No screen makes time slots today, so only the API gets there.

## The questions asked

| Question | Answer |
| --- | --- |
| Is every case in the table closed? | Yes, all nine rows |
| Is there another way to leave a plan with no timer and nobody told? | Yes, finding 1: the friends are never told, and the organiser only before the new place. Findings 3 and 4 end with a chat line |
| Is a plan ever announced after its time? | No. Checked with a late worker, a past time and the mixes below |
| Double lock? | None. 8 plans with two workers at once, some with the organiser tapping or saving a setting too: one result each, one message per person |
| Older plans | An earlier time confirmed (4 cases): locks before the start, or says the time came. No place: the plan says so, as on main |
| Organiser leaves a short plan where nothing passes | The new organiser is asked, once |

**Random mixes.** 127 plans, 12 minutes to 25 hours away, each with one to three changes (a time confirmed or moved, a setting, the vote opened, a new closing time, a seat limit, called off and brought back). Time was passed by moving the plan, the worker running. Merged: 127 of 127 locked before the start, one result, each person told once, and never a moment with no timer and nobody asked. Main, same script: 10 of 73 stayed open.

My first run of this showed two plans left open. That was my script: it moved plans past the "12:00 on the day" rule. With each plan on its own clock both are gone.

## Tests

On the merged code, each part on its own database.

| What | Result |
| --- | --- |
| API, the whole suite, part 1 of 3 | `Test Files  47 passed (47)`, `Tests  564 passed \| 1 expected fail (565)` |
| API, part 2 of 3 | `Test Files  47 passed (47)`, `Tests  570 passed \| 9 expected fail (579)` |
| API, part 3 of 3 | `Test Files  46 passed (46)`, `Tests  635 passed (635)` |
| Huddle engine | `Test Files  20 passed (20)`, `Tests  270 passed (270)` |
| Type checks: API, engine, web, phone and the other packages | clean |
| Type check of the top-level `tests` folder | 5 errors, all in `services/agents`. The same number on main, and this branch does not touch it |
| Lint: plans, votes, worker, the changed test file, the engine | clean |

Not run: web and phone tests (no code there changed), other services' tests, GitHub Actions. Screens were read, not clicked.

## For landing

- **The merge conflicts in 8 files**, because main took the earlier work as one commit. Main's copies of the code are the same as this branch's starting point, so there is nothing to weigh up:
  - take **this branch's** side for `close.ts`, `lock.ts`, `loop.ts`, `plans-late-close.test.ts` and `plan/12-group-loop-build-out.md`;
  - take **main's** side for `.handover/pxstale-fix1.md`, `.handover/pxstale.md` and `.review/pxstale-r1.md`.
- `.handover/pxstale2.md` line 5 gives branch names that name the vendor. Shorten them, as was done for the earlier hand-overs.
- The commits have the right author and no credit lines.
- Nilay's yes is still not recorded on skipping the organiser's 15 minutes to confirm when a plan closes near its start.

Verdict: the branch does what it set out to do and is safe to land: better than main in every case I ran but one, which no screen reaches (finding 2). "A plan is never left open" is not true yet. Finding 1 needs a small follow-up with a test for "all turned down, then a new place", then a short check.
