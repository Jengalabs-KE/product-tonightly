# Hand-over: plg3g2 chk (targeted check 1, after fix1c)

Status: finished
Model and effort: opus, high
Branch: claude/plg3g2-chk-a1-afmasa (holds origin/oracle/plg3g2 at 0c08b42; only my two files on top)
Report: .review/plg3g2-c1.md

## Result

Check: 1. Fixed: 1. Still open: 0. Tests: pass.

- Major 1 (organiser cannot confirm a reset through the typed client): fixed. `resetPlanLink` now has
  `query: ResetPlanLinkQuery` in the contract (packages/contracts/src/guests.ts:121,156). The typed client
  writes the query onto a POST (packages/contracts/src/client.ts:38-46), the server parses it for every
  route before the handler (apps/api/src/lib/http.ts:109-111), the organiser check runs before the 409,
  and the 409 comes before any write (apps/api/src/modules/plans/guests-admin.ts:119-134).
  The DB test confirms through `org.client.call("resetPlanLink", { query: { confirm: "true" } })`
  (apps/api/test/contract/plans-guests.test.ts:189) and passed.
- Related minor 2 (409 test read the wrong shape): the test now reads `error.code` and `error.message`
  (plans-guests.test.ts:179-183), and it passed.
- fix1c's own diff: no new blocker or major. The exemption in contracts.test.ts:32 names `resetPlanLink`
  only; no other check loosened; no app code calls the route, so none still sends a body.

## Test count lines

- packages/contracts vitest: "Test Files  2 passed (2) / Tests  14 passed (14)"
- apps/api route-table, coverage, guests/window: "Test Files  3 passed (3) / Tests  12 passed (12)"
- typecheck @tonightly/api and @tonightly/contracts: pass, no errors
- apps/api test/contract/plans-guests.test.ts (DB): "Test Files  1 passed (1) / Tests  13 passed (13)"
  Run on a local Postgres 16 in this cloud box (PostGIS 3.4, pgvector 0.8.7, stub Supabase roles and
  auth/storage/realtime/vault schemas, all 48 migrations applied). Not the real Supabase stack, so a run
  on jenga-cloud stays the final word. The box sets a stray TEST_DATABASE_URL for another project; I
  overrode it to the local test database for the run.

## Founder said

(nothing)
