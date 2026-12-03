Status: finished
Model and effort I ran as: sonnet, high

What I did: Copied attempt 2's finished work (guest plan-link routes, contract, 25 contract tests, and the files from `oracle/p12life` and `oracle/p11schema`) onto this branch with `git checkout <attempt 2 branch> -- apps packages/contracts supabase/migrations`, committed with my own trailer. No merge, no code change.
Re-ran every check on a fresh local database (all 46 migrations); the counts match attempt 2.
Carried over attempt 2's self-check, limits and open points below.

Files changed (20 paths, identical to attempt 2's branch; `git diff --stat origin/claude/plg3g-guest-a2-r5di7n HEAD -- apps packages/contracts supabase/migrations` prints nothing):
- New: `packages/contracts/src/guest.ts`, `apps/api/src/modules/guest/card.ts`, `apps/api/src/modules/guest/routes.ts`, `apps/api/test/contract/guest-plans.test.ts`.
- Edited (one or two lines each): `packages/contracts/src/index.ts`, `packages/contracts/src/routes.ts`, `apps/api/src/app.ts` (mount line, plus `x-guest-token` in the CORS allow list).
- Brought in unchanged from `oracle/p12life`: `apps/api/src/modules/{pitches/routes,plans/{engine,lock,loop,read,routes},votes/routes}.ts`, `apps/api/src/worker/handlers.ts`, `apps/api/test/contract/plans-lifecycle.test.ts`, `packages/contracts/src/plans.ts`.
- Brought in unchanged from `oracle/p11schema`: `supabase/migrations/20261203140000_g2_01_group_loop.sql`, `20261203140100_g2_02_holds_approvals.sql`, `20261203140200_g2_03_swap_cancel_gate.sql`.
- `.handover/plg3g-guest.md` (this file).
My base (12413b1, same as `oracle/plg3g`) had not changed any of these paths, so no conflict and nothing needed restoring.

Wiring files touched: `packages/contracts/src/index.ts`, `packages/contracts/src/routes.ts`, `apps/api/src/app.ts`.

Tests run and result (database: my own local Postgres 16 on port 54422, database `tonightly_api_test`; PostGIS 3.4 from apt, pgvector 0.8.0 built from source because apt's 0.6.0 has no `sparsevec` and migration b25_01 fails on it; stand-ins for the Supabase `auth`, `realtime`, `storage` (RLS on `storage.objects`) and `vault` schemas; all 46 migrations applied without edits and without error; `TEST_DATABASE_URL` overridden on every database command, so the shell's own value was never used; `TEST_DB_REUSE=1` because `scripts/test-db.sh` needs the Docker stack, whose daemon is not running here):
- `pnpm install --frozen-lockfile`: packages installed; pnpm then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild x3, sharp). Nothing else failed.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`: both `Done`.
- `pnpm --filter @tonightly/contracts typecheck`: pass. `test`: `Test Files  1 passed (1)`, `Tests  8 passed (8)`. `lint`: pass.
- `pnpm --filter @tonightly/api typecheck`: pass. `lint`: pass.
- API full suite, `vitest run` in apps/api: `Test Files  21 passed (21)`, `Tests  240 passed (240)`.
- `guest-plans.test.ts` alone: `Tests  25 passed (25)`.
- No failures, so no base failures to report. The one difference from a real Supabase stack: the local `postgres` role is a superuser (the bootstrap role cannot be demoted), so row-level-security behaviour is not exercised the way the hosted stack would. The server's own run (`pnpm --filter @tonightly/api test:db`, then `vitest run`) is still worth doing.

Self-check against the brief:
- Copied files equal attempt 2's: `git diff --stat origin/claude/plg3g-guest-a2-r5di7n HEAD -- apps packages/contracts supabase/migrations` printed nothing.
- Branch changes nothing outside the list: `git diff --name-only 12413b1 HEAD` (`origin/oracle/plg3g` is 12413b1) shows only the 20 listed paths and `.handover/plg3g-guest.md`.
- The three migrations equal G2's: `git diff origin/oracle/p11schema HEAD -- 'supabase/migrations/*_g2_*'` is empty.
- GET by link code returns the plan, options, counts, no phone numbers: `guest-plans.test.ts` ("GET by link code > returns the plan, its options and counts, and no phone numbers"); counts are `null` until the guest votes. 25/25 pass.
- Join, vote, answer out and name work with the guest token: tests "join ...", "vote (Simple) ...", "vote (open) ...", "answer: in and out ...", "name: sets the first name ...", through the typed client, with database rows checked (token stored as hash only, no `plan_members` row).
- Answering out clears the pick and the votes stop counting: tests under "answering out" (pick row gone; totals, `inCount`, names and the organiser's `planTotals` drop; open votes count again once back in).
- Token for plan A is refused on plan B: test "a token for plan A is refused on plan B, on reads and on every change" (401 on all five routes, nothing written on B). Malformed, made-up, organiser's sign-in token, removed guest and a token from before a link reset are also 401.
- Closed plan or link off refuses writes (RSVP exception below): tests "a locked plan still reads (with the winner) and refuses every write" (409 `plan_closed`), "a cancelled plan is gone", "a link turned off refuses every call" (404, works again when turned back on).
- Garbled link code gets 404, no stack trace: test "a garbled link code > is 404, not a stack trace, on every route" (8 bad codes, five routes, body checked for stack, SQL and file path).
- This hand-over says `Status: finished` and is pushed.

Differences from the page's contract and from `oracle/pguest` (carried from attempt 2, not changed):
- Error codes `link_gone` and `guest_token_invalid` are now in `ErrorCode` (fix1); the cast in `card.ts` is gone and the typed client reads them as themselves.
- `oracle/pguest` holds a second implementation of the same paths (`modules/guests`, `contracts/src/guests.ts`). Mine uses different names (`guestPlan*` routes, `modules/guest`) but the same paths, so merging both fails the route-table test. Merge exactly one. Extra rules in mine: link off stops tokens on every call, a closed plan refuses join too, pitches must be active, bad token header is 401 on reads too, tokens from before a link reset die, a join limit per plan (20 per hour, fix1; it replaced the per-address limit), a join on an approval-needed plan is refused (fix1), a plan not on the group loop is `link_gone` (fix1), plan row locked before changes, held (unapproved) guests do not count, an out guest's `mine` is hidden, the winner's `why` line is read from the stored result.
- Deliberate departure from "closed plan refuses every write": an RSVP plan (one place) is locked from the moment it is shared, so join, answer and name keep working on it (votes stay closed, as for members). Test: "a plan with one place (RSVP) takes no option votes: just in or out". Reviewer: please confirm or tell me to drop the exception.

Known limits:
- Slots (time votes) and Can't are not on the guest routes. On `pick_time` and `rsvp` plans the vote route is refused with 409.
- `photoUrl` is always null; `meta` is only the category.
- A held guest sees no hint that they are held: the contract's `you` has no "approved" flag.
- Rate limits are per address (existing classes); joins are limited per plan (20 per hour). A script can still fill a plan up to `max_members` over time, and no route lets the organiser remove a guest (see open work).
- The huddle engine counts only votes of people who are in, so an out guest's votes stop counting when the plan locks too. Read in the engine code, no test added, engine not changed.
- The database is not the project's Docker stack (see above): stand-ins for `auth`, `realtime`, `storage`, `vault`, apt PostGIS, pgvector 0.8.0 from source, superuser `postgres`.

What is left or risky:
- Decide between this module and `oracle/pguest`'s `modules/guests` (same paths); merge one only. If pguest's is kept, point `guest-plans.test.ts` at its route names and port the extra rules above.
- Done in fix1: `link_gone` and `guest_token_invalid` are in `ErrorCode`; the cast is gone.
- Open work: a guest-removal route (organiser removes a guest; today only SQL does).
- Open work: a guest-approval route (organiser approves a held guest). Until it exists, a join on an approval-needed plan is refused with 409 `join_needs_approval`.
- Open work: a per-address join limit, once the API gets the browser's address it can trust.
- Security review round on guest tokens (review kind for this part): look at `card.ts` (`loadPlan`, `loadGuest`) and the join limit and lock order in `routes.ts`.

Blocked on (only if blocked): nothing.

## Founder said
nothing
