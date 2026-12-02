Status: finished
Model and effort I ran as: sonnet, high

What I did: Copied attempt 1's work (guest plan-link routes, contract, 25 contract tests, and the files brought in from `oracle/p12life` and `oracle/p11schema`) onto this branch with `git checkout FETCH_HEAD -- <paths>`, with my own trailer. Nothing was redone or changed.
Re-ran every check on a fresh local database (all 46 migrations); the counts match attempt 1.
Carried over attempt 1's self-check, limits and open points below.

Files changed (20 paths, identical to attempt 1's branch; `git diff --stat FETCH_HEAD HEAD -- apps packages supabase` is empty):
- New (attempt 1): `packages/contracts/src/guest.ts`, `apps/api/src/modules/guest/card.ts`, `apps/api/src/modules/guest/routes.ts`, `apps/api/test/contract/guest-plans.test.ts`.
- Edited (attempt 1, one or two lines each): `packages/contracts/src/index.ts`, `packages/contracts/src/routes.ts`, `apps/api/src/app.ts` (mount line, plus `x-guest-token` in the CORS allow list).
- Brought in unchanged from `oracle/p12life`: `apps/api/src/modules/{pitches/routes,plans/{engine,lock,loop,read,routes},votes/routes}.ts`, `apps/api/src/worker/handlers.ts`, `apps/api/test/contract/plans-lifecycle.test.ts`, `packages/contracts/src/plans.ts`.
- Brought in unchanged from `oracle/p11schema`: `supabase/migrations/20261203140000_g2_01_group_loop.sql`, `20261203140100_g2_02_holds_approvals.sql`, `20261203140200_g2_03_swap_cancel_gate.sql`.
- `.handover/plg3g-guest.md` (this file).
My base had not changed any of these paths since 12413b1, so no conflict.

Wiring files touched: `packages/contracts/src/index.ts`, `packages/contracts/src/routes.ts`, `apps/api/src/app.ts` (all from attempt 1).

Tests run and result (database: my own local Postgres 16 on port 54422, database `tonightly_api_test`, PostGIS 3.4 and pgvector 0.8.0 built from source, stand-ins for the Supabase `auth`, `realtime`, `storage` and `vault` schemas, all 46 migrations applied without edits; `TEST_DATABASE_URL` overridden on every database command, so the shell's `transport_os_test` value was never used):
- `pnpm install --frozen-lockfile`: packages installed; pnpm then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved). Nothing else failed; checks all ran fine after it.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`: done (needed before the API typecheck; without it the API typecheck fails with "cannot find module '@tonightly/huddle-engine' / '@tonightly/geo'" plus knock-on implicit-any errors, which is a base build-order matter, not this change).
- `pnpm --filter @tonightly/contracts typecheck`: pass. `test`: `Test Files  1 passed (1)`, `Tests  8 passed (8)`. `lint`: pass.
- `pnpm --filter @tonightly/api typecheck`: pass (after the package build above). `lint`: pass.
- API full suite, `vitest run` in apps/api (`TEST_DB_REUSE=1`, own database): `Test Files  21 passed (21)`, `Tests  240 passed (240)`.
- `guest-plans.test.ts` alone: `Tests  25 passed (25)`.
- One first-run failure, my stub and not the repo: `wiring2.test.ts` "the buckets are private ..." failed because my stand-in `storage.objects` had row-level security off (real Supabase has it on). I switched it on in my local database and re-ran: all 240 pass. No base failures to report.

Self-check against the brief:
- The branch holds attempt 1's files and no other change: `git diff --stat FETCH_HEAD HEAD -- apps packages supabase` printed nothing.
- GET by link code returns the plan, options, counts, no phone numbers: `guest-plans.test.ts` ("GET by link code > returns the plan, its options and counts, and no phone numbers"); counts are `null` until the guest votes.
- Join, vote, answer out and name work with the guest token: tests "join ...", "vote (Simple) ...", "vote (open) ...", "answer: in and out ...", "name: sets the first name ...", through the typed client, with database rows checked (token stored as hash only, no `plan_members` row).
- Answering out clears the pick and the votes stop counting: tests under "answering out" (pick row gone; totals, `inCount`, names and the organiser's `planTotals` drop; open votes count again once back in).
- Token for plan A is refused on plan B: test "a token for plan A is refused on plan B, on reads and on every change" (401 on all five routes, nothing written on B). Malformed, made-up, organiser's sign-in token, removed guest and a token from before a link reset are also 401.
- Closed plan or link off refuses writes (RSVP exception below): tests "a locked plan still reads (with the winner) and refuses every write" (409 `plan_closed`), "a cancelled plan is gone", "a link turned off refuses every call" (404, works again when turned back on).
- Garbled link code gets 404, no stack trace: test "a garbled link code > is 404, not a stack trace, on every route" (8 bad codes, five routes, body checked for stack, SQL and file path).
- This hand-over says `Status: finished` and is pushed.

Differences from the page's contract and from `oracle/pguest` (carried from attempt 1, not changed):
- Error codes `link_gone` and `guest_token_invalid` are sent as the page expects but are not in `ErrorCode` in `packages/contracts/src/common.ts` (not this part's file). They are cast in `card.ts`; drop the cast once pguest's `common.ts` lands. With the typed client an unknown code reads as `internal`, so my tests check these two with raw requests.
- `oracle/pguest` holds a second implementation of the same paths (`modules/guests`, `contracts/src/guests.ts`). Mine uses different names (`guestPlan*` routes, `modules/guest`) but the same paths, so merging both fails the route-table test. Merge exactly one. Extra rules in mine: link off stops tokens on every call, a closed plan refuses join too, pitches must be active, bad token header is 401 on reads too, tokens from before a link reset die, a join limit per address (20 per hour), plan row locked before changes, held (unapproved) guests do not count, an out guest's `mine` is hidden, the winner's `why` line is read from the stored result.
- Deliberate departure from "closed plan refuses every write": an RSVP plan (one place) is locked from the moment it is shared, so join, answer and name keep working on it (votes stay closed, as for members). Test: "a plan with one place (RSVP) takes no option votes: just in or out". Reviewer: please confirm or tell me to drop the exception.

Known limits:
- Slots (time votes) and Can't are not on the guest routes. On `pick_time` and `rsvp` plans the vote route is refused with 409.
- `photoUrl` is always null; `meta` is only the category.
- A held guest sees no hint that they are held: the contract's `you` has no "approved" flag.
- Rate limits are per address (existing classes plus the join limit); a script behind many addresses could still fill a plan up to `max_members`; the organiser can remove guests.
- The huddle engine counts only votes of people who are in, so an out guest's votes stop counting when the plan locks too. Read in the engine code, no test added, engine not changed.
- The database is not the project's Docker stack: stand-ins for `auth`, `realtime`, `storage`, `vault` and apt PostGIS with pgvector 0.8.0 built from source. The server's own run (`pnpm --filter @tonightly/api test:db`, then `vitest run`) is still worth doing.
- Attempt 1 made two small test-file edits with a one-off Python snippet instead of the Edit tool; this attempt wrote nothing that way (files came in by `git checkout`).

What is left or risky:
- Decide between this module and `oracle/pguest`'s `modules/guests` (same paths); merge one only. If pguest's is kept, point `guest-plans.test.ts` at its route names and port the extra rules above.
- Add `link_gone` and `guest_token_invalid` to `ErrorCode` in `common.ts` and drop the cast in `card.ts`.
- Security review round on guest tokens (review kind for this part): look at `card.ts` (`loadPlan`, `loadGuest`) and the join limit and lock order in `routes.ts`.

Blocked on (only if blocked): nothing.

## Founder said
nothing
