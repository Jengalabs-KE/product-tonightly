Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built the night page (/night/<planId>) and Square up (/night/<planId>/square-up) on the web, on the real plan, night and Square up routes through the shared typed client, with loading, empty, offline and error states, at 390 px and 1440 px.
The organiser, the payers and the calculator (even, by item, custom, tip) all work; the sums are B23's, and an "I've paid" tick is one saved call that the organiser's page picks up within 15 seconds.
Checked in a real browser (Chromium) against an in-memory stand-in for the API: the whole flow at both widths, and a person not in the plan.
Files changed (all under apps/web/app/(consumer)/night/ plus this file):
- routes: [planId]/page.tsx, [planId]/square-up/page.tsx
- _night/: card.ts, links.ts, split.ts, load.ts, parts.tsx, NightView.tsx, NightPage.tsx, SquareUpView.tsx, SquareUpPage.tsx, night.css, b23/money.ts, b23/squareup.ts (verbatim copies of services/payments, see limits)
- _tests/: world.ts (stand-in for the routes, checks every request and answer against packages/contracts), night.test.tsx, squareup.test.tsx
- vitest.config.ts (this folder's own test config, see limits)
Tests run and result (cloud container, Linux):
- pnpm install --frozen-lockfile: dependencies installed; it ends with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts are ignored, as on main). I built the workspace packages the web app imports (ui-web, geo, fixtures, payments) with their own `build` scripts first.
- pnpm --filter @tonightly/web typecheck: pass (`tsc --noEmit`, no errors)
- pnpm --filter @tonightly/web lint: pass (`eslint .`, no output after the command line)
- pnpm --filter @tonightly/web test: pass, `Test Files 13 passed (13)`, `Tests 139 passed (139)`. These are the app's existing tests: its config does not include my folder.
- My tests: pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts": pass, `Test Files 2 passed (2)`, `Tests 66 passed (66)`.
- pnpm --filter @tonightly/web build: pass (`Compiled successfully`, routes ƒ /night/[planId] and ƒ /night/[planId]/square-up).
- Base failures: none seen.
Self-check against the brief:
- "The night page shows the plan from the real route, and a person not in the plan gets no plan data (test)": night.test.tsx "builds the card from the plan, the winning pitch and the place routes", "draws where, when and who, with directions, ride links and Square up as plain links"; "a person who is not in the plan gets no plan data" (the API's 404 gives `no_access`, only getPlan is asked, and neither the answer nor the page holds the title, names, venue or time), "a plan that comes back without the person in it is dropped too", "a plan someone has left (403) is no access as well". In the browser a stranger saw "We can't find that plan" and no venue text on both routes.
- "Square up splits evenly and by item and the shares add up to the bill exactly (test)": squareup.test.tsx "even: KSh 11,680 by four is 2,920 each", "even: every awkward bill from KSh 1 to 12,345.67, 1 to 9 people, four tip choices…" (400+ cases: shares add up to the bill rounded up plus tip, nobody more than a shilling apart), "by item: each person pays for what they had…", "custom: fixed amounts stay fixed…", "the route's own answer adds up: lines sum to the total, for even, custom and by item", "the sums are B23's: the copy matches the original". "Exactly" means the bill rounded up to the whole shilling plus the tip (as B23 and the phone do): shares are whole shillings, so cents cannot add up to the cent.
- "An 'I paid' tick is saved and shown to the organiser (test)": "the payer's tick is one saved call, and the organiser's next read shows it, still owed until they confirm" (the call, its exact body, then the organiser's page shows "Says paid · waiting for you to confirm" and still counts it as owed), "only the person who owes a share can tick it…", "after the tick, the payer sees they are waiting…", "a failed tick says so and the same tap can be tried again". In the browser: a payer ticked, and the organiser's page showed the tick.
- "Each page has loading, empty and error states (test each)": night.test.tsx "loading", "empty: the crew is still deciding…", "offline: no connection is told apart from a broken server", "offline with a saved copy…", "error: a failing server shows a plain message…", "who is here: a failed read says so…", "the place page failing only costs the address…"; squareup.test.tsx "empty: no Square up yet gives the calculator…", "offline and error are told apart…", "a failed share says why…", "the crew message did not post…", "a plan that is not decided has no night and no Square up from the route".
- "Your tests cover each line above (names in the hand-over)": names quoted above. Also covered: phases and leave now at a set time, trip time kept per person and plan, links (directions, Uber, Bolt, Little, tel, WhatsApp, calendar) and "no payment route, no card or PIN field".
- "Directions and ride links are plain links; Square up never moves money and never asks for a card or PIN": "directions and ride links add no money step"; "the setup page asks only for the bill, the people and the organiser's own M-Pesa number" (two input labels exactly); "the folder calls only the plan, night, Square up and chat routes" (reads the source: no STK, Daraja, intent or card code).
- "390 px and 1440 px": checked in Chromium with screenshots at both widths (two columns at 900 px and up, one column below); no sideways scroll at either.
- "The hand-over says Status: finished and is pushed": this file, on claude/plnight-web-a1-gyhrab.
Known limits:
- My tests are not in `pnpm test`: apps/web/vitest.config.ts lists the folders it runs and is outside my files. To include them it needs `"app/[(]consumer[)]/night/**/*.test.{ts,tsx}"` in `include` and `esbuild: { jsx: "automatic" }` (the app's tsconfig has jsx "preserve"). Until then run them with the command above. Please ask whoever owns that file (p6priv, or the Mac merge) to add it.
- The views are tested as server-drawn HTML (no jsdom in apps/web), so clicks are not simulated in unit tests. The taps and the polling were checked in a real browser against the in-memory stand-in, not against the real API server or a database.
- No booking route exists in the contracts, so the web night page cannot show a booking code or "free cancellation until". It says so and points to the venue's own WhatsApp and phone. Bookings made on the phone are not shown here.
- Reminders list, the "How was it?" Take prompt and "Did you go?" are not on the web page (not in this brief's wording; the route `nightWent` is not used).
- The phone's trusted-contact home-safe check with alerts is not on the web. The web has the one tap, "I'm home safe", which sends words only through the night route.
- The offline card is a copy saved in this browser (names, time, venue, venue's public numbers; kept 7 days per person and plan). Sign-out does not clear it (the session code is outside my files): on a shared computer it stays until it expires.
- Copy buttons use the browser's clipboard; if it refuses, the page says so and the number and amount stay on screen to select.
- The B23 maths are two verbatim copies (_night/b23) because `@tonightly/payments` also holds node:crypto code that a browser cannot import. A test fails if they drift from services/payments. Same approach as the phone's copy.
- The kit on oracle/p5kit (ui-web v2) is not merged into this branch, so the pages use the kit that is here (the same one the plan pages use). When v2 lands, the views can switch with small changes.
- The phone's Square up on the same plan posts to the chat in the same words; web and phone can both be used by different people in one plan.
What is left or risky:
- Links to the new routes from the rest of the web app belong to p6priv: the plan page's "Square up" button (apps/web/src/consumer/plan/Decided.tsx) still points to /plans/<id>/square-up, the older calculator that does not use the routes. Change it to /night/<id>/square-up, and link /night/<id> from the plan page and the Plans list. The old src/consumer/plan/SquareUp.tsx and squareup-action.ts can then be deleted.
- "Plans" (`/plans`) is used as the target of the no-access page.
- Run the same walk on the Mac against the real API on a Docker database once.

## Founder said
nothing
