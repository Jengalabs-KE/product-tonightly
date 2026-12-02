Status: finished
Model and effort I ran as: sonnet, high

What I did: Wrote the guest plan-link routes `GET /guest/plans/:linkCode`, `POST .../join`, `PUT .../vote`, `PUT .../answer`, `PUT .../name`, with guest tokens in the header `x-guest-token` (contract, module, mount line, 25 contract tests).
A token opens one plan. A closed plan, a switched-off link, a reset link or a garbled code is refused (404, 401 or 409). The card never holds a phone number.
Brought in `oracle/p12life` code (first commit) and the G2 migrations from `oracle/p11schema` (second commit), unchanged, so the tests run on the real schema.

Files changed:
- New: `packages/contracts/src/guest.ts`, `apps/api/src/modules/guest/card.ts`, `apps/api/src/modules/guest/routes.ts`, `apps/api/test/contract/guest-plans.test.ts`, `.handover/plg3g-guest.md`.
- Edited (one or two lines each): `packages/contracts/src/index.ts`, `packages/contracts/src/routes.ts`, `apps/api/src/app.ts` (mount line, plus `x-guest-token` in the CORS allow list).
- Copied unchanged from other branches (commits 2 and 3): p12life: `apps/api/src/modules/{pitches/routes,plans/{engine,lock,loop,read,routes},votes/routes}.ts`, `apps/api/src/worker/handlers.ts`, `apps/api/test/contract/plans-lifecycle.test.ts`, `packages/contracts/src/plans.ts`. p11schema: `supabase/migrations/20261203140{0,1,2}00_g2_0{1,2,3}_*.sql`.

Tests run and result (local Postgres 16 on port 54422 with PostGIS and pgvector; all 46 migrations applied; Docker is not in this cloud session, so I built the database by hand, see Known limits):
- `pnpm --filter @tonightly/contracts typecheck`: pass. `test`: `Test Files 1 passed (1)`, `Tests 8 passed (8)`. `lint`: pass (no output after `eslint .`).
- `pnpm --filter @tonightly/api typecheck`: pass. `lint`: pass.
- API full suite, `vitest run` (TEST_DB_REUSE=1, fresh database): `Test Files 21 passed (21)`, `Tests 240 passed (240)`. That includes the new file (25 tests), `route-table.test.ts`, `coverage.test.ts` and p12life's `plans-lifecycle.test.ts` on the G2 schema.
- `guest-plans.test.ts` alone: `Tests 25 passed (25)`.
- No base failures to report.

Self-check against the brief:
- GET by link code returns the plan, options, counts, no phone numbers: test "GET by link code > returns the plan, its options and counts, and no phone numbers" checks the key list of the card, the organiser's made-up phone, and a phone-shaped regex against the whole JSON. Counts are `null` until the guest votes: test "shows totals only after the guest has voted".
- Join, vote, answer out and name each work with the guest token: tests "join: no phone, no code, no account ...", "vote (Simple) ...", "vote (open) ...", "answer: in and out ...", "name: sets the first name ...". Each goes through the typed client (`guestPlanJoin`, `guestPlanVote`, `guestPlanAnswer`, `guestPlanName`, `guestPlanGet`), which checks the response against the contract. Database rows are checked too (token stored as hash only, no `plan_members` row).
- Answering out clears the pick and their votes stop counting: tests "answering out > clears the guest's pick, and their votes stop counting for everyone" (pick row gone, other guest's totals, `inCount`, names and the organiser's `planTotals` all drop), "... open votes stop counting while out and count again once back in", "a member who is out is left out of the totals too".
- Token for plan A refused on plan B: test "a token for plan A is refused on plan B, on reads and on every change" (401 on all five routes, nothing written on B). Also: malformed, made-up, organiser's sign-in token, removed guest, and a token from before a link reset are all 401.
- Closed plan or link off refuses every write: tests "a locked plan still reads (with the winner) and refuses every write" (join, vote, answer, name: 409 `plan_closed`, rows unchanged), "a cancelled plan is gone", "a link turned off refuses every call, including a guest who joined earlier" (404 on all, rows unchanged, works again when turned back on).
- Garbled link code gets 404, not a stack trace: test "a garbled link code > is 404, not a stack trace, on every route" (8 bad codes on all 5 routes: body is `link_gone`, and the body is checked to hold no stack, SQL or file path); also a party link and an unknown but well-shaped code.
- Names of tests are above; each "Done when" line has at least one.
- Hand-over `Status: finished`, pushed.

