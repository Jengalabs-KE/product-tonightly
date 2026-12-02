Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high
What I did: Rebuilt the guest plan page (`/p/<code>`) to prototype v2: poster, options with one "I'm in" each, "You're in", who is coming, a light install nudge, the open vote (In / Maybe / Pass), "It's on", and clear messages for a wrong or expired token.
A guest needs no sign-up: the first tap joins them with a browser token (httpOnly cookie, passed on as `x-guest-token`). The guest-token API does not exist yet (G3), so the page runs on a proposed contract, a gated local mock, and falls back to the earlier phone-and-code page when the API has no such routes. Read "What is left or risky" first.
Files changed (all under `apps/web/app/(guest)/`, nothing under `party/`; plus this file):
- New: `_lib/guest/` (contract, outcome, backend, mock, session, http, client, present), `_components/guest/` (GuestApp, Parts, Message, Frame, Logo, Icons), `guest-api/[code]/route.ts`, `guest-api/[code]/[action]/route.ts`, `_styles/guest-v2.css`
- New tests: `_tests/guest-mock.test.ts`, `_tests/guest-backend.test.ts`, `_tests/guest-routes.test.ts`, `_tests/guest-present.test.ts`, `_e2e/guest-v2.spec.ts`, `_e2e/playwright.config.ts`, `_e2e/shoot-v2.mjs`
- New screenshots: `_e2e/shots/v2-*.png` (28)
- Edited: `p/[code]/page.tsx` (new page, falls back to the old `PlanApp`), `layout.tsx` (one CSS import), `README.md` (v2 section on top)
- Not touched: `party/**`, `_components/party/**`, `Shell`, `SignIn`, `LinkGone`, `PlanApp` and the other earlier plan components (still used by the fallback and the party page).
Tests run and result (from apps/web; base: 4 test files failed at import until the workspace packages were built here with `pnpm --filter ... build`, which is environment, not code; none fail now):
- `pnpm install --frozen-lockfile`: pass (only the "ignored build scripts" notice)
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output)
- `pnpm --filter @tonightly/web test`: pass
  ```
  Test Files  17 passed (17)
       Tests  184 passed (184)
  ```
  (139 before; 45 new in `_tests/guest-*.test.ts`)
- `npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off` (phone 390 and desktop 1440, against the mock on port 5186): pass
  ```
  20 passed (12.4s)
  ```
  The pinned Playwright 1.65 browser is not installed on this machine, so I ran it with `PW_CHROMIUM=/opt/pw-browsers/chromium` (an unpinned Chromium 1243). Nothing else needed.
- Manual: a stub API that answers 404 `not_found` to `/guest/...` made the page show the old phone-and-code page (fallback works). Not automated.
- No CI run (rule 11). No `packages/` or API file changed, so I ran no other package's tests.
Self-check against the brief:
- A guest votes In / Maybe / Pass without signing up (test): yes. Playwright "a guest taps I'm in with no sign-up..." (Simple mode, no phone or code field, token is httpOnly), "the open vote: In, Maybe and Pass with no sign-up, saved on each tap", "open vote: say if you are coming...". Vitest `guest-routes.test.ts` "votes In, Maybe and Pass in the open vote, using only the cookie" and "Simple mode: one tap on a place is the RSVP and the pick"; `guest-mock.test.ts` "open vote takes In, Maybe and Pass...".
- A wrong or expired token shows the message and no plan data (test): yes. Playwright "a wrong token shows the message and no plan data" (page source holds none of the plan's names, title is just "Plansy"), "a token that was valid and then stops being valid ends the page without showing the plan" (token swapped mid-session), "an expired or unknown link shows one message". Vitest `guest-routes.test.ts` "a wrong or missing token shows no plan" (wrong, malformed, other plan's token, no cookie, gone link: 401 or 404, no card in the body); `guest-mock.test.ts` "tokens".
- The page matches the prototype screens (screenshots): `_e2e/shots/v2-simple-choose-390-light.png` vs `design/prototype-v2/shots/guest-light.png`; `v2-simple-in-390-light.png` vs `guest-done-light.png`; `v2-simple-choose-1440-light.png` vs `web-guest-light.png`. Also `v2-simple-plan-*`, `v2-open-voted-*`, `v2-its-on-*`, `v2-wrong-token-*`, `v2-expired-*` at 390 and 1440, light and dark. I compared them by eye: same structure, copy, sizes, one filled green tick, tinted "I'm in" buttons, plain "I can't make it". Differences: no place photos (see limits), "Picked" on the chosen row, and the phone version has no fake Safari bar.
- Your own tests cover each line above: yes, names above.
- Extra rules I kept: no friend's name before joining (Playwright "shows the plan to a stranger", `guest-mock.test.ts` "gives a stranger the options and a count..."); names only to a guest who is in; totals in the open vote only after your own vote (GD-10); a guest's In marks them in; the vote is In, Maybe or Pass only; a locked plan takes no votes; one guest per browser; calls from another site are refused; the token never reaches page scripts.
Known limits:
- The guest-token API routes do not exist (see below). The contract, the 5 routes and the card shape are PROPOSED in `_lib/guest/contract.ts` from the G2 function `private.guest_plan_card`, widened with title, area, option details, the winner and per-option counts. G3 must match them or `backend.ts` maps them.
- No place photos until the API sends `photoUrl`: a "No photo yet" tile and the night gradient stand in (the prototype's photos are hotlinked stand-ins, which I did not copy).
- Not on this page yet (no contract routes, not in "Done when"): time slots (shapes B and C), add one place, the Can't button, the re-pick ask, "Get updates on WhatsApp" (waits for WG2's number), the name chip ("Are you Brian?"). Swipe is cut on the guest page by the spec.
- A guest who gives no name joins as "Guest" (G2 needs 1 to 40 characters); the organiser would see "2 guests called Guest" until they add a name.
- First load is about 312 KB on the wire (G5 says under 300 KB); about 70 KB of it is two fonts the root layout loads and this page does not use (outside my folder). The page itself is about 242 KB.
- The WhatsApp link card image (`opengraph-image.tsx`) and its brand text still come from the earlier preview route and say the earlier name; the page title and description use "Plansy".
- The mock keeps state in server memory (guests accumulate while it runs), so "N in so far" in screenshots varies.
What is left or risky:
- **The brief says "works on the real guest-token routes". They do not exist.** `packages/contracts` has none, `oracle/p11schema` is SQL only (the card function is callable by the service key only), and `oracle/p7spec` is docs. My scope forbids touching the API or contracts. So the page's "real" mode is untested against a live API; everything above ran on the mock. With the API as it is today, the page falls back to the earlier phone-and-code page, so nothing breaks. Review should decide whether "finished" is enough or this needs a G3 follow-up; I judged a blocked hand-over would waste a finished page.
- A real G3 API must: return `link_gone` (404) for a bad link, `guest_token_invalid` (401) for a bad token, `plan_closed` (409), hash tokens with `private.guest_token_hash`, and keep the rules in `contract.ts`. The mock is only as faithful as my reading of the G2 migration.
- Rate limiting of the new routes is the API's job; the routes here only cap body size and refuse cross-site calls.
- `layout.tsx` now imports `guest-v2.css` for every guest page; it is scoped to `.pg`, but it adds a `body:has(.pg)` background rule (party pages do not use `.pg`).
Blocked on (only if blocked): not blocked (see the first risk above).

## Founder said
nothing
