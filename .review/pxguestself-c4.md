Round: 4 (last check)
Findings: 6
Blockers: 0
Majors: 0
Minors: 6
Tests: pass

Checked: `pxguestself-fix3-8aa0ap` at `4171c9125`, merged locally with `origin/main` at `11a3e8cd5` (no conflicts, not pushed).
The fix branch already held `main` at `b6934a8d4`. `main` moved to `11a3e8cd5` during this check, with two changes near this work: the bill split and sign-out on the phone. Neither touches a file this branch changes. The web and phone checks were run again on the new merge.
Reviewer: a fresh session that wrote neither the code nor the fix. Made-up data only.

**Ready to land.** The blocker is closed, the earlier majors are still closed, and the fix broke nothing that was found. The six minors left are old ones, all known from earlier rounds. None is new.

One thing needs Nilay, as before: his yes to the phone step (see the end).

## The questions asked

| Question | Answer |
|---|---|
| Is the blocker closed? | **Yes.** Whole web tests, type check, production build and first-screen check all pass on the merge with `11a3e8cd5`. |
| Are the earlier majors still closed? | **Yes.** All five of round 1 and the one of round 2. The phone one (round 1 major 2) still rests on a step the person takes. |
| Did the fix break anything? | **Nothing found.** |

## The blocker

- `joinPlan.ts` now sends this browser's id only when there is one. No stand-in is sent, so the rule from pxdevtext holds.
- Tried in a real browser, on the production build with the real API:
  - A browser that can keep an id sends its own.
  - A browser that cannot keep one sends none, and the person still joins and is counted once.
- Leaving the id out does not make people share a limit: a signed-in join is counted by account.
- With the old web code put back, five of the new tests fail. With the fix they pass.

## Minors 2 and 3 of round 3: both closed

- **Waiting in line (minor 2).** Someone waiting for a seat keeps their yes and their place in line when they move a guest place that said "can't". Tried with each answer, and with a seat on offer and an offer that ran out. Someone who was only invited still takes over the "can't". With the old API code put back, the new test fails.
- **Maybe or Pass with an added name (minor 3).** The vote is now saved. Tried for someone new, invited, going and waiting in line. Someone who had said they can't come is told that the vote was not saved. In every case the organiser's name row was exactly the same after, and the organiser was told once.
  - Where the organiser lets people in, it is only a request, and nobody gets past that. Someone the organiser took off the plan stays off.

## Earlier majors

| Major | Now |
|---|---|
| Round 1, 1: shared browser | Closed. In a real browser: "That's not me" joined them as a new person, and the guest stayed (3 going). |
| Round 1, 2: phone counts twice | Same as round 2: the person can put it right. Needs Nilay's yes. |
| Round 1, 3: signed in but still a guest | Closed. In a real browser: "That's me" moved the place, and they were counted once (2 going). |
| Round 1, 4: "I decide" suggestions | Closed. Page tests pass. |
| Round 1, 5: a No sent as a request | Closed. API and page tests pass. |
| Round 2, 1: a name the organiser added | Closed. The name does not move, and the organiser can undo it. |

## Findings

All were found in earlier rounds, are outside the lines of this fix, and were read again and found unchanged. None holds up the landing.

1. [minor, round 3 finding 4] `apps/api/src/modules/plans/routes.ts:420`. When a member who is going also moves a guest place that was going, the organiser is not offered a smaller table. Fix: make the offer whenever the guest's seat is let go.
2. [minor, round 2 finding 3] `apps/api/src/modules/plans/routes.ts:450`. On a full "I decide" plan, a No and then a Yes goes over the limit. Fix: check for room when a member goes from No to Yes.
3. [minor, round 2 finding 5] `apps/api/src/modules/plans/routes.ts:401`. "That's me" does nothing while the person waits to be let in. Fix: match the place when they are let in.
4. [minor, round 2 finding 6] `apps/api/src/modules/plans/guest-place.ts:119`. If the bill has a part for the member and one for their guest place, the guest's part stays owed and nobody is told. Fix: tell the organiser.
5. [minor, round 2 finding 7] `apps/api/src/modules/plans/guest-place.ts:81`. A moved "I decide" suggestion keeps the account's id in the plan's settings after the account is deleted. Fix: clear it in the account deletion step.
6. [minor, round 2 finding 9] `apps/web/app/(guest)/_components/guest/GuestApp.tsx`. Before answering the question, a signed-in person can still act as that guest. Fix: hold those controls until they say whose place it is.

## Still for Nilay

- **The phone (round 1 major 2).** Someone who joins in the app after answering in a browser is counted twice, until they sign in in that browser and tap "That's me". The app tells them so. The record still has no yes from him on this.
- **An added name counts twice** when that person also joins from an account, until the organiser takes the name off. No screen lets the organiser do that yet; only the API does.

## Tests

On the merge with `11a3e8cd5`:
- Web, whole suite: `Test Files  149 passed (149)`, `Tests  2293 passed (2293)`.
- Web production build: pass, `Compiled successfully`.
- First-screen check, on its own fresh build: pass. `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.`
- Type checks of web, API and mobile: pass. Lint of every file the branch changes: pass.
- Mobile, plan screens and app shell: `Test Files  33 passed (33)`, `Tests  437 passed | 2 skipped (439)`.
- Real browser, a throwaway walk of the link page: `5 passed`. The repo's own group plan walk (`f04`): `7 passed`.
- API, whole suite, part 1 of 3: `Test Files  47 passed (47)`, `Tests  564 passed | 1 expected fail (565)`.

On the merge with `b6934a8d4`. The API, contracts and notify code is the same on both:
- API, parts 2 and 3: `Tests  547 passed | 9 expected fail (556)`, `Tests  667 passed (667)`.
- Contracts: `Test Files  25 passed (25)`, `Tests  346 passed (346)`.
- Notify: `Test Files  15 passed (15)`, `Tests  270 passed (270)`. With the database (on the merge with `11a3e8cd5`): `Test Files  7 passed (7)`, `Tests  95 passed (95)`.
- Type checks of contracts and notify: pass.

Two failures seen on the way, neither caused by this work:
- `pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links", failed once in the first whole web run (`Tests  1 failed | 2278 passed (2279)`), while the API tests ran beside it. It then passed three times alone and in the second whole run. Round 2 saw the same. The test waits a fixed short time instead of waiting for the result. The test and the code it covers are the same as on `main`. Worth a small fix there.
- `demo-plans.test.ts` failed once in API part 1. That database had been used by a run stopped earlier in this check, and the test needs a clean one. `main` fails the same way on a used database. On a clean one, part 1 passed whole.

"Tried" means throwaway checks against the real API code and database, or in a real browser. They are not in the repo.
Not run: the whole mobile suite, a real phone.
