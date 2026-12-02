Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: The night and Square up screens now call the real routes through the shared typed client (`getNight`, `nightHere`, `nightHomeSafe`, and the five Square up routes), with loading, empty, offline and error states and a retry on each failure.
Added the extras: leave now from a trip time the person picks, We're here, who is here and home safe on the card, copy-number and copy-amount buttons, and the organiser seeing "I paid" ticks.
Removed the STK Push sandbox so nothing in the folder can start a payment; a test reads the source and the route table to check it.
Files changed (all under apps/mobile/src/features/night, plus this file):
- new: data/liveSquareUp.ts, data/useNightMarks.ts, logic/leave.ts, __tests__/fakeNightApi.ts, __tests__/wired.test.ts, __tests__/noPayments.test.ts
- removed: data/stk.ts
- changed: data/ports.tsx (live port by default, one shared instance per client, error and 15 s read), data/squareUp.ts (organiser's number only, `settled`, names), data/homeSafeTell.ts (route call instead of a chat post; first retry after one minute), data/store.ts (trip time), data/device.ts (clipboard when the build has it), logic/homeSafe.ts, logic/split.ts, screens/Night.tsx, screens/SquareUp.tsx, screens/HomeSafe.tsx, README.md, __tests__/screens.test.tsx, __tests__/data.test.ts, __tests__/logic.test.ts
Tests run and result (cloud container, Linux):
- pnpm install --frozen-lockfile: pass (lockfile unchanged; esbuild/sharp build scripts are ignored, as on main). I built the workspace packages the app imports (analytics, fixtures, geo, huddle-engine, ranking) with their own `build` scripts first, because `turbo` cannot start child processes here (Exec format error).
- pnpm --filter @tonightly/mobile typecheck: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- pnpm --filter @tonightly/mobile lint: pass (`eslint .`, no output after the command line)
- pnpm --filter @tonightly/mobile test: pass, `Test Files 24 passed (24)`, `Tests 421 passed (421)`. The night folder alone: 5 files, 100 tests (before: 3 files, 70 tests).
- Base failures: none seen.
Self-check against the brief:
- "The night card shows the plan from the real route, and the offline card shows it with no network (test)": screens.test.tsx "shows where, when, who and the booking code…" and "shows the plan from the plan routes and who is here and home safe from getNight" run the card through the typed client; the fake validates every answer against packages/contracts. "opens in flight mode from the copy saved on this phone" and "the saved card opens with no network and asks the night routes nothing" cover offline (the second one checks no night call is made).
- "Leave now shows at the right time for the travel time given (test with a set clock)": screens.test.tsx describe "leave now, from the trip time" (45 min default, Leave now at the leave time, 20 and 90 minute trips, picking a trip time and keeping it, nothing before two hours or after the start) and wired.test.ts "leave now: the clock and the trip time", all with an injected clock.
- "Directions and ride buttons open the right deep link with the venue's place, never a paid API (test)": screens.test.tsx "open the venue's own place in the map and ride apps as plain links, and call no paid service" checks the five exact links (coordinates in Google, Apple and Uber; Bolt and Little open the app); noPayments.test.ts checks the routes the folder calls.
- "We're here and the home-safe check send their route call once, and a failed call shows the error state and can be retried (test)": "is not offered until the night is close, then sends its route call once even on a double tap", "a failed call shows the error and the same button tries again", "with no connection says so…", and for home safe "'I'm home' with no connection is kept…", "a failed 'I'm home' shows the error and 'Try again now' sends it, once", "…'I'm home' tells the crew with one route call and words only".
- "Square up splits evenly and by item, rounding so the shares add up to the bill exactly (test)": wired.test.ts "Square up: rounding" (every awkward bill from KSh 1 to 12,345.67, 1 to 9 people, four tip choices: the shares add up to the bill rounded up plus the tip, and nobody is more than a shilling from anyone else; by item; custom) and screens.test.tsx "splits by item and the shares add up to the bill exactly" (through the screen and the route). Note: "exactly" means the bill rounded up to the whole shilling plus the tip, as B23 does; shares are whole shillings, so a bill with cents cannot add up to the cents.
- "An 'I paid' tick shows to the organiser, and nothing in this folder starts a payment (test)": screens.test.tsx "the person who paid sends one create call… and sees a payer's I paid tick" (Wanjiru's tick shows on the organiser's screen without a tap; still owed until the organiser confirms) and "a payer sees the amount… I've paid sends one call that the organiser then sees"; noPayments.test.ts reads the source and route table (no STK, card, PIN, till or payment route).
- "Your tests cover each line above (names in the hand-over)": the names are the ones quoted above.
- "The hand-over says Status: finished and is pushed": this file, on branch claude/plnight-mobile-a1-vp40bj.
Known limits:
- The browser walk (`e2e/walk.mjs`, real API on a Docker database) and the Maestro flow were not run: no Docker or simulator here. Screens are tested in the app's jsdom/react-native-web test setup against a fake that checks every request and answer against packages/contracts, not against the real API server.
- The organiser sees a payer's tick within 15 seconds (it reads again on that timer and when the screen opens); there is no push.
- Trip time is the person's own choice (10 to 90 minutes), because Plansy tracks no location and the contract has no travel time. The server's leave-now push still goes 45 minutes before and does not know it.
- Copy works directly on the web preview; on a phone it uses `expo-clipboard` if the build has it, else the share sheet (which has Copy). `expo-clipboard` is not in `apps/mobile/package.json` and I may not change it.
- "I'm home" no longer posts "I'm home safe." in the plan chat: the route records it and the card shows "Home safe: names". Anyone not looking at the night card does not get a chat line.
- Every new fixture is made-up (packages/fixtures people, +254000… numbers).
What is left or risky:
- Sign-out must call `forgetNightData` (outside this folder; unchanged request to B12). It now also clears trip times.
- "Did you go?" (`nightWent`) is not used yet.
- Run `e2e/maestro/f07-the-night.yaml` and the browser walk on the Mac/server once.
- Add `expo-clipboard` (and `expo-file-system`, `expo-sharing`) to `apps/mobile/package.json` so copy and the calendar file work on a phone.
- Square up had a phone-only stand-in (`localSquareUps`); it is kept only as a test double and could be deleted with its tests.
- A decision for Nilay: the server could also send the leave-now push from the person's trip time; that needs a contract field (not in this part).

## Founder said
nothing
