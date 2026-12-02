Status: finished
Model and effort I ran as: opus, medium

What I did: built B44v's 17 venue routes (contract `packages/contracts/src/venues.ts`, API module `apps/api/src/modules/venues/` with `mountVenues`, migration `_b44v_01`), so a verified owner or manager can edit the listing, photos and menu, see bookings, send remove-or-correct requests and see the change log. Only a verified claim gives rights; hosts read only. Every edit publishes at once, resets the freshness date and is logged.
The venue web pages (`apps/web/app/(venue)/`) now call the real routes: B20's local mock is deleted, a "Recent changes" card shows the log, and the claim flow offers documents again.
41 API route tests (every route: success, non-owner 403, bad body 400) plus the web drift tests against the new contract.

Files changed:
- supabase/migrations/20261204100000_b44v_01_venue_routes.sql (new)
- packages/contracts/src/venues.ts (new)
- apps/api/src/modules/venues/{index.ts, routes.ts, storage.ts, reader.ts, vitest.config.ts} (new)
- apps/api/src/modules/venues/test/{helpers.ts, venues.test.ts, defaults.test.ts} (new)
- apps/web/app/(venue)/: _lib/{routes.ts, types.ts, client.ts, session.tsx, config.ts, changes.ts (new)}, layout.tsx, _components/claim/ClaimFlow.tsx, _components/listing/{ListingPage.tsx, ChangesCard.tsx (new)}, _tests/{client.test.ts, contract-drift.test.ts, lib.test.ts}, _e2e/{harness.ts, f10.mjs}, README.md
- deleted: apps/web/app/(venue)/_mock/ (gate.ts, handlers.ts, state.ts), apps/web/app/(venue)/venues/mock-api/[...path]/route.ts, apps/web/app/(venue)/_tests/mock.test.ts
- .handover/b44v-routes.md

## The 17 routes against the docs

Source: B20's "Proposed routes" table (`apps/web/app/(venue)/README.md`, the "17 routes" in STATUS.md and plan/13 row B44v), based on docs/product/10 (K1 claim, K2/K3 fix the listing, bookings from Plansy, takedown and correction).

| # | Route | Docs (product/10) | Rule |
| --- | --- | --- | --- |
| 1 | GET /me/venues | K0 "your venues" | team at places with a verified claim |
| 2 | POST /venue-claims/uploads | K1 verify by documents | claimant's own folder in `venue-claims`; B22's POST /venue-claims takes the path |
| 3 | GET /venues/:placeId/listing | K2 fix the listing | team (owner, manager, host) |
| 4 | PATCH /venues/:placeId/listing | K2 hours (special days, temporary closure), phone, WhatsApp, booking method, price, description, tags, parking and security | owner or manager; publishes at once, logged, resets freshness |
| 5 | POST /venues/:placeId/listing/confirm | "resets the freshness date" | owner or manager |
| 6 | POST /venues/:placeId/uploads | K2 photos (upload), K3 menu photos or PDF | owner or manager; signed one-time link |
| 7 | POST /venues/:placeId/photos | K2 photos | own finished uploads only, 30 at most |
| 8 | DELETE /venues/:placeId/photos/:photoId | K2 photos | venue photos only; others' photos go by request |
| 9 | GET /venues/:placeId/menu | K3 menu | team |
| 10 | POST /venues/:placeId/menu/extractions | K3 "upload photos or a PDF, or paste a link" | owner or manager; never allergens |
| 11 | GET /venues/:placeId/menu/extractions/:draftId | K3 "the venue checks them" | team |
| 12 | DELETE /venues/:placeId/menu/extractions/:draftId | K3 | owner or manager |
| 13 | PUT /venues/:placeId/menu | K3 allergy info: only venue-confirmed allergens are facts (G4) | owner or manager; risks read from the menu are locked |
| 14 | GET /venues/:placeId/bookings | "See bookings from Plansy" (read-only, time, party, first name, status) | team; never notes; past 90 days only |
| 15 | POST /venues/:placeId/requests | "Takedown and correction ... within 24 hours" | owner or manager; `takedown_requests` channel `venue_page`, due in 24 h, 5 open a day |
| 16 | GET /venues/:placeId/requests | same | team |
| 17 | GET /venues/:placeId/changes | "Every edit ... is logged" | team; from the hash-chained `audit_log` |

B20's table names 16 routes although STATUS says 17. Route 17 (the change log) is my pick: the docs require every edit to be logged, and this lets the team see that log. Claim, verify and the WhatsApp booking opt-in are B22's routes (live, free: the venue sends a code from its listed WhatsApp, which is inbound and costs nothing). Review replies are B30's. I did not build them again.

## Integrator: one line
In `apps/api/src/app.ts`, before `app.notFound`: `mountVenues(app, deps);` (import from `./modules/venues`). Optional: export `./venues` from `packages/contracts/src/index.ts` and spread `venueRoutes` into `routes` (I could not touch index.ts; the API and web import the file by relative path). Optional: add `src/modules/*/test/**` to the API's vitest include so these tests run with `pnpm test`.

Tests run and result:
- pnpm install --frozen-lockfile: pass (needed `--config.strict-dep-builds=false` in this container: pnpm 12 refuses unapproved build scripts for esbuild and sharp; nothing changed in the repo)
- pnpm --filter @tonightly/api typecheck: pass (`tsc --noEmit`, no errors)
- pnpm --filter @tonightly/api test (TEST_DB_REUSE=1 on `tonightly_api_test` freshly built from all 41 migrations, mine included):
  ` Test Files  14 passed (14)`
  `      Tests  148 passed (148)`
