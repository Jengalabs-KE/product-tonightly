Status: finished
Model and effort I ran as: fable (Fable 5.2), medium (attempt a4; attempts a1 to a3 ran as sonnet, medium)
What I did: Checked the earlier attempts' fixes for major 1 and major 2 against the review, closed the gaps (below), and ran every test the brief names through the heavy gate: all green.
Gaps a4 closed: (a) the e2e now posts an ANSWER to a locked plan (before, only a join); (b) the mock and the page also follow the API for the name on a decided plan (the API refuses a name change too, so the name field is gone there); (c) the forwarding and API-message tests now live in `guest-backend.test.ts`, as the brief names it, with the "setting but no address" case added; (d) the API's own message is shown only for a 4xx refusal, never for a 5xx outage; (e) the page rule is one function, `takesAnswers` in `_lib/guest/present.ts`, with a unit test.

Fix table:
| Finding | Change | Test |
|---|---|---|
| Major 1: all guests share one rate-limit bucket | API `guestClientIp()` in `apps/api/src/lib/http.ts`: on a path starting `/guest/`, with `config.guestGatewaySecret` set and `x-guest-gateway` equal to it (`safeEqual`), the caller address is `x-guest-client-ip` if `isIP` accepts it; otherwise ignored. `config.ts` reads `GUEST_GATEWAY_SECRET` (not in the required list). Web `siteHeaders()` in `_lib/guest/backend.ts` sends both headers on every guest call (page render and both `guest-api` routes go through `send()`), address = right-most `x-forwarded-for` entry, nothing without the setting or without an address | `apps/api/test/guest-site-ip.test.ts` (5 tests: two addresses give two `ipKey` buckets; wrong secret, no header, no secret configured, non-guest path, bad address: ignored); `_tests/guest-backend.test.ts` "the guest's address for the API's rate limit" (3 tests) |
| Major 2: a decided plan offers buttons the API refuses | One rule, `takesAnswers(card)` = gathering or voting. `GuestApp.tsx` `ItsOn`: on a decided plan no "I'm coming" / "I can't make it" (that button was also the join) and no name field; it shows "Answers are closed." `mock.ts`: join, answer, vote and name answer `closed` (plan_closed) unless open; the RSVP sample plan is `gathering`. `fake-api.mjs`: every change on a closed plan is 409 plan_closed; new test hook `/__lock?code=` | `_tests/guest-present.test.ts` "the page offers in, can't, a join or a name only on an open plan"; `_tests/guest-mock.test.ts` "a guest who joined before the plan was decided gets plan_closed..." (locked, booking, booked) and "a locked plan takes no votes, no in or out and no new guest"; `_tests/guest-routes.test.ts` "a locked plan refuses a new guest"; e2e `guest-real.spec.ts` "a closed (locked) plan shows It's on...", "a join posted to a locked plan...", "a guest who joined before the lock: an answer posted through /guest-api gets the closed message, and the page has no answer buttons"; e2e `guest-v2.spec.ts` "a locked plan shows It's on, with no in/can't or vote buttons" |
| Minor 5: unmapped code shows "That didn't work on our side" | `send()` in `backend.ts` passes on the API's own message for a 4xx with a code the page does not map (409 `conflict`, say); mapped codes, 429 and 5xx keep the page's words | `_tests/guest-backend.test.ts` "a refusal the page has no words for" (2 tests) |
| Minor 6: README says the routes do not exist | "Where the data comes from" rewritten (quoted below) | quote below |
| Minors 3, 4 and low 7 | not touched (not on a line this part changes) | none |

Which guest API: the guest API module is NOT on this branch. It is `apps/api/src/modules/guests` on `main` and `apps/api/src/modules/guest` on `oracle/plg3g`, with the same paths: merge only one. The page, the mock and the stand-in API were checked against main's (`git show origin/main:apps/api/src/modules/guests/routes.ts`: `asGuest` and `joinGuestPlan` refuse with 409 `plan_closed` unless the plan is gathering or voting; a missing or wrong token is 401 before that).

Files changed: apps/api/src/config.ts, apps/api/src/lib/http.ts, apps/api/test/guest-site-ip.test.ts (new), apps/web/app/(guest)/README.md, apps/web/app/(guest)/_components/guest/GuestApp.tsx, apps/web/app/(guest)/_e2e/fake-api.mjs, apps/web/app/(guest)/_e2e/guest-real.spec.ts, apps/web/app/(guest)/_e2e/guest-v2.spec.ts, apps/web/app/(guest)/_lib/guest/backend.ts, apps/web/app/(guest)/_lib/guest/mock.ts, apps/web/app/(guest)/_lib/guest/present.ts, apps/web/app/(guest)/_tests/guest-backend.test.ts, apps/web/app/(guest)/_tests/guest-mock.test.ts, apps/web/app/(guest)/_tests/guest-present.test.ts, apps/web/app/(guest)/_tests/guest-routes.test.ts, .handover/pguest2-fix1.md (new)
Wiring files touched: apps/api/src/lib/http.ts (new `guestClientIp`, `callerIp` takes the secret, `mountRoutes` passes `deps.config.guestGatewaySecret`); apps/api/src/config.ts (`guestGatewaySecret: string | null` from `GUEST_GATEWAY_SECRET`)

