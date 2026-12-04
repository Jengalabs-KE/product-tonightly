Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: `GET /places/:placeId` and `GET /events/:eventId` now carry `buzz` (a label or `null`). Two new routes, `GET /places/:placeId/buzz` and `GET /events/:eventId/buzz`, return `{ buzz, sheet }`.
  All words come from `packages/ranking` (read by relative source path, nothing changed there). The API only decides whether to show a label and maps it to the contract.
  Database-free unit tests (16) run here; the database contract test is written but not run here.
Files changed:
- packages/contracts/src/buzz.ts (new: `BuzzField`, `BuzzSheet`, `BuzzResponse`)
- packages/contracts/src/places.ts, routes.ts, index.ts (wiring)
- apps/api/src/modules/buzz/map.ts, read.ts, routes.ts (new)
- apps/api/src/modules/places/routes.ts, apps/api/src/app.ts (wiring)
- apps/api/test/buzz-map.test.ts (new, no database), apps/api/test/contract/buzz.test.ts (new, needs the database)
- .handover/pui41-build.md
Wiring files touched:
- packages/contracts/src/routes.ts: one `import * as Bz from "./buzz"` line and two route entries (`getPlaceBuzz`, `getEventBuzz`) added just before the "Trending now" block. This is the only edit there; `main` has also changed this file, so a hand merge will be small.
- packages/contracts/src/places.ts: `buzz: BuzzField.nullable().optional()` on `Place` and `Event`, plus one import.
- packages/contracts/src/index.ts: `export * from "./buzz";`
- apps/api/src/modules/places/routes.ts: `getPlace` and `getEvent` call `buzzForDetail` (two lines and an import).
- apps/api/src/app.ts: `...buzzHandlers` in the route table (plus its import). `pex35` adds a different line to the same table; merge by hand.
Tests run and result:
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/buzz-map.test.ts test/route-table.test.ts`: pass. "Test Files 2 passed (2) / Tests 26 passed (26)" (16 buzz-map + 10 route-table)
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/coverage.test.ts test/cost-map.test.ts`: pass. "Test Files 2 passed (2) / Tests 4 passed (4)"
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. "Test Files 3 passed (3) / Tests 23 passed (23)"
- `pnpm --filter @tonightly/contracts typecheck`: pass, no errors.
- `pnpm --filter @tonightly/api typecheck`: pass, no errors (includes the new test files). This session needed `pnpm install --frozen-lockfile` and local builds of `@tonightly/geo` and `@tonightly/huddle-engine` (their `dist` is git-ignored) before it could resolve; the lockfile did not change.
- `pnpm exec eslint <every changed file>`: clean, no output.
Not run, needs the database:
- apps/api/test/contract/buzz.test.ts: `pnpm --filter @tonightly/api exec vitest run test/contract/buzz.test.ts`
- Older place and event tests: `pnpm --filter @tonightly/api exec vitest run test/contract/places-approvals-system.test.ts test/contract/linkouts.test.ts test/contract/linkouts-db.test.ts test/contract/trending.test.ts`
- Any other database test (the server's batched `test:db` gate).
Self-check against the brief:
- Labelled place and event return `buzz` and `sheet`: contract test "a labelled place and a labelled event..." (written, not run). The mapping is run in buzz-map.test.ts ("the buzz field", "the reply").
- No label, held, opted out, cancelled event: one case each in the contract test (written, not run); the database function `ranking.buzz_labels` already drops held, opted-out and cancelled items, and the mapping returns `{ buzz: null, sheet: null }` with no word of buzz (unit test "no label..."; contract test checks the raw text for buzz words).
- Selling fast older than 48 hours is no label: `usableLabel` checks `ticket.seenAt` against 48 hours (unit test at 47, 47.9, 48.1 and 200 hours; contract test at 47 and 49 hours).
- `buzzAllowedWith` hides the label on a warning: unit test for each of `sold_out`, `cancelled`, `not_rechecked`; contract test for sold-out, not-re-checked and never-checked events.
- Links are http or https, newest first: unit test with `javascript:`, `ftp:`, no-link rows and unsorted input; contract test with real rows. The table also checks `url ~ '^https?://'`.
- Pill rounded down, never zero, at most 32; counts exact: unit test over 10 to 99,999 (1,340 gives "1,300+ this week", `mentions` 1340, sheet line "Instagram: 1,127 posts by 311 accounts"); a label too thin to word (under 10) is no label.
- Signed-out and signed-in same: contract test (member and guest against signed out, on all four routes). The code never reads who is asking, apart from the visibility check that the detail routes already make.
- Older tests and route-table test: route-table, coverage and cost-map pass here; the database ones are listed above as not run.
- Both packages typecheck and the diff lints clean: output above.
Known limits:
- `sheet.footer` is the built wording from `buzzSheet`: "Counted from public posts and Plansy activity in the last 7 days. Updated 2 hours ago. Venues cannot pay for this." The plan row quotes only the last two sentences; I kept the full built text because the ranking package is not to change (doc 19 has the same full footer).
- On an event, the not-re-checked rule is worked out in `eventFlags` with the same defaults as `ranking.event_flags` (starts within 3 days and last check older than 48 hours, or never). If `app_config` changes those two numbers, this copy must follow. An event also gets the warning when it has already started and was not re-checked.
- A place has no sold-out, cancelled or not-re-checked flag in the built rules, so a place's label is shown as the database gives it.
- Labels are worked out hourly. Only Selling fast is re-checked against the clock (48 hours). If the hourly job stops, a "talked about" label stays until the job runs again; its "Updated N hours ago" footer shows the age.
- If reading the label fails, `GET /places/:id` and `GET /events/:id` return `buzz: null` and log a warning with ids only (the page must not fail for an optional field). The two buzz routes let the error through.
- No client (web or app) reads the new field yet; that is later UI work.
What is left or risky:
- `pex35`: I defined `BuzzField` in `packages/contracts/src/buzz.ts`, because `pex35` was not on `main`. `pex35` should import it (`import { BuzzField } from "./buzz"`) and not build it again. I also exported the enums `BuzzLabelKind`, `BuzzFamily`, `BuzzTicketSignal`.
- Both new routes use the "read" limit class and `access: "public"`, like `getPlace`.
- Process note: I made the three contract edits (places.ts, index.ts, routes.ts) with one small python script before I settled on the Edit tool. The result is a plain three-file diff; nothing else was changed that way.
- The `buzz` field is `.nullable().optional()` in the contract; the API always sends it (object or `null`) on both detail routes.
Blocked on: nothing

## Founder said
nothing