Differences from the page's contract (pguest `contract.ts`) and from `oracle/pguest`:
- Shapes: the card, join result and the five calls are the same fields and paths. Error codes `link_gone` and `guest_token_invalid` are sent as the page expects, but they are not in `ErrorCode` (`packages/contracts/src/common.ts` is not my file; pguest adds them there). I cast them in `card.ts`; once pguest's `common.ts` lands, drop the cast. With the typed client an unknown code reads as `internal` (the message and status are kept), so my tests check these two codes with raw requests.
- `oracle/pguest` (fix4) already holds a second implementation of these exact routes (`modules/guests`, `contracts/src/guests.ts`, route names `getGuestPlan`, `joinGuestPlan`, ...). Mine uses the same paths, so merging both fails the route-table test (duplicate method and path). The Mac must keep one. I used different names for everything (`guestPlan*` routes, `GuestPlan*` types, `modules/guest`) so only the paths collide. My version differs from pguest's: link off stops tokens on every call (pguest's writes did not check it), a closed plan refuses join as well, pitches must be active, token header is validated and a bad one is 401 on reads too, tokens from before a link reset die, a join limit per address (20 per hour), plan row locked before changes, held (unapproved) guests do not count, an out guest's `mine` is hidden, and the winner's `why` line is read from the stored result.
- Deliberate departure from "closed plan refuses every write": an RSVP plan (shape D) is locked from the moment it is shared, so join, answer and name keep working on it while it is decided (votes stay closed, as for members: `setMyState` is also allowed after the lock). Test: "a plan with one place (RSVP) takes no option votes: just in or out". Every other locked, booking or booked plan refuses all writes. Reviewer: please confirm or tell me to drop the exception.

Known limits:
- The database was not the project's own Docker stack. I built Postgres 16 locally (PostGIS, pgvector 0.8 built from source) and stood in for Supabase's `auth`, `realtime`, `storage` and `vault` schemas with small stubs (`auth.uid()` reads the JWT claims, `realtime.send` writes a row). All 46 migrations applied without edits and the whole API suite is green on it, but the server's real run is still worth doing (`pnpm --filter @tonightly/api test:db` then `vitest run`).
- The shell had a leftover `TEST_DATABASE_URL` pointing at another project's database (`transport_os_test`, port 5432). One early run used it by mistake; every query failed on missing tables and nothing was written. All runs above override it with the local database.
- Slots (shapes B and C, time votes) and Can't are not on the guest routes: a guest cannot vote on time slots yet. On `pick_time` and `rsvp` plans the vote route is refused with 409.
- `photoUrl` is always null and `meta` is only the category (no licensed photos or prices in the schema yet).
- A held guest (organiser approves joins) sees no hint that they are held: the contract's `you` has no "approved" flag. Adding one needs the page too.
- Rate limits are per address (existing classes plus the join limit); no per-link limit beyond `max_members`. A script behind many addresses could still fill a plan; the organiser can remove guests.
- The huddle engine counts only votes of people who are in (read in `packages/huddle-engine/src/v2/decide.ts`: `latestVotes` and `latestPicks` keep voters who are in), so an out guest's votes stop counting when the plan locks too, not only on the card. I read this, I did not add a test for it, and I did not change the engine.
- I made two small test-file edits with a one-off Python snippet instead of the Edit tool (replaced a few lines in `guest-plans.test.ts`); no other file was written that way.

What is left or risky:
- Decide between this module and `oracle/pguest`'s `modules/guests` (same paths). Merge exactly one; if pguest's is kept, my tests in `guest-plans.test.ts` can be pointed at its route names, and the extra rules above (link off, reset, join limit, plan lock) should be ported.
- `common.ts`: add `link_gone` and `guest_token_invalid` to `ErrorCode` (pguest has this) and drop the cast in `apps/api/src/modules/guest/card.ts`.
- Security review round on guest tokens: the points to look at are in `card.ts` (`loadPlan`, `loadGuest`) and the join limit and lock order in `routes.ts`.

Blocked on (only if blocked): nothing.

## Founder said
nothing
