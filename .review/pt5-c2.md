# Check of pt5, fix round 2

Blockers: 0
Majors: 0
Minors: 0
Lows: 4 (1 new, 3 left open on purpose from the last check)
Tests: fail (2 tests, and both fail on `main` without pt5; nothing fails because of pt5)
Verdict: ready to land. The last major is closed, and the fix broke nothing.

Checked: `claude/pt5-fix2-privacy-73ze4t` at `4f658c835`, merged locally with `main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. The merge is clean and was not pushed.
Checker: a fresh session that did not build, review or fix this.

## The questions asked

| Question | Answer |
| --- | --- |
| Can a picture be attached on a screen that shows other people? | **No, web or phone.** The event page no longer offers one, at any of its addresses, and the API refuses it (400). One rare way round is finding 1. |
| Where can one still be added? | Three screens: Trending, the events list, and a thing to do. I read each on web and phone. They show places, events, prices, counts and sources. None lists people. |
| Did the fix break anything? | **No.** Every failing test fails on `main` too. |

"A picture" here means the tester's Feedback button. Photos people add on purpose to a Take or a plan's album are other features and were not part of this check.

## Findings

1. [low, new] apps/web/src/consumer/feedback/FeedbackButton.tsx:30 and apps/mobile/src/features/feedback/FeedbackButton.tsx:30 The form keeps the screen it was opened on. If the page behind changes while the form is open, the picture button stays. In a test I opened it on Trending and changed the page to a plan: the button was still there, on web and phone.
   - **What it means:** little. The form still says "Trending", covers the page, and takes a picture from the person's own photos, never of the page itself.
   - **Smallest fix:** close the form when the page changes.
2. [low, from the last check] "Pitch it to a plan" on a thing to do lists the tester's own plans by title, and a title can hold a name.
3. [low, from the last check] apps/api/src/modules/feedback/routes.ts:35 A phone number typed with commas, underscores or colons between the digits, or in non-Latin digits, is not taken out.
4. [low, from the last check] apps/web, `/me` The first screen is 300.0 KB of the 300.0 KB allowed. It passes, but the next change to that page will probably fail the check.

## Tests run on the merged copy

| What | Result |
| --- | --- |
| Contracts, all | `Test Files 26 passed (26)`, `Tests 357 passed (357)` |
| API, part 1 of 3 | `Test Files 50 passed (50)`, `Tests 616 passed, 1 expected fail (617)` |
| API, part 2 of 3 | `Test Files 1 failed, 48 passed (49)`, `Tests 1 failed, 625 passed, 9 expected fail (635)` |
| API, part 3 of 3 | `Test Files 49 passed (49)`, `Tests 677 passed (677)` |
| API, the feedback file alone | `Test Files 1 passed (1)`, `Tests 19 passed (19)` |
| API modules: takes, ask, seen, advisory, consents, editorial, freshness | 36 files, 383 tests passed |
| API, WhatsApp | `Test Files 10 passed (10)`, `Tests 82 passed (82)` |
| Database (pgTAP), all | `Files=71, Tests=5693`, `Result: PASS` |
| Admin, unit | `Test Files 17 passed (17)`, `Tests 161 passed (161)` |
| Admin, database | `Test Files 9 passed (9)`, `Tests 240 passed (240)` |
| Web, all | `Test Files 160 passed (160)`, `Tests 2502 passed (2502)` |
| Phone, all | `Test Files 1 failed, 135 passed (136)`, `Tests 1 failed, 2118 passed, 2 skipped (2121)` |
| Type check: contracts, API, admin, web, phone | no errors |
| Lint: the same five | no errors |
| Web first-screen check | `63 measured, 0 over 300.0 KB; biggest /me at 300.0 KB` |
| My own checks, not kept: the event page's other addresses, web and phone | no picture offered on any |
| With the event page put back on the list for a moment | the feedback tests fail, as they should: 2 on web, 2 on phone, 1 in the API |

About the two failures. Both failed the same way on `main` alone:

- `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Failed twice out of twice on `main`. I did not find the cause.
- The phone's `src/ui/__tests__/screens.test.tsx`, "Ask (answer)". The last check saw it too.

One more test in the first file, "voting is asked to close at the start", failed 2 times in 8 runs on the merged copy and 0 in 7 on `main`. It is not pt5: the test reads the clock twice, so the closing time can land a millisecond after the start and be refused. pt5 changes nothing in plans.

## For the merge session

- **The database step now sorts before two that are already on `main`.** pt5's is `20261224020300`; `main` has `...020500` and `...020600`. This is safe: I applied it last on a database built from `main`, and the result matched one built in name order. Running it twice gave no error. `infra/staging/deploy.sh` applies any file it has not recorded, so it will pick this one up. The Supabase tool's own push would refuse it as out of order.
- No other branch uses that number, apart from pt5's own.

## Found on `main`, not from pt5

`services/whatsapp` does not build: `evals/people-cases.ts` is outside the folder its build allows. pt5 changes no file in `services`.

## Not checked

- A real phone, and a signed-in visit in a browser.
- The Kiswahili words in the tester notice. They need a fluent reader, and all the notice words wait for Nilay and the advocate.
