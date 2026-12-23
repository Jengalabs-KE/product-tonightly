Round: 3
Findings: 9
Blockers: 1
Majors: 0
Minors: 8
Tests: fail (every test run passes, but the web type check and the web build fail on the merge with `main`; see finding 1)

Checked: `origin/claude/pxguestself-fix2-5rppf0` at `2c7511d39`, merged locally with `origin/main` at `ce05c6e89` (no text conflicts, not pushed).
`main` moved to `ff1ab6e55` at the end (a weekly summary on the console, and the lock line). The fix still merges with no text conflicts and finding 1 still applies. The tests were not run again on it.
Reviewer: a fresh session that wrote neither the code nor the fix. Made-up data only.

**Not ready to land as it is: with today's `main` the web app does not build.** The cause is one line, and the fix is about two. The round 2 major is closed. With that line fixed in a throwaway copy, every check passed.

## The questions asked

| Question | Answer |
|---|---|
| Is the round 2 major closed? | **Yes.** A name the organiser added never moves, and the organiser can always undo it. |
| Can one person's place become another's without the protections the organiser relies on? | **No case found.** An added name does not move. A place someone made for themselves moves only with that browser's token and their yes. Blocks, removals and a link reset still hold. |
| Did the fix break anything? | On its own branch, two small things (findings 2 and 3). Merged with today's `main`, the web build (finding 1). |

## How the major was checked

- An added name, joined from the link, was tried in 64 combinations: plan open or being booked; the person new, invited, going or not going; each possible answer; approval on or off.
- The name's row was the same before and after every time. The organiser's undo worked every time. No reply said that the name had moved.
- The step that moves a place also refuses an added name by itself, so a later change to the join cannot bring this back by mistake.
- The organiser gets one line in Activity when that person joins or answers from an account. It has no name in it and sends no push.
- Only the join route moves a place. No other code path does.

## Findings

1. [blocker, from the merge with `main`] `apps/web/src/consumer/plan/joinPlan.ts:13`. **The web app does not build.** `main` changed `deviceId()` in `7a9a92367` (pxdevtext): it now gives nothing when a browser cannot keep an id. This file, which only this branch has, still expects text every time. The type check fails, and so does the production build ("Failed to type check").
   - `main` alone passes. The fix branch was made before that change, so its own check could not see this.
   - Fix: send the `x-device-id` header only when there is an id, as `SessionProvider.tsx:93` does. Do not force the type: that would send one shared stand-in text, which pxdevtext removed on purpose.
   - Then merge the current `main` into the branch and run the web type check and the first-screen check again.
2. [minor, new with this fix] `apps/api/src/modules/plans/routes.ts:416`. **A member who waits in line for a seat can lose their yes.** The new rule for a guest's "can't" reads "invited" as "has not answered", but someone waiting in line has said yes and is also "invited". Tried: they said yes in the app and waited, then moved a guest place that had said "can't". They were marked "can't" but stayed in the line, and were put back to going when the seat limit was lifted. Fix: skip the rule when the member is in the line.
3. [minor, new with this fix] `apps/web/app/(guest)/_lib/guest/asSelf.ts:38`. **Maybe or Pass from someone who says an added name is theirs goes nowhere.** The question promises "we let them know, and you answer for yourself". Tried, for someone not on the plan yet: they were not added, the vote was not saved and the organiser was not told. The page then says to answer on the plan, where the same tap ends the same way. In and "can't" work. No screen lets anyone join with an added name today, so nobody meets this yet. Fix: do not send "keep" when the name is the organiser's.
4. [minor, missed before] `apps/api/src/modules/plans/routes.ts:418`. **When a member who is going also moves a guest place that was going, no smaller table is offered.** Tried with a table for 4: the count went from 4 to 3 and the organiser was not told. A No in the same case does tell them. Fix: make the offer whenever the guest's seat is let go.
5. [minor, round 2 finding 3] On a full "I decide" plan, a No and then a Yes goes over the limit. Read again, unchanged.
6. [minor, round 2 finding 5] "That's me" does nothing while the person waits to be let in. Read again, unchanged.
7. [minor, round 2 finding 6] If the bill has a part for the member and one for their guest place, the guest's part stays owed and nobody is told. Read again, unchanged.
8. [minor, round 2 finding 7] A moved "I decide" suggestion keeps the account's id in the plan's settings after the account is deleted. Read again, unchanged.
9. [minor, round 2 finding 9] Before answering the question, a signed-in person can still act as that guest. Read again, unchanged.

Round 2 findings 2, 4 and 8 are closed. The fix for 4 opened finding 2 here.

## Still for Nilay

- **The phone (round 1 major 2).** Someone who joins in the app after answering in a browser is counted twice until they sign in in that browser and tap "That's me". The record still has no yes from him on this.
- **An added name counts twice** when that person also joins from an account, until the organiser takes the name off. This is the cost of leaving the name to the organiser. No screen lets the organiser do that yet; only the API does.

## Tests

On the merge with `ce05c6e89`. The database was the repo's local Postgres 17, built from all 139 migrations.

As merged:
- Web type check: **fail**, one error (finding 1). `main` alone: pass.
- First-screen check: **fail**, because the build stops at the same error.
- API, every file that touches plans, guests, joining, bills, sign-in or privacy, in three parts: `Tests  449 passed | 2 expected fail (451)`, `Tests  442 passed | 2 expected fail (444)`, `Tests  396 passed | 6 expected fail (402)`. That is 95 files.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- Notify: `Test Files  15 passed (15)`, `Tests  270 passed (270)`. With the database: `Test Files  7 passed (7)`, `Tests  95 passed (95)`.
  - On an earlier run with the computer busy, `cost-map.test.ts` ran out of time (5 seconds). It passed in the full run after that, and on `main`.
- Mobile, plan screens: `Test Files  12 passed (12)`, `Tests  157 passed | 2 skipped (159)`.
- Type checks of API, contracts, notify and mobile: pass.

With finding 1 fixed in the throwaway copy only:
- Web type check: pass.
- First-screen check: pass. `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.`
- Web, guest pages, plan views, sign-in and Activity: `Test Files  51 passed (51)`, `Tests  892 passed (892)`.
- Lint of the changed API, web, notify and contracts folders: pass.

"Tried" means throwaway checks against the real API code and database. They are not in the repo.
Not run: the full suites, a walk in a real browser, a real phone.
