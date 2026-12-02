Status: finished
Model and effort I ran as: opus (claude-opus-5-5), medium

What I did: Mounted everything left in step 1's PENDING_MODULES except WhatsApp: Ask (`mountAsk`), the 5 notification routes, 4 night routes, 5 Square up routes, a signed upload link route for two new private buckets, and "people you planned with". That is 16 new contract routes plus Ask's 6.
The notify drain now runs: `src/server-main.ts` starts the API and a worker that handles only the six `notify.*` jobs, next to `src/worker.ts`.
Added migration `_b42_01` (night table, Square up columns, private `takes` and `avatars` buckets, upload link log) and 19 tests (17 contract tests and 2 route-table tests).

Files changed:
- apps/api/src/app.ts: notify, night, Square up, upload and planned-with handlers in `allHandlers`; `mountAsk(app, deps)`; `extraRouteTables` gets `ask` and `askStream`; `PENDING_MODULES` holds only `whatsapp`, worded "Mounted elsewhere on purpose".
- apps/api/src/server-main.ts (new): the API plus a notify-only worker (`NOTIFY_WORKER=0` turns it off).
- apps/api/src/modules/system/notify.ts (new): the 5 notify handlers, `workerNotifier`, `notifyJobHandlers`. modules/system/uploads.ts (new): `createUploadLink`, the Storage signer. modules/system/routes.ts: re-exports both.
- apps/api/src/modules/night/routes.ts (new), apps/api/src/modules/squareup/routes.ts (new).
- apps/api/src/modules/crews/routes.ts: `plannedWithHandlers`.
- apps/api/src/modules/ask/index.ts: `askStreamRoutes` (the streamed `POST /ask` as a table of one, so the route table lists it).
- apps/api/test/contract/wiring2.test.ts (new, 17 tests), apps/api/test/route-table.test.ts (+2 tests).
- packages/contracts/src/night.ts (new): night, Square up, upload and planned-with shapes and routes. src/routes.ts spreads `notifyRoutes`, `nightRoutes`, `squareUpRoutes`, `uploadRoutes`, `plannedWithRoutes`. src/index.ts exports `notify` and `night`. src/notify.ts: `queued` added to the dry-run result list (the WhatsApp hand-over result; without it a dry run that hands a message to WhatsApp would fail its response check with a 500).
- supabase/migrations/20261204120000_b42_01_night_squareup_storage.sql (new). No existing migration changed.
- .handover/p1wire-wire2.md

Step 1 brought in: `git checkout origin/oracle/p1wire -- apps/api packages/contracts` changed nothing. This branch's base (8182c65) already is origin/oracle/p1wire, so there was no separate "bring in" commit to make.

Tests run and result (cloud container, local Supabase stack from `pnpm db:start`, test database `tonightly_api_test` copied from it with `TEST_DB_FROM_TEMPLATE=1`):
- pnpm install --frozen-lockfile: packages linked; ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved), the same as step 1. Everything below ran.
- base before my change, pnpm --filter @tonightly/api test: pass, `Test Files 16 passed (16)` / `Tests 170 passed (170)`.
- pnpm --filter @tonightly/api typecheck: pass (`tsc --noEmit`, no errors).
- pnpm --filter @tonightly/api test: pass
  ```
   Test Files  17 passed (17)
        Tests  189 passed (189)
     Duration  60.23s
  ```
- pnpm --filter @tonightly/api lint: pass (`eslint .`, exit 0).
- Also: pnpm --filter @tonightly/contracts test `Tests 8 passed (8)`; its typecheck and lint are clean.
- Also: a smoke run of `tsx src/server-main.ts` on port 5181 (stopped by its own timeout): `GET /health` gave `{"ok":true,"database":"ok",...}`, the log showed "notify worker started" and "api listening", and one `notify.drain` job ran to `done`.
- Local set-up notes (no code change): this container sets `TEST_DATABASE_URL` to a server that is not the local stack, so I ran the tests with `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`. The script's own build path (`test-db.sh` without the template flag) fails here with `schema "private" does not exist` while it copies the storage schema. That is a local stack difference, not this change, so I used the template path, which the script offers for CI. On the server the usual `heavy -- pnpm --filter @tonightly/api test` should work as before; I did not run it there.