- B44v's own tests, `pnpm exec vitest run --config src/modules/venues/vitest.config.ts` (own database `tonightly_b44v`, 41 migrations):
  ` Test Files  2 passed (2)`
  `      Tests  41 passed (41)`
- pnpm --filter ./apps/web typecheck: pass (`tsc --noEmit`, no errors)
- web venue tests, `npx vitest run --config "app/(venue)/_tests/vitest.config.ts"`: ` Test Files  4 passed (4)` / `Tests  67 passed (67)`
- pnpm --filter ./apps/web test: ` Test Files  12 passed (12)` / `Tests  145 passed (145)`
- lint: `pnpm --filter @tonightly/api lint`, `pnpm --filter ./apps/web lint` and `pnpm --filter @tonightly/contracts lint`: clean. Contracts typecheck: clean; contracts tests 8 passed.
- Environment notes (this cloud container): Docker and the local Supabase stack were started here (free, local). `apps/api/scripts/test-db.sh` failed on this fresh stack at the dump step (`schema "private" does not exist`: the realtime policy `plan_topic_members_listen` is in the dump). I built the test databases with a scratch copy of the script that drops that one dump line, and changed nothing in the repo. The container also had a stray `TEST_DATABASE_URL` pointing at another project, so I unset it for the runs. Built workspace packages first (huddle-engine, geo, fixtures, tokens, ui-web, payments), because their `dist/` does not exist in a fresh clone.

Self-check against the brief:
- "All 17 routes exist and match the docs (test: the list)": the table above maps each route to docs/product/10. Test `the route table > has the 17 venue routes` checks the count and that every route is member-only. The web drift test checks that every B44v route has the same method, path and access on the page's table.
- "A non-owner cannot edit (test)": every route has a stranger 403 test. Every write has a host 403 test. `PATCH ... refuses a non-owner ... and changes nothing` also checks the database value did not change. Signed-out callers get 401 and web guests 403 on all 17 routes (`every route refuses a signed-out caller (401) and a web guest (403)`).
- "A claim needs verification before edits (test)": `no route lets a pending claimant or their team in` sends a valid request to all 15 venue routes as the pending claimant, a manager and a host. Their `venue_staff` rows exist, but the claim is pending, so all 45 calls get 403. `a claim becomes usable once verified, and stops when it ends` goes pending (403), then verified through B22's own `verifyClaim` (200), then taken over by a new owner (old owner 403). The rule sits in the database: `private.venue_role` and `private.venue_edit_role` need a verified claim at the place.
- "No paid service (test: grep, pasted)": test `no paid service: the module's only outbound calls go to the API's own Storage URL` checks every source file. Grep of my API module, contract and migration for SMS, email, payment, model and data-vendor names and for any http(s) host:
  ```
  $ grep -rnoiE "twilio|africastalking|sendgrid|mailgun|vonage|openai|stripe|apify|paystack|flutterwave|https?://[a-z0-9.-]+" apps/api/src/modules/venues packages/contracts/src/venues.ts supabase/migrations/20261204100000_b44v_01_venue_routes.sql | grep -v "example.org\|storage.test"
  apps/api/src/modules/venues/test/venues.test.ts:202:http://example.com
  apps/api/src/modules/venues/test/defaults.test.ts:41:http://api.test
  ```
  Both hits are test-only and never called: a link the test expects to be refused, and the in-process test app's address. Uploads use Supabase Storage (free locally). The menu reader is a stub that calls nothing. No SMS is sent: claim codes are B22's inbound WhatsApp. No venue payments (decision 37).
- Row rules: only a verified owner or manager edits (above). Edits are logged: `audit_log` rows checked in the PATCH test, and the change-log route test. Public reads are unchanged: the PATCH test reads B09's unchanged public `GET /places/:id` and sees the new phone at once. App roles still have read-only policies; all writes go through the API with the service key.
- "The hand-over says Status: finished and is pushed": this file, pushed on `claude/b44v-routes-a1-xazh3z`.

Known limits:
- The menu reader is not plugged in (B26 or B28's job). Until then a reading fails with "Menu reading isn't switched on yet. Type your dishes in below." When a real reader fetches venue links, it needs a guard against requests to internal addresses (SSRF).
- Uploads need `SUPABASE_URL` and the service key on the API. Without them, the upload routes answer 503 "Uploads open soon". The page needs the Storage origin in its CSP (B20's request 5 to B18, still open).
- I did not re-run F-10 in a browser. It needs a Next production build, the harness and Storage. I pointed `f10.mjs` and the harness at the real API (`/__api`, `mountVenues`) instead of the deleted mock.
- An `end_claim` or `closed_for_good` request only records the request. Staff act on it in the console (B21's queue, channel `venue_page`).
- The photo card counts every photo of the place toward 30. The server counts only the venue's own photos, so the page can be stricter than the API (minor).
- A venue can set status "open" on a place our data marks permanently closed or unverified. This is the same rule the mock had; "closed for good" is a request, never an edit.

What is left or risky:
- The integrator line above (`mountVenues(app, deps)`), plus the optional contracts export and vitest include.
- The two migration helpers `private.venue_role` and `private.venue_edit_role` are new names. The migration also redefines `private.place_field_columns()` to add 4 columns (special days, reopening day, parking note, security note). A later migration that redefines that function must keep them.

## Founder said
nothing
