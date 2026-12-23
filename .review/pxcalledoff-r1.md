Round: 1
Findings: 7
Blockers: 0
Majors: 2 (one is the merge with today's `main`, one is a test in this branch)
Minors: 5 (2 from this branch, 3 old or shared with `main`)
Tests: fail (two old tests, the same on `main`; and this branch's new test file fails its run about half the time)

Checked: `plan-cancellation-display-oh500u` at `66be1ddee`. Merges were local only and not pushed.
Reviewer: a fresh session that did not write the code. Made-up data only.

`main` moved during this check, so both were tested:

- **`f58ce8595`**, the `main` this branch was built on. It merges with no conflict.
- **`ce15cfbc1`**, today's `main`. It adds pxclosed, which has its own called-off page. **It conflicts in 8 files.** I settled them on this machine to test the result ("trial merge" below).

**Not ready to land.** The behaviour is right and leaks nothing. It needs one small merge fix and one test fix, then a short check.

## The questions asked

| Question | Answer |
|---|---|
| Does a guest see that the plan is off, and by whom? | **Yes.** "This plan was called off. Kipenzi called it off." Shown in a browser at phone and desktop size: opening the link, tapping on a page that was already open, and opening the link again. |
| Does a friend with an account? | **Yes**, by link and by code on the web. The phone app takes the code only, and shows the server's words. A link tapped on a phone opens the web page. |
| Any personal data the link did not show before? | **No.** For someone with only the link, the server's answer differed from the open plan's only in its status, the closed "suggest" and the decided place, which is dropped. Names of people coming are gone, also for a guest who had them. |
| Is the name left out where it should be? | **Yes**: an "I decide" organiser who did not agree, an organiser who left, and a role that passed on. A link that is switched off, or past its two days, says "expired" with no name. |
| Does today's `main` already do this? | **In part.** It says the plan is off, but never who. By code it still says "doesn't match an open Plan". |

## Majors

1. **The branch conflicts with today's `main`, and settling only the marked lines loses the name.** `apps/api/src/modules/guests/routes.ts`
   - pxclosed added `offCard`, an emptier card for a called-off vote plan. It sets `organiser: null` and returns before this branch's line that names who called it off.
   - That part merges with no conflict mark. Type checks pass and the page stops saying who. Tried: 3 tests fail, one of them this branch's own test of the name.
   - Fix: merge `main`, keep `main`'s emptier card, and set `organiser: p.calledOffBy ?? null` in `offCard`.
   - In `loadPlan` and `joinPlan`, keep this branch's `calledOffFacts`. In `joinPlan` keep this branch's order: the name is said only after the link, removal and block checks.
   - Three choices to settle:
     - The album of a called-off plan: `main` says 404, this branch 409. The trial kept 404.
     - The line in the opened-plans list: "This plan was called off" or "Called off". The trial kept `main`'s.
     - Two tests in `called-off.test.ts` expect the fuller card. They need `main`'s emptier one.
   - With this done, everything passes except the two old tests below.

2. **The new test file fails its run about half the time, with every test green.** `apps/api/test/guests/called-off.test.ts:63`
   - "takes no change" starts three requests at once and waits for them one by one. When a later one is refused first, the test runner reports an unhandled error and exits 1.
   - Seen in the full API run, then in 5 of 10 runs of the file alone.
   - Fix: make the list functions, and call each inside the loop. With that, 5 of 5 runs were clean.
   - It is a test fault only. People are not affected.

## Minors

3. **A friend still waiting to be let in is told they are still waiting.** `apps/api/src/modules/plans/routes.ts`, `joinPlan`
   - They type the code of a called-off plan. The web says "Asked to join. The organiser lets people in one by one". `main` says the code doesn't match.
   - The phone app goes on to open the plan, which the server does not show them (read, not run).
   - The link itself is right: its page says the plan is off.
   - Fix: for someone not yet let in, give the called-off answer.

4. **A new organiser reads "You called this plan off" when they did not.** `apps/web/src/consumer/plan/PlanHome.tsx:165`
   - It happens when the organiser leaves after calling it off and the role passes on. The server's answer was shown; the words are read from the code.
   - The web said "This plan was called off." before. The phone app already has this fault on `main`.
   - Fix: say "This plan was called off." when the reader may not be the one who did it.

5. **An "I decide" plan that was called off says "This plan is over" once its time has passed** (old order). By code, from the plan's end until two days later. The page itself is right. Fix: look at called off before the time in `joinPlan`.

6. **The called-off page has no way on** (the same on `main` now). The expired page these visitors used to get has "See what's on in Nairobi". Fix: show the same button.

7. **The preview picture says "This plan was called off" above "Everyone's in."** (the same on `main` now). That line is on every card. Fix: leave it off this one.

## Looked at and left

- If a decided plan and a called-off one ever share a 6-letter code, the called-off one answers. Codes are random, so this is very rare.
- A plan on the older flow that is called off still reads as expired to guests. The hand-over says so.

## Tests on `f58ce8595` with the branch

Local database stack, all 145 migrations. Each run had its own copy of the database.

All API tests, in three parts:
- `Test Files  50 passed (50)`, `Tests  603 passed | 1 expected fail (604)`, `Errors  1 error` (major 2)
- `Test Files  1 failed | 48 passed (49)`, `Tests  1 failed | 636 passed | 9 expected fail (646)` (old test A)
- `Test Files  49 passed (49)`, `Tests  670 passed (670)`

API modules, each with its own settings:
- ask `Tests  124 passed (124)`
- takes `Tests  143 passed (143)`
- seen `Tests  20 passed (20)`
- whatsapp `Tests  82 passed (82)`
- whatsapp offline, with the real SQL `Tests  29 passed (29)`
- advisory `Tests  39 passed (39)`
- consents `Tests  31 passed (31)`
- editorial `Tests  6 passed (6)`
- freshness `Tests  20 passed (20)`

Others:
- Web `Test Files  159 passed (159)`, `Tests  2496 passed (2496)`
- Phone `Tests  1 failed | 2111 passed | 2 skipped (2114)` (old test B)
- Contracts `Tests  357 passed (357)`
- Type checks of API, web, phone and contracts: clean. Lint of the changed files: clean.
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`

## Tests on the trial merge with `ce15cfbc1`

All API tests, in three parts:
- `Test Files  50 passed (50)`, `Tests  603 passed | 1 expected fail (604)`
- `Test Files  1 failed | 49 passed (50)`, `Tests  1 failed | 648 passed | 9 expected fail (658)` (old test A)
- `Test Files  49 passed (49)`, `Tests  673 passed (673)`

API modules: the same nine counts as above, all passed.

Others:
- Web `Test Files  160 passed (160)`, `Tests  2512 passed (2512)`
- Phone `Tests  3 failed | 2109 passed | 2 skipped (2114)`. One is old test B. The other two came and went:
  - "Take after a plan" (snapshot): failed in 2 runs on a busy machine, passed 12 of 12 alone, and 12 of 12 on `main`. The branch changes no phone app code. The picture was taken before some buttons had loaded.
  - "the sign-out question goes away": failed once, then passed in 2 of 2 runs.
- Contracts `Tests  357 passed (357)`, engine `Tests  273 passed (273)`
- Type checks of API, web, phone and contracts: clean.
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB`

## Old tests that fail on `main` too

Run alone on both sides, with the same result:

- **A.** `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": `Tests  1 failed | 32 passed (33)` on `f58ce8595` and on its merge.
- **B.** `apps/mobile/src/ui/__tests__/screens.test.tsx`, "Ask (answer)" snapshot: fails on both mains and both merges.

## Not checked

- The browser walk was on the merge with `f58ce8595`. The trial merge was checked by tests only.
- A real phone, or the live server.
- The repository's own browser tests were not run. The browser walk and the server probes were throwaway checks and are not in the repository.
