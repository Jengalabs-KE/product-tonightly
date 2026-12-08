Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium

## What I did
The API now serves `POST /admin/actions/{name}` for the 8 collection actions, as the signed-in staff member (code commit 620cb798).
It is closed until `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY` are set. Nothing is deployed.
**This alone does not put collections on staging: the console cannot yet be pointed at staging (see "What is left or risky").**

## Findings table
| Finding | Change | Test |
| --- | --- | --- |
| 1 [major] no actions route in `apps/api`, so Publish fails on a deployed server | New module `apps/api/src/modules/admin/`, mounted in `app.ts`. The console's collection call also sends the staff gateway header when it has one, because a production API refuses without it | `apps/api/test/contract/admin-actions.test.ts`, `apps/api/test/admin/route.test.ts`, `apps/api/test/admin/parity.test.ts`, `apps/admin/test/collections/api-route.unit.test.ts` |

Findings 2 to 7: not touched.

## How the route checks a caller
1. Closed (503 `unavailable`) while either setting is empty.
2. `x-staff-gateway` must match when `STAFF_GATEWAY_SECRET` is set, as on other staff routes.
3. The console signs staff in with the auth server, not with the API. So the API asks that server (`GET /auth/v1/user`) whose token it is. The app's own tokens, including the staging seeded sign-in, are refused by their issuer.
4. Active account with a staff role in the API's database; `aal2` unless `TONIGHTLY_ENV` is `local` or `test`.
5. Action from a fixed table, the role it needs, input checked. Then one transaction as `service_role`; the database checks the role again.
6. Only sentences our own database functions raise reach the caller. Other database errors get a plain message.

## Files changed
- apps/api/src/modules/admin/{index,auth,contract}.ts (new)
- apps/api/src/app.ts, apps/api/.env.example
- apps/admin/src/collections/run.ts, apps/admin/src/server/env.ts
- infra/staging/compose.yaml, staging.env.example, test-staging.sh
- docs/ops/STAGING.md (new section "Staff actions")
- apps/api/test/admin/{route.test,parity.test,fake-auth}.ts, apps/api/test/contract/admin-actions.test.ts, apps/admin/test/collections/api-route.unit.test.ts
- .handover/ps14-fix1.md

## Wiring files touched
apps/api/src/app.ts, apps/api/.env.example, infra/staging/compose.yaml, infra/staging/staging.env.example

## Tests run and result
Through the heavy gate, on a database of my own (`tonightly_ps14fix1`, built from 66 migrations, dropped afterwards).
- `tsc --noEmit` in apps/api and apps/admin: pass (exit 0)
- `eslint .` in apps/api and apps/admin: pass (exit 0)
- `vitest run test/admin test/contract/admin-actions.test.ts test/route-table.test.ts test/coverage.test.ts test/contract/collections-feed.test.ts` (apps/api): pass
  `Test Files  6 passed (6)` / `Tests  53 passed (53)`
- `vitest run -c test/collections/vitest.config.ts` (apps/admin, unit and db): pass
  `Test Files  6 passed (6)` / `Tests  91 passed (91)`
- `node scripts/build.mjs` (apps/api): pass
- `bash infra/staging/test-staging.sh`: pass (every line `ok`, including the three new ps14 checks). Run without `--build`.

## Self-check against the brief
- Publish through the route shows in the feed: `admin-actions.test.ts` "defines, starts, fills and publishes" (places) and "does the same for events".
- No token, bad token, expired token, consumer-app user, staff without the role refused, nothing changes: one case each in `admin-actions.test.ts` "refused, and nothing changes"; each compares collections, rules and admin audit rows before and after. Also covered without a database in `route.test.ts`.
- Missing second factor refused: "no second factor on staging" and "no second factor outside local and test runs".
- Unknown action and bad input are `invalid`: "an unknown action and bad input", and `route.test.ts`.
- Route closed with the config unset: "the route is closed on an app started without the settings" and "while the settings are empty".
- Console's request and route's answer match: `api-route.unit.test.ts` runs the console's own `runCollectionAction` against the real route and parses the answer with the console's `adminResponse`.
- No file outside the list: `git diff --stat 6fb8364e` shows the 16 code, test and doc files above (plus this hand-over).
- Hand-over says finished: committed. Not pushed, as the session rules at the top of the brief say.

## Known limits
- No test against a real auth server. The tests use a stand-in for `GET /auth/v1/user`.
- The second-factor rule depends on `TONIGHTLY_ENV`. An API started without it counts as local and does not ask for `aal2` (staging's compose file sets it).
- The API holds its own copy of the collection contract (the console does not depend on the shared contracts package). `parity.test.ts` fails if they drift.
- The console's server shares one address, so all its calls count against one limit of 2000 an hour.

## What is left or risky
- **Nothing is deployed.**
- **The console cannot yet work against staging.** It reads its screens through the Supabase stack's REST API, which serves the main local database, not `tonightly_staging` (a known staging limit; `apps/admin/src/collections/data.ts` reads that way). It needs a REST and auth service on the staging database, or console reads through our API. This needs its own part before the 12 collections can be built on staging by hand in the console.
- Steps and names for the person who deploys (full text in `docs/ops/STAGING.md`, "Staff actions"):
  - API: `ADMIN_AUTH_URL`, `ADMIN_AUTH_ANON_KEY` (and `STAFF_GATEWAY_SECRET`, empty on staging).
  - Console: `ADMIN_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY`, `STAFF_GATEWAY_SECRET` (only if the API has one), `ADMIN_GATEWAY_HEADER`, `ADMIN_REQUIRE_MFA`.
  - Turn on TOTP on the auth server; make the staff account; add its ID to `auth.users`, `public.users` and `public.staff_roles` in the staging database; deploy.
- Outside my file list: `apps/admin/.env.example` should gain these two lines:
  `# The API's staff gateway secret, if it has one (required in production). Server only.` and `STAFF_GATEWAY_SECRET=`
- Other console actions are not served and answer `invalid` "Unknown action.": queue.take, queue.release, queue.decide, queue.spotCheck, place.edit, listing.status, merge.create, merge.undo, event.edit, series.save, claim.decide, report.decide, report.appeal, takedown.targets, takedown.act, takedown.replySent, pause.set, pause.lift, booking.resolve, budget.cap, source.update, source.purge, optout.add, switch.set, staff.set. The trending screen's actions are not served either.
- When those are added: `apps/admin/src/server/api/index.ts` does not send `x-staff-gateway` yet.

## Founder said
nothing
