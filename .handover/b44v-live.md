Status: finished
Model and effort I ran as: sonnet, high
What I did: Found that B44v's merge (base commit) already marks all 28 venue routes (B22 7, B30 4, B44v 17) live and deleted the mock, so I added the proof the brief asks for: `_tests/live.test.ts` (one call per route on the real API, pending stays pending, mock cannot turn on) and a README route-status table.
`createVenueCaller` got an optional `routes` table (tests only) so a pending route can be tested; an unknown route name is now "opens soon" too instead of a crash.

Files changed:
- apps/web/app/(venue)/_lib/client.ts (optional `routes` option; unknown name refused as "opens soon")
- apps/web/app/(venue)/_tests/live.test.ts (new)
- apps/web/app/(venue)/README.md (route status table, mock rule, test count)
- .handover/b44v-live.md

## Routes and whether B44v serves them
`_lib/routes.ts` already holds 28: B22 7, B30 4, B44v 17 (read from `packages/contracts/src/venues.ts` and the B22/B30 contracts at base `71ca491`, which is the tip of oracle/b44v; `git diff` between them is empty). All 28 are `live`; none is missing, none pending.

Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass (pnpm 12 refuses unapproved build scripts; repo unchanged). Workspace packages built first (huddle-engine, geo, fixtures, tokens, ui-web, payments): their `dist/` is absent in a fresh clone.
- `npx vitest run --config "app/(venue)/_tests/vitest.config.ts"` (apps/web): ` Test Files  5 passed (5)` / `Tests  101 passed (101)` (67 before; 34 new: 28 per-route tests plus 6 others)
- `pnpm --filter ./apps/web test`: ` Test Files  13 passed (13)` / `Tests  179 passed (179)`
- `pnpm --filter ./apps/web typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm --filter ./apps/web lint`: pass (`eslint .`, no output)

Self-check against the brief:
- "Every route B44v serves is marked live and called on the real API (test per route)": `_tests/live.test.ts`, 28 tests named `<route>: marked live, and the call goes to the API with the contract's method and path`. Each checks `backend === "live"`, then calls the route over a recording fetch and compares method and URL with the real contract (`wa`, `takes`, `b44` route tables). A first test checks every B44v contract route is on the page's table and every table route is in a contract.
- "A route still missing stays pending and says so with the mock off (test)": `a route the API does not serve yet stays pending and says so`: a pending route (test-only table) throws `NotOpenYet`, text equals the "opens soon" message, and the recording fetch saw zero requests. An unknown name does the same. Today no route is pending (test checks that, so a new pending route must update the README).
- "The mock cannot turn on in staging or production (test)": the mock no longer exists (deleted by B44v). `the mock cannot turn on in staging or production`: no page source mentions `VENUE_MOCK` or `mock-api`, there is no `_mock` folder, and with VENUE_MOCK=1 and TONIGHTLY_ENV staging, production or local every call still goes to the real API URL. README says that any future stand-in must follow the guest page's gate (VENUE_MOCK=1 and local/test only).
- "Your tests cover each line above (names in the hand-over)": names above.
- "Hand-over says finished and pushed": this file.

Known limits:
- The brief assumed a mock still existed behind `VENUE_MOCK=1`. It does not (B44v removed it), so the "cannot turn on" proof is "it is gone", not a gate test. Say if you want a gated mock rebuilt; I did not, since nothing needs it.
- Tests check method and path against the contracts, not live HTTP against a running API; the API's own 41 route tests and the drift test cover the shapes. F-10 (browser) not re-run.
- `.handover/b44v-live.md` and the base's other `.handover/` files are outside the listed files only by the brief's own instruction for the hand-over.

What is left or risky: nothing

## Founder said
nothing
