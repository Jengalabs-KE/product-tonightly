# pwfix-venueterms: venue terms are still a draft, so nobody can accept them

Status: finished

Model and effort: as the brief set them (effort medium).

## What changed
- One switch: `VENUE_TERMS.final` in `packages/contracts/src/listings.ts` (now `false`). Set it to `true` when the terms are final; the line lives beside it (`VENUE_TERMS_NOT_FINAL`).
- Server refuses both ways in with 409 and "Our venue terms are not final yet; we will write to you": `POST /venue-claims` and `POST /places/:placeId/claim-requests`. Nothing is filed.
- Web `/venues/terms`: a "Draft." notice with the line.
- Web claim flow, terms step: the line in place of the tick box and the button. A half-done claim saved in the browser comes back to this step.
- Web "Claim this page" and the phone's claim sheet: the line, the link to the terms, no tick box and no send button.
- No legal words written beyond the line and "Draft."; no blank filled; `docs/legal/` untouched.

## What depends on acceptance
Waits:
- New venue claims from the app and web. So no new venue owner gets a venue page, replies to Takes as the venue, or turns on booking requests.
- The browser runs `apps/web/src/consumer/e2e/specs/f03-report-claim.spec.ts` (claim part) and `apps/web/app/(venue)/_e2e/f10.mjs` press the accept box. They will fail at that step until the switch is on. Not run, not changed.

Keeps working (not changed):
- Venues already claimed: their page, Takes, replies and booking requests.
- Claims already waiting: a new WhatsApp code, the code from the venue's number, the staff decision, withdraw. These people accepted the draft earlier.
- Turning booking requests on (`PUT /venues/:placeId/whatsapp`). It asks its own opt-in question, not the terms, and only a verified owner or manager reaches it. It still notes "VT-1" in its evidence line.
- The landing site's venue form (it asks for no acceptance) and report a problem / takedown.

## Tests
The server test (`apps/api/src/modules/whatsapp/test/venue-terms.test.ts`) failed first: `expected 201 to be 409`, `Tests  2 failed (2)`.

The older claim-flow tests now open the switch at the top of the file, so they still test the flows.

- API, whatsapp config (venue-terms, routes, review-fixes, order-and-crash, plan-flow): `Test Files  5 passed (5)`, `Tests  48 passed (48)`
- API `test/contract/listings.test.ts`: `Test Files  1 passed (1)`, `Tests  30 passed (30)`
- Web (`(venue)/_tests`, `src/legal-links.test.tsx`, `(consumer)/places`): `Test Files  16 passed (16)`, `Tests  124 passed (124)`
- Mobile `reportClaim.test.tsx`: `Test Files  1 passed (1)`, `Tests  14 passed (14)`
- Contracts `test/listings.test.ts`: `Test Files  1 passed (1)`, `Tests  11 passed (11)`
- Type checks contracts, api, web, mobile: clean. Lint on changed files: clean.
- Web first-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`

The full suite was not run (the brief's rule). Database tests ran on a local database in this session.

## Done when
- Draft shown on the terms page: yes.
- Accept step closed on the page: yes (web claim, web place page, phone). On the server: yes (both routes).
- Exact line, no other legal words, no blank filled: yes.
- One switch in one place: yes.
- Dependents checked and stated: yes, above.
- A test that failed first (server refuses): yes.
- Tests of changed files and neighbours, type checks, first-screen check: yes, above.

## Known limits
- "We will write to you": a refused owner files nothing, so the app keeps no note of who to write to. Someone needs a way to collect that, or the owner must be reached another way.
- The claim flow shows the line at the terms step, after the owner has picked how to prove it. The first screen still says it takes about 10 minutes.
- The phone needs a new build to show the line. An older build still shows the switch; the server refuses and it shows the server's line.
- Not looked at in a real browser or on a real phone; the screens were tested as drawn pages.
- The branch name was given by the session; rename it when it lands, as the repository's rule asks.

## What is left
- Finished terms (advocate), then set the switch to `true`.
- Decide whether to ask owners who accepted the draft to accept the final terms.