Self-check against the brief:
- The route-table test passes with every module mounted except WhatsApp, which is named as mounted elsewhere. In `test/route-table.test.ts`, "every module is mounted except WhatsApp..." checks that `PENDING_MODULES` is exactly `["whatsapp"]`, that its reason starts "Mounted elsewhere on purpose", that it names `modules/whatsapp/server-main.ts`, and that the file exists. The existing "lists every mounted route once" test still passes with Ask, night, Square up, system and crews scanned, so no handler is missing and no route is mounted twice. "step 2: ... are in the table" lists all 22 new paths (16 contract, 6 Ask). WhatsApp is not mounted twice: `buildApp` does not call `mountWhatsapp`.
- Each new route has a 200 and a 4xx contract test. `test/contract/wiring2.test.ts`, all on the real database through the built app:
  - notify: settings 200, a non-switchable type 400, quiet hours on a type 400, an unknown field 400, signed out 401. Activity 200, bad cursor 400, limit 500 400, signed out 401. Opened: 200 for your own, 404 for someone else's, bad id 400, signed out 401. Dry run: 200 for ops with an audit_log row, 403 non-staff, 400 short reason, 404 unknown person, 401 signed out.
  - the drain: `notify.drain` decides a queued row (it is no longer `queued`); B24's trigger queued the drain job; the notify worker's kinds are not in the standalone worker's table.
  - night: get, here, home-safe and went 200; went 409 before the night starts; 401 signed out on all four; 404 for a stranger; 409 for a Plan not decided; 400 for a bad body or id. Leaving the Plan removes the row.
  - Square up: create 201, get, posted and share actions 200, settled hides and clears the number; by item and custom use B23's maths. 403 for the wrong person on each action; 409 for a third reminder, for starting over after someone paid, for a second open Square up and for a Plan not decided; 400 for a bad split, a member not in the Plan, a bad number or no `shareNumber`; 404 for a stranger or nothing open; 401 signed out on all five.
  - uploads: 201 into `<your id>/<uuid>.<ext>`, logged in `upload_links`, a path the Takes photo rule accepts; 401 signed out, 403 web guest, 400 bad type, kind or extra field, 503 with no Storage.
  - planned-with: 200 as below; 401 signed out, 403 web guest.
  - Ask: `GET /ask/quota` 200, `POST /ask` 200 with a stream of JSON lines, 400 for a bad body, 401 signed out on voice uploads and feedback.
- Buckets are private and uploads need a signed URL. The test "the buckets are private..." reads `storage.buckets`: `avatars` and `takes` both have `public = false`. It checks that row-level security is on for `storage.objects` and that no policy there is for `anon`, `authenticated` or `public`, so only the service key can write, and only the API holds it to sign links. The migration also sets `public = false` on conflict.
- 'People you planned with' returns only people who shared a crew or plan with the caller. Test "only people who shared a Crew or an answered Plan with you": the caller gets exactly the Crew mate and the Plan mate. It leaves out someone only invited, a party guest, a blocked person, a web guest, a stranger, and a Plan between two other people. It is the same both ways, the `following` flag updates after a follow, and a stranger sees only their own Plan mate.
- The hand-over says `Status: finished` and is pushed: this file, on `claude/p1wire-wire2-a1-qynpze`.

Known limits:
- `src/worker.ts` and `src/worker/handlers.ts` are not in this part's files, so the drain runs from `src/server-main.ts`, not the standalone worker. The integrator can instead add `...notifyJobHandlers(deps)` to the standalone worker. Then run server-main with `NOTIFY_WORKER=0`, or both will claim notify jobs (safe, because claims use SKIP LOCKED, but wasteful).
- `@tonightly/notify` and `@tonightly/payments` are imported from source by relative path (WhatsApp's `notify-lib.ts` and `services/payments/src`), because `apps/api/package.json` is not in this part's files. Request to the integrator: add both as `workspace:*` and switch the imports.
- Square up has no deposit credits yet (no deposits at launch), so `share` equals `due`. No STK Push: calculator only (founder decision 3).
- "Did you go?" counts any member's answer once the agreed (or proposed) window has started. A Plan with no window at all counts as started.
- `upload_links` rows are never cleaned, and a photo uploaded but never attached to a Take or profile is not swept. Files that are attached go through the existing deletion job (`BUCKET_BY_TABLE` maps `users` to `avatars` and `take_media` to `takes`). Request: a sweep like Ask's `sweepVoiceNotes`.
- Upload link limit: 60 a day per person, set in `uploads.ts`, on top of the `write` class. `lib/limits.ts` is not in my files.
- The phone screens (`apps/mobile/src/features/night/data/ports.tsx`) still use their on-phone stand-in. A live port on these routes is B16's job; the route rules match the port's listed rules.
- No test ran on the Oracle server; all runs were in this cloud container.

What is left or risky:
- `src/server.ts` is still the plain API entry with no notify drain. Deploys must start `server-main.ts`, or the integrator wires the drain into the standalone worker (above).
- origin/main has moved past this base (step 1 said so too), so `app.ts` and `packages/contracts/src/routes.ts` may conflict at merge.
- `supabase/tests/015_b09_api_test.sql` counts `job_schedules` (B24's note in STATUS.md). That is unchanged by me but still open.

## Founder said
nothing
