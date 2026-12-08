# Review plg3i, round 4

Reviewer: fresh session, opus, effort high. Not the builder.
Head reviewed: 26675cb8 (`origin/oracle/plg3i`). Round 3 head: 25c8020b. Merge base with main: 69504b0e.

Round: 4
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

## Scope

`git diff 25c8020b origin/oracle/plg3i -- . ':!.handover' ':!.review'` shows one file:
`packages/contracts/test/guests.test.ts`, 3 lines in and 2 out. Nothing else changed, so nothing else is reviewed.

## What I checked

1. **The test says eight and names `hereGuestPlan`; nothing was loosened.** The title and count moved from seven to
   eight, and a new `toContain("hereGuestPlan")` line was added. The loop that checks every name for the
   `/guest/plans/:linkCode` prefix and `access: "public"` is unchanged and still runs over all eight. No assertion was
   removed or weakened.
2. **The eight routes are the intended ones, and the API serves each.** `packages/contracts/src/guests.ts:149-166`
   lists `getGuestPlan`, `joinGuestPlan`, `voteGuestPlan`, `answerGuestPlan`, `answerGuestSlots`, `renameGuest`,
   `claimGuestName` and `hereGuestPlan`. The first seven were there at the merge base; the task added only
   `hereGuestPlan` (`POST /guest/plans/:linkCode/here`, public, limit `write`), matching plan/12 T11 and the doc
   comment at `guests.ts:47-50`. `hereGuestPlan` is defined once in the contracts and has one handler
   (`apps/api/src/modules/guests/routes.ts:376`), so the spread into `routes` (`packages/contracts/src/routes.ts:309`)
   is not shadowed. The route-table test's printed list (182 routes) holds all eight guest routes:
   `GET /guest/plans/:linkCode`, `POST .../join`, `POST .../claim`, `POST .../here`, `PUT .../vote`,
   `PUT .../answer`, `PUT .../slots`, `PUT .../name`.
3. **`guestAdminRoutes` stays at 7 on purpose.** The task added no organiser guest route; the seven at
   `guests.ts:170-185` are all `access: "user"`. That test passes (part of the 10 below).
4. **Rules.** The fixm commit touches only the test and its hand-over. No secrets, no personal data (the test's first
   names were already there and are made up), no `main` changes, no workflow changes, no vendor name in the diff.

## Tests

All run in this cloud session at head 26675cb8, each wrapped in `timeout 900`. No GitHub Actions.

- `pnpm --filter @tonightly/contracts exec vitest run test/guests.test.ts`: pass.
  Last lines: `Test Files  1 passed (1)` / `Tests  10 passed (10)`.
- `pnpm --filter @tonightly/contracts typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/contracts lint`: pass (`eslint .`, no errors).
- `pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts`: pass, run with `TEST_DB_REUSE=1` after
  building `@tonightly/geo` and `@tonightly/huddle-engine`.
  Last lines: `Test Files  1 passed (1)` / `Tests  10 passed (10)`.
  Why no database: the file itself makes no database call (it builds the app with fake deps; see the comment at
  `apps/api/test/route-table.test.ts` "The route table is built without touching the database"). Only the shared
  global setup builds a test database, and `TEST_DB_REUSE=1` skips that step. So the fixm hand-over's "needs the
  database" was about the global setup, not this test.

Note on install: `pnpm install --frozen-lockfile` exited 1 on skipped build scripts (esbuild, sharp); all packages
were installed and the runs above did not need those scripts. No repo file changed.

## Open items (carried, not counted)

- Round 3 low: no committed test for slot answers on a happened plan.
