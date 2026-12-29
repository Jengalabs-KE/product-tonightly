# pxjoin4-test: a phone test that was red now and then

Status: finished
Ran as: the model class and the effort (medium) that the brief set. No helpers.
Start: `acbd9c0e1`. Not merged, no pull request.

## Cause

The test was at fault, not the app.

"says when the answer could not be saved, and the question still waits" waited for the line that says so, then tapped again. The line and the free button are drawn together. The button's press handler is told just after the drawing, not with it. The test could tap in between: the button looked free and the tap did nothing.

Shown, not only read:

- With React's after-drawing work run 30 ms late (a temporary file, not committed), the test was red 5 of 5 times. It was the only red one in its file.
- At the second tap the button was drawn as free. 200 ms after the tap nothing had been sent. A third tap went through.

**Could a person on a phone meet it?** No, by reading the installed libraries (not tried on a phone). On iOS and Android the press handler is set within the drawing itself, so there is no gap. The app's web preview build sets it one turn later. No person can tap inside that, and such a tap would only be ignored once: nothing sent, nothing lost.

## The mend

The answer now comes in inside `act`, which finishes the drawing and what follows it before the test goes on. No wait for a time. No expectation changed, added or taken out.

Second taps on the same button, all mended:

| File | Test | The button |
| --- | --- | --- |
| `me/__tests__/tillyStaysOpen.test.tsx` | says when the answer could not be saved, and the question still waits | Allow |
| the same | takes no answer while a withdrawal is on its way | Allow |
| `me/__tests__/screens.test.tsx` | a photo that was cleared before posting is the one marked | Post |
| the same | Spending and travel shows what the account holds | Save |
| the same | Spending and travel keeps an amount and an area it has no chip for | Save |
| `me/__tests__/pb6.test.tsx` | location off says distances stop | the location switch |

The `features/ask` tests have no case of it: none went red under either forced delay.

## Two additions, asked for by the orchestrator during the work

- **One app line changed**, against "test only" in the first brief: `apps/mobile/src/features/onboarding/terms.ts`, `if (current()) setAsking(userId, true);` (check of pxjoin4, finding 1). Test in `termsAsk.test.tsx`: red without the line (1 failed, 31 passed), green with it.
- **Finding 2, test only:** a "nothing found" answer cut short, in `services/agents/test/finder.test.ts`. Red with `if (!cut)` taken out (1 failed, 26 passed).

Each is a commit of its own. The check report is in `.review/pxjoin4-r2.md`, with the rows for findings 3, 4 and 5.

## Tests run

Forced delay, after the mend: `tillyStaysOpen` 12 passed, 5 of 5 times. The mended second taps are green under both forced delays (React's later work run late; a freed button's handler told late).

200 runs of `tillyStaysOpen.test.tsx`, while `screens.test.tsx` and `tillyLate.test.tsx` ran again and again beside it (commit `1e7e7b924`):

    runs 200, each "Tests  12 passed (12)", 0 red
    beside it: screens 152 runs, each 71 passed; tillyLate 172 runs, each 24 passed

The app's own line taken out, each mended test red (all 1 failed):

| Test | Taken out |
| --- | --- |
| could not be saved | the line that says it was not saved |
| takes no answer | the buttons being busy during a withdrawal |
| cleared photo | marking the cleared photo |
| shows what the account holds | "Saved." |
| keeps an amount and an area | the line that says the save failed |
| location off | "Not now" closing the question |

The whole phone app, once, nothing beside it, on the final code:

    Test Files  194 passed (194)
         Tests  3085 passed | 2 skipped (3087)

Other:

    services/agents, finder.test.ts    Tests  27 passed (27)
    types: phone, agents               exit 0
    lint: the changed code files       exit 0

Not run: web, API, contracts, database tests (nothing of theirs changed).

## Done when

- The cause is shown: yes.
- The mend is proven: yes.
- The whole phone app has 0 failed: yes.
- The counts are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- Seven other phone tests make a **first** tap the moment a button is drawn as free: six in `screens.test.tsx` ("Take composer") and one in `takenBack.test.tsx`. They went red under a forced delay. They are not the second tap of the brief, so they are not mended. A row in `docs/OPEN-ITEMS.md`.
- With React's later work run late, a few more tests went red with no such tap (in `goneFromScreen`, `reskin` and one in `screens`). That delay is harsher than a busy machine. Not looked into.
- The forced delays are not in the repository.

## What is left

- Landing. The branch name is the one this work was given; see the branch rule in `CLAUDE.md`.
- The rows named above.
