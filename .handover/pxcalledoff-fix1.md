# pxcalledoff-fix1

Status: finished
Model: the one the brief set, effort medium.

The called-off branch now holds main as it was at the merge (`dfcf13d55`), and all seven review findings are answered. **Main has moved a long way since, and merging it again will clash in 3 files** (see "For landing").

## What people see

- The link of a called-off plan says who called it off, to guests and visitors, where the link already named the organiser.
- A vote plan's page is main's emptier one: no places, counts or names.
- Someone still waiting to be let in is told the plan was called off.
- The called-off page has a "See what's on in Nairobi" button.
- The chat preview picture no longer says "Everyone's in."
- On the web, the organiser now reads "This plan was called off." The role may have passed to them since.

## Where the two sides clashed

- Card of a called-off vote plan: main's emptier card, plus the name.
- Guest album and bill of a called-off vote plan: main's "link gone" (404). A change is still 409 with the name.
- Line in the opened-plans list: main's "This plan was called off".
- `joinPlan`: this branch's rules (who is told the name, and the two days).

## Findings

| # | Finding | Answer |
|---|---|---|
| 1 | Merge loses the name | Fixed: the emptier card carries it (`337cd5a85`) |
| 2 | New test file fails about half the time | Fixed: each request starts only when awaited (`f09b19ef8`) |
| 3 | Waiting friend told they are still waiting | Fixed (`c4673e7b8`). They can still withdraw the request |
| 4 | New organiser reads "You called this plan off" | Fixed on the web (`5ccc35860`). The phone app is not changed; the review says main already has this fault there |
| 5 | "I decide" plan says "This plan is over" | Fixed (`a3ffa4e8a`) |
| 6 | No way on from the called-off page | Fixed (`0e7387f6c`) |
| 7 | "Everyone's in." on a called-off picture | Fixed (`98a76d144`) |

No new database migration from this work.

## Failed before the fix

- New tests against the source as merged: API `Tests 3 failed | 9 passed (12)` (findings 1, 3, 5). Web `Tests 6 failed | 366 passed (372)` (findings 4, 6, 7).
- Finding 2: the old test file, run 5 times, failed 3 times with `Tests 10 passed (10)` and `Errors 1 error`.
- The fixed file: `Tests 12 passed (12)`.

## Test changes to know about

- `called-off.test.ts`: two tests expected the fuller card. They now expect main's emptier one. The hidden-votes one now checks that no places are sent.
- `album.test.ts`: back to main's 404.
- `brand-assets.test.ts`: the expected source line now has `footer: false`.

## Test counts

API, all tests, in three parts (146 migrations):
- 1: `Test Files 51 passed (51)`, `Tests 619 passed | 1 expected fail (620)`
- 2: `Tests 2 failed | 648 passed | 9 expected fail (659)`
- 3: `Tests 3 failed | 689 passed (692)`

The five failures, and how each ended:
- Album (1): the old expectation of 404 or 409 above. Fixed; `album.test.ts` passed on rerun.
- Tester codes (3): port 5187 was held by another program on the server, which I left running. With the test pointed at port 5189 for one run (not committed), it passed.
- Late close, "a vote that lands before the worker's lock look" (1): passed when run again on this branch, and passed on the merged main's source (`33 passed (33)`). So it is unsteady, not a steady failure on either side.
- Last run of tester codes and late close together: `Test Files 2 passed (2)`, `Tests 72 passed (72)`.

API modules, each with its own settings:
- ask `124 passed (124)`, takes `143 passed (143)`, seen `20 passed (20)`, whatsapp `82 passed (82)`
- whatsapp offline `20 passed | 9 skipped (29)` (the 9 need a scratch Postgres address)
- advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`

Others:
- Contracts `Tests 359 passed (359)`
- Web `Test Files 161 passed (161)`, `Tests 2561 passed (2561)`
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB`
- Phone `Tests 1 failed | 2151 passed | 3 skipped (2155)`
- Type checks and lint for API, web, phone and contracts: `Tasks: 14 successful, 14 total`

The one red phone test is the "Ask (answer)" snapshot in `src/ui/__tests__/screens.test.tsx`. I did not run it on plain main. This branch changes only two plan test files in the phone app, so the test has the same inputs as on the merged main. The review also saw it red on earlier mains.

## For landing

- A trial merge with today's `origin/main` clashes in `apps/api/src/modules/guests/routes.ts`, `apps/api/src/modules/plans/routes.ts` and `apps/web/app/(guest)/_og/card.tsx`. I did not merge it: the last message asked for no other changes. Nothing above was tested on that newer main.
- `/me` was 0.1 KB under the first-screen limit on the merged main.

## Test databases

- `fastsetup db create` refuses this project, so I built my own with `apps/api/scripts/test-db.sh` and dropped it at the end.
- The whatsapp module's own settings also rebuilt the shared default `tonightly_b22`, whatever database name is set. I left it in place. Anyone using it at about 02:30 on 24 Dec would have had it reset.

## Not reached

- No look in a browser or on a phone. The words are checked by tests that draw the page.

## Founder said

24 Dec 2026 (time of receipt not shown; sent while the build was still queued). The message is signed as the orchestrator, but it was typed into this chat, so it is recorded here:

> Orchestrator (order 104): your tests now have a better place in the line, but only for a wait started from now on. Your build has waited since midnight under the old rules. Please stop only YOUR OWN waiting after-landing.sh build command (by its own process id; pxrefresh has two, one in red) and start the same command again at once. Change nothing else. Then run your tests as planned and finish. End with Status: finished in the hand-over as soon as they are green.

What changed because of it: my own waiting build and the script that queued it were stopped by process id and started again, unchanged.