Tests run and result (server, this folder, 3 Dec 2026, all heavy ones through bin/heavy):
- `pnpm install --frozen-lockfile --prefer-offline`: installed; ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), the known message.
- `pnpm --filter "@tonightly/web^..." build` and `pnpm --filter "@tonightly/api^..." build` (needed first, the folder had no built packages): pass.
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- `pnpm --filter @tonightly/web test`: pass. `Test Files  18 passed (18)`, `Tests  213 passed (213)`.
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no output). The first run failed only because `@tonightly/huddle-engine` was not built yet; after the build above it is clean.
- `pnpm --filter @tonightly/api exec vitest run test/guest-site-ip.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  5 passed (5)`.
- `pnpm --filter @tonightly/web build`: pass; the route list has `/p/[code]`, `/guest-api/[code]` and `/guest-api/[code]/[action]`.
- Playwright, from apps/web: `playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`: pass. `40 passed (28.9s)`. Run with `GUEST_E2E_PORT=5181 GUEST_E2E_API_PORT=5182 GUEST_E2E_REAL_PORT=5183`, because other sessions' servers were listening on 5186 to 5188 and the config would have reused them (testing their code, not mine). My servers stopped when the run ended.

Self-check against the brief:
- Two guests with different trusted addresses do not share a bucket: `guest-site-ip.test.ts` "callerIp turns two trusted addresses into two rate-limit keys" (two `ipKey` values) passes.
- A forged header without the secret is ignored, and with no secret configured nothing changes: same file, "is ignored without the right secret, with no secret set, or off the guest routes" and "callerIp without the secret still ignores the header" pass.
- The web server forwards the secret and the address when both exist, and neither otherwise: `guest-backend.test.ts`, three tests (both; no setting; setting but no or blank address) pass.
- A decided plan shows no answer buttons and no join form: e2e on the stand-in server and on the mock server (buttons counted as 0, name field absent) and the `takesAnswers` unit test pass. The only join control on that screen was the "I'm coming" button, now absent.
- The mock and the stand-in API refuse answer and join with plan_closed, and the page shows "This plan is locked, so votes are closed.": `guest-mock.test.ts` checks the message word for word; the e2e posts `PUT /guest-api/REALROUTE1/answer` with a real token cookie after the lock and reads 409, code `plan_closed`, that message.
- A 409 or other unmapped code shows the API's own message: `guest-backend.test.ts` "shows the API's own message for a 409 it does not map (conflict)" passes.
- The README no longer says the routes do not exist. New lines: "**Where the data comes from.** The page calls the real guest routes on the API: `GET /guest/plans/<code>`, `POST .../join`, `PUT .../vote`, `PUT .../answer`, `PUT .../name`. They live in the API's guest module (`apps/api/src/modules/guests` on `main`; `modules/guest` on `oracle/plg3g` has the same paths; merge only one). ... This branch does not carry that module; the page was checked against `main`'s." plus one line each on plan_closed, the rate-limit setting, the mock and the fall-back.
- No file outside the list changed: `git diff --stat oracle/pguest2` lists only the 16 files above (16 files changed, 287 insertions, 33 deletions), all on the list.
- Hand-over says finished and is committed: this commit.

Known limits:
- I did not run the new tests against the old code to watch them fail; "fails before" rests on reading: the old page rendered `ComingPanel` on every `ItsOn`, the old `takesPeople` took locked, booking and booked, and the old `callerIp` had no guest path.
- Not run against the real API with a database (the module is not on this branch); checked by reading main's routes.
- Guests behind one real address (one office, one mobile carrier gateway) still share a bucket. The address is the right-most `x-forwarded-for` entry, which is right only when the web host's own proxy appends it; check this on the real host before launch.
- The stored screenshots in `_e2e/shots` were not re-shot; any shot of the locked plan still shows the old buttons.
- A guest who joined, then said nothing more, cannot say "can't make it" on the page after the lock; the page tells them to message the organiser. This follows the API on main (the brief's rule).

What is left or risky:
- Nilay must set `GUEST_GATEWAY_SECRET` (same value) on both the web site and the API before launch. Until then nothing changes and all guests still share one bucket. It is not in the production "required" list, by the brief.
- If `oracle/plg3g`'s guest module is the one merged instead of main's, its rule differs (it takes in or out after the lock): then `takesAnswers`, `mock.ts` `takesPeople` and `fake-api.mjs` need the other rule.
- The e2e config reuses any server already on 5186 to 5188; on the shared server pass the three `GUEST_E2E_*PORT` settings, as above.

## Founder said
- 3 Dec 2026, 17:08 EAT, typed in this session: "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: the brief says "commit, never push" on the server; on these words I tried to push this attempt's own branch, `oracle/pguest2-fix1-a4`, and only that branch (`git push -u origin oracle/pguest2-fix1-a4`, no force). The push did NOT happen: the session's permission check refused it, and I did not go round it. The branch is committed here and not on GitHub; someone with the permission must push it, or allow the push in this session. Nothing else changed: the work was already finished and the hand-over above already written and committed (0ebbc640) before the message came.
