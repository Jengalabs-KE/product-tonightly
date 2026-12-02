Status: blocked
Model and effort I ran as: sonnet, high
What I did: Checked the brief's Needs, read B44v's routes and the venue page on `oracle/b44v` with git show (no merge), and compared them with this branch's base (`12413b1`, main). Changed no code: the work is already done on `oracle/b44v`, and doing it here needs files outside my list.
Files changed: .handover/plvenue-live.md only

## Blocked on
The brief assumes B44v's routes exist but the web page still runs on a mock for them. On `oracle/b44v` that is already finished:
- `c5ec7f4` "venue page on the real routes; local mock removed" (B44v itself).
- `e1b12ea` "b44v-live: venue routes called live, pending and no-mock tests, README table" (an earlier part with the same goal; hand-over `.handover/b44v-live.md` on `oracle/b44v`: Status finished, 28 of 28 routes live, `live.test.ts` has one test per route, a pending-stays-pending test and a no-mock test; apps/web tests 179 pass, typecheck and lint pass).

This part's base is main (`12413b1`), where B44v is not merged. There, `_lib/routes.ts` still lists 17 routes as `pending` and the mock still exists. I looked at whether I could do the work inside my list (`(venue)/_lib/**`, `_tests/**`, `README.md`) and it cannot be done:
1. `packages/contracts/src/venues.ts` (B44v's route and shape contract, 364 lines) does not exist on this base. `live.test.ts` and `contract-drift.test.ts` import it, and so would the live `routes.ts`. Not in my list.
2. The mock is still wired into files outside my list: `apps/web/app/(venue)/_mock/**`, `venues/mock-api/[...path]/route.ts`, `layout.tsx`. B44v deletes them and edits `_components/claim/ClaimFlow.tsx`, `_components/listing/HoursCard.tsx`, `ListingPage.tsx`, plus a new `ChangesCard.tsx` and `_e2e/` files. Marking routes live in `_lib` alone would leave components and types that do not match B44v's response shapes.
3. Copying only the `_lib`, `_tests` and README files from `oracle/b44v` would not typecheck on this base (missing contract file, orphaned mock files and `mock.test.ts`), and re-doing B44v's edits would conflict with `oracle/b44v` when the Mac merges it.

Brief rule: "if the work needs another file, stop and say which". Files needed: `packages/contracts/src/venues.ts`, `packages/contracts/src/{index,routes,notify,discovery,night}.ts` (B44v's changes), `apps/web/app/(venue)/_components/**`, `_mock/**`, `venues/mock-api/**`, `layout.tsx`, `_e2e/**`.

## Self-check against the brief
Not run: no code was written, so none of the "Done when" lines is claimed. Where each stands on `oracle/b44v` (read only, not re-run by me):
- Every route B44v serves is marked live and called on the real API (test per route): done there, 28 tests in `_tests/live.test.ts`.
- A route still missing stays pending and says so: done there, `a route the API does not serve yet stays pending and says so`.
- The mock cannot turn on in staging or production: there the mock is deleted, so it cannot turn on; the README says a future stand-in must follow `VENUE_MOCK=1` and local or test only. This differs from the brief's wording ("mock stays on only with VENUE_MOCK=1"): if Nilay wants a gated mock kept for future missing routes, that is a new part.

Tests run and result: none (no code changed). Not run: lint, typecheck, tests.

Known limits: I did not re-run oracle/b44v's tests; I trust its hand-over.

## What is left or risky
- Nothing to build for this part once `oracle/b44v` is merged to main: the goal is met by that merge. Suggest the orchestrator drops this part or re-launches it only if it still wants a gated `VENUE_MOCK=1` stand-in.
- Risk if this part were forced on the old base: duplicate edits to the same files as `oracle/b44v`, with merge conflicts on the Mac.
- Review note: `README.md` on `oracle/b44v` says "Unit tests: 101 ... (the 61 before: ...)" and still carries a "Checks (30 Nov 2026)" heading; wording only.

## Founder said
nothing
