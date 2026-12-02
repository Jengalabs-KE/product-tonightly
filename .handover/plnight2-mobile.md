Status: finished
Model and effort I ran as: sonnet, high
What I did: `homeSafeTell.ts` now tells the route's own refusals apart from "couldn't reach": 409 = "called-off", 403/404 = "left" (no retry, not marked told); only network errors and other failures (5xx, 429, 401) stay "waiting" and retry. Bolt and Little keep the app makers' home pages, because neither publishes a way to pass a destination (comment in `links.ts`, tests pin it). Brought in the reviewed night feature from `oracle/plnight` first (night paths only, first commit).
Files changed:
- apps/mobile/src/features/night/data/homeSafeTell.ts (new `tellCrewOutcome`, `outcomeOfError`, `refusedText`, `HOME_SAFE_REFUSED_TEXT`, `homeSafeRefusal`; `tellCrew` still returns true/false)
- apps/mobile/src/features/night/logic/links.ts (comment only; no URL changed)
- apps/mobile/src/features/night/__tests__/homesafe-errors.test.ts (new, 10 tests)
- apps/mobile/src/features/night/__tests__/ride-links.test.ts (new, 5 tests)
- .handover/plnight2-mobile.md
- First commit also copied the night feature from oracle/plnight (apps/mobile/src/features/night/**, unchanged by me except the files above).
Tests run and result:
- pnpm install --frozen-lockfile: ok (only "ignored build scripts" notice). To run tests I had to build the workspace packages analytics, fixtures, geo, huddle-engine (`pnpm --filter <pkg> build`; their dist is not in git, nothing committed).
- pnpm --filter @tonightly/mobile test: pass. `Test Files 26 passed (26)`, `Tests 436 passed (436)`
- pnpm --filter @tonightly/mobile typecheck: pass (exit 0)
- pnpm --filter @tonightly/mobile lint: pass (exit 0, no output after `eslint .`)
- My two new files alone: `Test Files 2 passed (2)`, `Tests 15 passed (15)`
Self-check against the brief:
- 409 shows "This plan was called off" and does not retry: `tellCrewOutcome` returns "called-off", text is `HOME_SAFE_REFUSED_TEXT["called-off"]` = "This plan was called off."; tests "409 says the plan was called off, and is not retried" (route called once even after two `retryHomeSafe`) and "the timer never starts for a refused plan" (5 ms timer, 1 call after 60 ms). PARTIAL on screen: see What is left.
- 403 and 404 show "You're no longer on this plan" and do not retry: same, tests "403 / 404 says the person is no longer on the plan, and is not retried" (it.each, route called once).
- A network error still shows "couldn't reach Plansy" and retries: unchanged text in HomeSafe.tsx; tests "a network error is 'waiting' and is tried again", "the timer keeps trying on a network error until it gets through", "server trouble, a busy server and a plain Error are not refusals".
- Bolt and Little links carry the venue's place, or the hand-over says why they cannot: they cannot. I searched (2 Dec): neither Bolt nor Little documents a public link or app scheme that takes a destination (only Uber does). I did not use guessed parameters. Kept the home pages with `fillsDropOff: false`, so the card shows the address; reason in the `links.ts` header comment. Tests: "Bolt and Little open the app maker's home page, with no unpublished parameters", plus Uber and fallback tests.
- Tests cover each line: names above, in homesafe-errors.test.ts and ride-links.test.ts.
- Hand-over says finished and is pushed: yes.
Known limits:
- Refusals are remembered in memory for this run of the app (no change to the saved-state shape, which is outside my files). After a restart the first retry asks the route once more, gets the refusal again, and stops. A tap on the button always asks again (the person may have rejoined).
- Other 4xx (400, 422) still count as "couldn't reach" and retry, as before.
- 409 also covers the route's "plan isn't decided yet" refusal; I mapped all 409 to "called off" as the brief says.
- Bolt and Little: no destination, by design (above). Real-phone check of every link is still the Mac device check.
What is left or risky:
- BLOCKING for the goal as seen on the phone: `apps/mobile/src/features/night/screens/HomeSafe.tsx` is not in my file list, so the screen still shows "couldn't reach Plansy" for a refusal (it calls the yes/no `tellCrew`). It needs a small change: in `imHome` and `tellAgain` call `tellCrewOutcome(...)`, and when `refusedText(outcome)` is not null show it as the note (and skip `homeSafeWaiting`); also its "Your crew hasn't been told yet. We'll keep trying..." line (HomeSafe.tsx ~157) should use `homeSafeRefusal(card.myId, card.planId)` to show the refusal instead. The retry side is already done: `homeSafeWaiting` after a refusal starts no timer. A screen test for it should go in screens.test.tsx.
- Mobile typecheck and tests need the workspace packages built first (fresh clone): analytics, fixtures, geo, huddle-engine.
Blocked on (only if blocked): n/a

## Founder said
nothing
