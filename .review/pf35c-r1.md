Round: 1
Findings: 2
Blockers: 0
Majors: 0
Minors: 2
Tests: pass
(One test in `tests/` fails, and fails the same way on main without this branch. See "Tests run".)
1. [minor] tests/journey/faults.journey.ts:41. The case still says "KNOWN FAULT F1: after sign-up the chosen place is lost (...RequireSignIn.tsx:35)". It is fixed, and it now passes. Someone reading the list will think the fault still stands. Fix: name it like the others that are fixed ("F3, fixed:", "F7, fixed:", "F9, fixed:"), for example "F1, fixed: after sign-up the chosen place is still there".
2. [minor, was there before this branch] apps/web/src/consumer/session/SignIn.tsx:381. The last button of sign-up always says "Go to Today", but it goes to the page the person came from. Now that F1 is fixed, someone who tapped "Plan this" reads "Go to Today" and lands on New plan with their place. That is the right page under the wrong label. Fix: say "Go to Today" only when the return address is `/`, and "Carry on" otherwise. `tests/journey/support/steps.ts` and `apps/web/src/consumer/e2e/support.ts` tap the button by its words, so change them too.
Verdict: ready to land. F1 is fixed for places, events and things to do, at sign-up and at sign-in. The minors can wait.

## What was checked

`origin/claude/product-tonightly-fix-6je0ka` at `074b2b11f`, on a local merge with `origin/main` at `11a3e8cd5` (not pushed). No conflicts. The hand-over says it is built on main, not on pf20.

## Is F1 fixed?

Yes. I wrote 10 more browser cases (not committed) and ran them against the real API, web app and an empty database, with made-up people. All 10 pass on the branch.

I ran 6 of them on main as well. 4 fail there with the old fault, so they do catch it: sign-up came back to the place, event or activity page and not to New plan, and the top bar's Sign in pointed at the page before.

| Case | Branch | Main |
| --- | --- | --- |
| Place: tap inside the app, sign up, New plan opens "Starting with" that place | pass | fail |
| Event: the same | pass | fail |
| Thing to do: the same | pass | fail |
| Someone who already has an account signs in from "Plan this" and gets the place. Back does not lead to sign-in | pass | not run |
| Swap Create account and Sign in, reload, type a wrong code, reload at the name step, then tap another place: the right place each time | pass | not run |
| The top bar's Sign in follows the page: links, addresses with a query, Back, Forward, reload | pass | fail |
| "Create an account" under a Save comes back to the same page, also after leaving and coming Back | pass | pass |
| "Start without an account" still keeps the place | pass | not run |
| An outside return address is refused and ends on Today | pass | not run |
| Takes, party, Seen, privacy and a plan page come back to themselves | pass | pass |

No page errors in the cases that watch for them (place, event, thing to do, top bar, Save line).

## Code

- `useHere.ts` takes the path and the query from the router. That is the right source: it is already on the new page while the window is still on the old one.
- It is only drawn after the session has loaded, so ready-made pages still build. The web build passes.
- `safeNext`, which refuses outside addresses, is unchanged and still runs on every return address.
- The other places that read the window do so on a tap or after the page has settled. The name step does it after the page has changed, and kept the right place in the browser.
- The new unit tests catch the fault: on main's code 13 of 19 fail.

## Tests run

- Web, all tests, second run: `Test Files  148 passed (148)`, `Tests  2273 passed (2273)`.
- Web, all tests, first run, with type check and lint running beside it: `Tests  1 failed | 2272 passed (2273)`. The one was `pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links, and forgets the guest cookie". It then passed 3 times alone, once alone on main, and in the second full run. It looks sensitive to a busy machine. This branch does not touch that code.
- `tests/`, all tests: `Test Files  1 failed | 25 passed (26)`, `Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)`. The one is `unit/visible-name.test.ts`. Main gives the same counts and the same failure.
- Journey, all: `16 passed (1.8m)`. The five cases marked as expected to fail are F3 (two), F4, F5 and F8, not touched here.
- Type checks: web passes. `tests/` has 5 errors, all in `services/agents`, and main has the same 5.
- Lint: web and `tests/` pass.
- First screens: every page is under 300 KB. `/me` is the biggest at 298.0 KB, the same as on main. No page grew by more than 0.3 KB.

## Not covered

- "Day": the return address keeps a `day`, but New plan does not read one and I found no link that sends one. Nothing is lost today.
- `/plans/ask` is switched off in the journey build, so I did not open it. It uses the same account ask as the pages above.
- The phone app was not checked. This branch does not change it.
- The brief for PF35C is not in the repository, so I checked against the hand-over's own "Done when" list.
