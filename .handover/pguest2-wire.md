Status: finished
Model and effort I ran as: sonnet, high
What I did: Brought in the guest page v2 from `oracle/pguest` (first commit, plain copy of `apps/web/app/(guest)`), then wired it to the real guest routes (`/guest/plans/:linkCode`) with the mock only for local and test. Added the missing states (full plan, too many tries, no API address on a real site, loading, error), made the mock clear the pick on "out", and added unit tests plus a browser flow that runs in staging mode against a stand-in for the real routes.
Files changed:
- Brought in unchanged from `oracle/pguest` (first commit, `git checkout origin/oracle/pguest -- 'apps/web/app/(guest)'`): everything under `apps/web/app/(guest)` that pguest added or changed (README, layout.tsx, `p/[code]/page.tsx`, `guest-api/**`, `_components/guest/**`, `_styles/guest-v2.css`, `_lib/guest/**`, `_tests/guest-*.test.ts`, `_e2e/guest-v2.spec.ts` and the rest).
- Changed by me: `_lib/guest/backend.ts`, `_lib/guest/contract.ts`, `_lib/guest/outcome.ts`, `_lib/guest/mock.ts`, `_tests/guest-wire.test.ts` (new), `p/[code]/loading.tsx` (new), `p/[code]/error.tsx` (new), `_e2e/fake-api.mjs` (new), `_e2e/guest-real.spec.ts` (new), `_e2e/playwright.config.ts`, `.handover/pguest2-wire.md`.

Tests run and result (all in apps/web, after `pnpm install --frozen-lockfile` and `pnpm --filter "@tonightly/web^..." build`):
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/web test`: pass. `Test Files  18 passed (18)`, `Tests  206 passed (206)` (22 of them are the new `guest-wire.test.ts`).
- `pnpm build` (apps/web): pass.
- Playwright `app/(guest)/_e2e` (ports 5186, 5187, 5188; no servers left running after): `36 passed (20.1s)` (the 22 earlier checks plus 14 new, each at 390 and 1440).
- Not run: the API database tests of `oracle/pguest` (not on this branch; cloud has no Docker). `pnpm install` ended with "Ignored build scripts: esbuild, sharp" (pnpm's approval message); nothing needed them.

Self-check against the brief:
- Opening a link shows the plan from the real route (test with a mocked route): unit `guest-wire.test.ts` "asks GET /guest/plans/<code> on the API and gives that card to the page" (page chooses `GuestApp` with the route's card; URL, no token in the URL), "the link card comes from the same route", "sends this browser's token ... in x-guest-token". Browser: `guest-real.spec.ts` "opening a link shows the plan the real route sent, not a mock plan" (and the fake API's call log shows `GET /guest/plans/REALROUTE1`).
- 'I'm in' then Done shows 'Your pick: <place>' (e2e): `guest-real.spec.ts` "I'm in, a name, then Done shows 'Your pick: Test Kitchen One'" (staging mode, mock off; also checks join, vote, name hit the real routes in order, the vote and name carry the token the join returned, the cookie is httpOnly, survives reload). The mock version is `guest-v2.spec.ts` "a guest taps I'm in with no sign-up..." (already expected `you-are-in` and, after Done, 'Your pick: Saffron Yard'; both pass).
- 'I can't make it' shows the out state and clears the pick (test): unit `guest-wire.test.ts` "out shows the out state, no place is picked, and in again keeps no old pick" and "through the page's own route, and the card the page reloads is still clear of a pick"; e2e `guest-real.spec.ts` "I can't make it shows the out state and clears the pick, also after a reload" (and the existing `guest-v2.spec.ts` "can't, then in again on the same place"). The mock did not clear the pick before: fixed in `mock.ts` to match the contract and the real handler.
- A closed plan or a link turned off shows its own state (test each): link off: unit "a link turned off (404 link_gone) shows the expired-link message and no plan"; e2e "a link turned off shows its own message and no plan". Closed (locked): unit "a locked plan (closed) opens the plan page, which shows It's on" and "a vote on a closed plan gets 409 plan_closed"; e2e "a closed (locked) plan shows It's on, with no vote buttons". Called off and ended: "a called-off plan and an ended plan each show their own message". Also: wrong token, outage/malformed card/network error ("can't open this right now"), full plan (unit and e2e), too many tries, loading ("loading shows a calm line...") and error ("a page that breaks while loading shows...").
- The mock is never used when TONIGHTLY_ENV is staging or production (test): unit "TONIGHTLY_ENV=staging|production with GUEST_PLAN_MOCK=1 still calls the API" (the answer is the API's organiser, not the mock's; fetch called once; a mock code gets the API's "link off") and "the mock is on only with the flag and a local or test environment"; e2e: the server on 5188 runs in staging mode with `GUEST_PLAN_MOCK=1` set and `/p/FRIDINNER` (a mock code) shows the "link expired" message, never the mock plan.
- Your tests cover each line above: names are in the lines above.
- The hand-over says `Status: finished` and is pushed.

Known limits:
- The real API routes are not on `main` or on `oracle/plg3g` (its tip is `main`; `git grep "guest/plans"` finds nothing there). They exist only in `oracle/pguest` (`apps/api/src/modules/guests/routes.ts`, `packages/contracts/src/guests.ts`, written by pguest-fix4; their database tests have never run). I did not touch or copy them (outside my file list). The page is wired to those exact paths and shapes, and my browser flow uses a stand-in (`_e2e/fake-api.mjs`) written from the contract, so "works in production" needs the API with those routes deployed and `API_URL` set on the site.
- Until then, an API that answers 404/405/501 with no guest code still makes the page fall back to the old phone-and-code page (`PlanApp`), so the link keeps working. I kept this on purpose and made it loud: the server now logs a warning naming the missing route. If the orchestrator would rather show "can't open this" than the old page on staging/production, that is a one-line change in `p/[code]/page.tsx` (not done: it is a decision).
- On staging/production with no `API_URL` or `NEXT_PUBLIC_API_URL`, the page used to call `http://127.0.0.1:5185`. It now says "can't open this right now" and logs an error instead.
- The real API never sends a card with status `cancelled` or `expired` (it answers 404 `link_gone`), so "called off" and "ended" copy shows only if the API changes; a called-off plan reads "This link has expired" today.
- The README in `(guest)/` still says the page waits for G3's routes; it is outside my file list, so I did not edit it.
- Link card image (`p/[code]/opengraph-image.tsx`) still uses the old preview route; not touched.
- The classic-JSX transform in this project's vitest means `guest-wire.test.ts` sets `globalThis.React` itself; vitest config is outside my list.

What is left or risky:
- Merge and deploy the API guest routes (G3 / `oracle/pguest` api part), run their database tests (`pnpm --filter api test:db`), set `API_URL` on the site, then run `guest-real.spec.ts` against the real API instead of the stand-in.
- README update (outside my list).

## Founder said
nothing
