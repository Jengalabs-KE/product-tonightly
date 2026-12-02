Status: finished
Model and effort I ran as: opus, medium

What I did: Added `GET /out/:kind/:id/:target` (kind place|event, target ticket|venue_site|directions). It counts the tap and sends a 302 only to the link held on the live place or event record. An optional `to` link is accepted only on the same site as that record link, so there is no open redirect. Daily counts live in `packages/analytics` (store interface plus an in-memory store). `GET /places/:placeId/linkouts?days=N` and `GET /events/:eventId/linkouts?days=N` return the day rows and totals for the page. A person is counted once per target per day through a salted, daily HMAC key. Raw ids, device ids and IPs are never stored.

Files changed:
- apps/api/src/modules/linkouts/index.ts (new: mountLinkouts, routes, DB record reader, visitor key)
- apps/api/src/modules/linkouts/targets.ts (new: allow-list and link resolution)
- packages/analytics/src/linkouts.ts (new: targets, day bucketing, LinkoutStore, MemoryLinkoutStore, totals)
- packages/analytics/src/index.ts (re-export)
- packages/analytics/test/linkouts.test.ts (new)
- apps/api/test/contract/linkouts.test.ts (new, 12 tests, no database needed)
- apps/api/test/contract/linkouts-db.test.ts (new, 1 test against the real test database)
- .handover/pllo-lo.md

Integrator, one line in apps/api/src/app.ts inside buildApp, just before `mountRoutes(app, deps, allHandlers);`:
  `mountLinkouts(app, deps);`  with `import { mountLinkouts } from "./modules/linkouts";`
(The module imports `packages/analytics/src/linkouts.ts` by relative path, because apps/api/package.json has no `@tonightly/analytics` dependency and is not in my files. Once that dependency is added and the package is built, the import can switch to `@tonightly/analytics`.)

Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed. It exits 1 only on ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts). geo and huddle-engine were built with `pnpm --filter ... build` so the API typecheck can resolve them.
- `apps/api: tsc --noEmit` (the typecheck script): pass, exit 0, no output.
- `apps/api: vitest run test/contract/linkouts.test.ts`: pass.
    Test Files  1 passed (1)
         Tests  12 passed (12)
- `apps/api: vitest run` (FULL suite, TEST_DB_REUSE=1): FAIL, because of the environment, not this change.
    Test Files  14 failed | 2 passed (16)
         Tests  140 failed | 21 passed (161)
  This cloud container has no Docker daemon, so `scripts/test-db.sh` cannot build the test database. Every database-backed file fails on `role "service_role" does not exist` / `schema "private" does not exist` / ApiCallError. That includes my linkouts-db.test.ts. The 2 passing files are linkouts.test.ts and coverage.test.ts. **The full API suite and linkouts-db.test.ts must be run on jenga-cloud through the heavy gate before merge.**
- `packages/analytics: vitest run`:
    Test Files  1 failed | 3 passed (4)
         Tests  1 failed | 41 passed (42)
  The one failure was there before this change: `plan.test.ts > covers every event named in docs/product/18`, "missing buzz_label_shown". It comes from the B46 buzz merge (docs/product/18 names the event, plan.ts does not). My linkouts.test.ts (3 tests) passes. I did not fix it: fixing it needs a new warehouse migration, which is outside my files.
- `packages/analytics: tsc --noEmit`: pass.
- `eslint` on every new or changed file: pass, no output.

Self-check against the brief:
- A link to a domain not on the record is refused: linkouts.test.ts "open redirect: a link to a domain not on the record is refused and not counted". It covers 10 hostile `to` values: another domain, a look-alike subdomain, `user@host`, protocol-relative, relative, javascript:, data:, http downgrade and another port. It also covers a ticket link pointed at the venue site and a `to` on directions. Each gets a 400 with no Location header, and nothing is counted. A stored javascript: link is never followed (404, "unknown, hidden or link-less listings" test). Destinations come only from the record: `resolveLinkout` in targets.ts, and map hosts are fixed in `MAP_PROVIDERS`.
- A click is counted once per user per target per day: "the same signed-in user is counted once per target per day". Repeat taps, the same user on another network, another target, another user, 23:59 versus 00:01 Nairobi time: the exact day rows are checked. "signed out: once per device per day, else once per network per day" covers signed-out taps. analytics linkouts.test.ts tests the store on its own.
- No raw user id stored: "no raw user id, device id or IP is stored; keys are salted and change every day". It dumps everything the store holds and checks that the user id (with and without dashes), the device id and both IPs are absent. Every visitor key is 64 hex characters, and the same person gets different keys on different days. The read route returns counts only ("the read route gives counts only").
- The hand-over says `Status: finished` and is pushed: this file, on claude/pllo-lo-a1-shznl0.

Known limits:
- Counts are kept in memory by default (MemoryLinkoutStore). They are lost on restart and split across processes. A durable store needs a table and a migration (supabase/migrations is not in my files). The `LinkoutStore` interface is ready for it. Suggested table: `linkout_daily(subject_kind, subject_id, target, day, clicks, primary key(...))` plus `linkout_seen(day, key_hash, subject_kind, subject_id, target, primary key(...))`, with seen rows deleted after 2 days.
- Signed-out taps with no x-device-id are de-duplicated by IP prefix, so people behind one shared network count once a day (an undercount). A bearer token is honoured only if the app sends it on the request. A plain browser tap has none and counts as signed out. Token check = signature and expiry only (no session lookup); a bad token never blocks the link.
- Place counting days use Africa/Nairobi. Event days use the event's time zone.
- The read routes are public (aggregate counts only, live listings only).
- The routes are mounted outside the typed contracts package (`packages/contracts` is not in my files), so the typed client has no entry for them yet.

What is left or risky:
- The integrator adds the one app.ts line above.
- Run the full API suite, including linkouts-db.test.ts (not run here, no database), on jenga-cloud.
- A durable store plus its migration is needed before more than one API process runs, or before restarts matter for H9.
- Pre-existing analytics test failure (buzz_label_shown) for the B46 owner.

## Founder said
nothing
