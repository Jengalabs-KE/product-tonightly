Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 and 2 and minors 3, 4, 5 in `modules/guest` and the contracts, with tests written for each.
The database tests (guest-plans, plans-lifecycle) could NOT run on this Mac: no Docker, and the local Postgres has no PostGIS or pgvector, which the migrations need. The new DB tests are written but never run.
Blocked only on that: run the two DB test files on the server (or any machine with the stack) before merging.

Fix table:
1 (major) | join limit is now 20 per plan per hour, counted under the plan row lock (`plan_guests`, `joined_via = 'link'`, last hour), 429 `rate_limited`; the address-only limit is removed | "21 joins on one plan: the 21st is 429, and a join on another plan still works" (also checks the refused join wrote nothing, and joins older than an hour do not count)
2 (major) | join on a plan with `approval_needed` is refused before anything is written: 409 `join_needs_approval`, "Ask the organiser to add you." | "a join on an approval-needed plan is refused and writes no guest row"
3 (minor) | `loadPlan` treats a plan whose `settings.loop` is not 'v2' as `link_gone` (404) | "a plan that is not on the group loop answers 404 link_gone for card, join, vote and answer" (also name)
4 (minor) | `.handover/plg3g-guest.md` corrected | quoted below
5 (low) | `link_gone` and `guest_token_invalid` added to `ErrorCode`; casts dropped in `card.ts` | contracts test "the typed client reads link_gone and guest_token_invalid as themselves"
The old test "a held guest's answers do not count" now makes the held guest with SQL (the API can no longer create one), so the counting rule stays covered. The old "joins from one address are limited per hour" test was replaced by test 1.

Files changed:
- apps/api/src/modules/guest/card.ts, apps/api/src/modules/guest/routes.ts
- packages/contracts/src/common.ts, packages/contracts/src/guest.ts
- apps/api/test/contract/guest-plans.test.ts, packages/contracts/test/contracts.test.ts
- .handover/plg3g-guest.md, .handover/plg3g-fix1.md
`git diff --stat origin/oracle/plg3g`: 8 files changed, 90 insertions(+), 34 deletions(-); all inside the allowed list.

Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/contracts typecheck`: pass
- `pnpm --filter @tonightly/contracts test`: pass. "Test Files 1 passed (1) / Tests 9 passed (9)"
- `pnpm --filter @tonightly/api typecheck`: pass (after `pnpm install --frozen-lockfile` and building `@tonightly/geo` and `@tonightly/huddle-engine` in this worktree; their `dist` is not committed)
- `pnpm --filter @tonightly/api lint`: pass
- `vitest run test/route-table.test.ts test/coverage.test.ts`: pass. "Test Files 2 passed (2) / Tests 11 passed (11)"
- `vitest run test/contract/guest-plans.test.ts test/contract/plans-lifecycle.test.ts`: NOT RUN (no test database on this Mac, see above)

Self-check against the brief:
- 21st join 429, other plan unaffected: code in `routes.ts` (count inside the lock); test written, not run against a database.
- Approval plan refused, nothing written, plain message: code checks before any insert; test written, not run.
- Non-loop plan is `link_gone` on every guest route: every route goes through `loadPlan`; test written, not run.
- `ErrorCode` has both codes, casts gone, typed client reads them: contracts test passes; API typecheck passes.
- Handover corrected. New lines in `.handover/plg3g-guest.md`: "Rate limits are per address (existing classes); joins are limited per plan (20 per hour). A script can still fill a plan up to `max_members` over time, and no route lets the organiser remove a guest (see open work)." and "Open work: a guest-removal route ...", "Open work: a guest-approval route ... a join on an approval-needed plan is refused with 409 `join_needs_approval`."
- Only listed files changed: diff stat above.

Known limits:
- DB tests not run (see top). Possible risks when they run: the 21-join test sets `max_members = 50` (assumes the column allows it); the non-loop test removes `settings.loop` by SQL.
- Retry-after on the 429 is a fixed 600 seconds (the window is rolling).
- Existing tests that join guests on plans with approval or without `loop = 'v2'` were not searched beyond the ones I edited; plans made by `createPlan` are on the loop.
- No per-address join limit now; it returns with the trusted client address (follow-up, with `GUEST_GATEWAY_SECRET` from pguest2 fix1; this part does not read or set that secret).

What is left or risky:
- NILAY'S DECISION 1 (keep main's `modules/guests`, delete `modules/guest`) is NOT done here. This branch (`oracle/plg3g` base) has only `modules/guest`; `modules/guests` and `contracts/src/guests.ts` exist only on main, use different route names (`guestRoutes`, not `guestPlan*`), and `contracts/src/guests.ts` is not on my file list. The fixes above therefore live in `modules/guest`. At merge, the same rules must be ported to main's `modules/guests/routes.ts` (per-plan join limit, approval refusal, `loop = 'v2'` check, the two `ErrorCode` entries) and `modules/guest` deleted. Route-table test passes here only because main's module is not on this branch. This needs its own part that may touch `modules/guests/**` and `contracts/src/guests.ts`.
- Decision 2 (`GUEST_GATEWAY_SECRET` from the environment, made-up value in test setup or `.env.example`): not touched; `config.ts`, `http.ts`, `limits.ts` and `.env.example` are off my list and belong to pguest2 fix1.
- Open work (also in the guest hand-over): organiser guest-removal route, organiser guest-approval route, per-address join limit.

Blocked on (only if blocked): a database to run `guest-plans.test.ts` and `plans-lifecycle.test.ts`. Looked for: Docker (not installed), Supabase container, local Postgres on port 5432 (no PostGIS, no pgvector, no Supabase roles or schemas; migrations need them).

## Founder said
nothing
