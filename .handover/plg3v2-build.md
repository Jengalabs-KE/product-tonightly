Status: finished
Model and effort I ran as: sonnet, high
What I did: Built `plans/card.ts` with the four card lines (What changed, Who's waiting on whom, Your say counted, head count line). `loopView` now takes the caller's ID and returns them as `loop.card`.
Added the `PlanCard` shape to `PlanLoop` in the contracts (optional field), and wrote 13 tests in `plans-card.test.ts`.
G3-PARTS section "plg3v2" (branch `oracle/g3split`) matches the context pack: same goal, same three files, no G2 change.

Files changed:
- apps/api/src/modules/plans/card.ts (new)
- apps/api/src/modules/plans/loop.ts (import; `loopView(tx, planId, callerId)` adds `card`; `lockLoop`'s `plan_changes` insert uses `clock_timestamp()` so "latest" is well defined, see risky below)
- apps/api/src/modules/plans/read.ts (passes `userId` to `loopView`)
- packages/contracts/src/plans.ts (new `PlanCard`, `card: PlanCard.optional()` on `PlanLoop`)
- apps/api/test/contract/plans-card.test.ts (new)
- .handover/plg3v2-build.md
Wiring files touched: read.ts, packages/contracts/src/plans.ts (and the few lines in loop.ts above). `read.ts` was the only other caller of `loopView` (grep over apps and packages).

Tests run and result (database: local Postgres 16 in the container, see "Known limits"):
- `pnpm install --frozen-lockfile`: ok. `@tonightly/geo` and `@tonightly/huddle-engine` built with `pnpm --filter ... build` (turbo fails here with "Exec format error").
- `pnpm --filter @tonightly/api typecheck`: pass (no errors). `pnpm --filter @tonightly/api lint`: pass.
- `pnpm --filter @tonightly/contracts typecheck`: pass. `lint`: pass. `test`: pass, Test Files 2 passed, Tests 12 passed (12).
- `npx vitest run test/contract/plans-card.test.ts test/contract/plans-lifecycle.test.ts test/privacy/no-leak.test.ts test/route-table.test.ts` in apps/api: pass, Test Files 4 passed (4), Tests 43 passed (43). `plans-card.test.ts` alone: 13 passed (13).
- Wider run `test/contract test/privacy test/guests`: Test Files 1 failed | 18 passed (19), Tests 3 failed | 218 passed (221). The 3 failures are all in `test/contract/linkouts.test.ts` ("4 different people on one IP...", "people who can't be made up are not capped...", "25 `v` people on one IP..."). They fail the same 3 ways with my source changes reverted to the base commit ad6fffa, so they are not mine and I did not touch them.
- No GitHub Actions run.

Self-check against the brief (each is a test in `plans-card.test.ts`):
- Latest `plan_changes` line shows, a newer replaces it: test "shows the latest plan_changes line..." (starts "Started in Simple mode.", then "Head count: 5." after `updatePlan`, then a later row inserted by SQL wins). A row with no summary shows a plain fallback line (second test).
- Head count line counts members, light guests and named guests apart, only in and approved: test "counts members, light guests and named guests apart..." (a guest who is out, one invited, one not approved, and a member who is out are not counted; result members 2, light 1, named 2, total 5).
- Head count set by hand shows as the total: test "with a head count set by hand..." (total 8, `setByHand` true, line "8 going (set by hand): ...", and `loop.headCount` is 8).
- Named guest without "they know" counted, never named: test "counts a named guest without they know but never names them" (the guest's first name is absent from the whole card JSON for the organiser and for the adder).
- "Who's waiting" names nobody behind a Pass, a Can't or a budget: test "names nobody behind a Pass, a Can't or a budget" (one friend passed, one has a Can't with a reason, one has a budget, one has not replied; none of their names, nor the reason text, appear in any member's card).
- "Your say counted" only to a caller who voted or picked, nothing about others: test "shows only to a caller who has voted or picked..." (null before voting; Zuri's pick changes nobody else's view; later votes show only own counts).
- Person not yet in the Plan (`invited`) sees no new first names: test "a person not yet in the Plan sees counts and no first names" (organiser, friend, light guest, named guest and the viewer's own name are absent; the same Plan read by a joined friend does name the organiser).
- Shape D and a Plan with no changes, no guests, no votes return without errors: tests "a shape D plan returns the view with its card" and "a Plan with no changes, no guests and no votes...".
- "Booked for" only when status is `booked`: extra test "says Booked for only when the Plan is booked" (locked and booking say "N going").
- Hand-over `Status: finished` and pushed: yes.

Known limits:
- The database was not the project's Supabase stack. Docker is not here, so I installed Postgres 16 with PostGIS (apt) and pgvector 0.8.0 (built from source; it needs 0.7+ for `sparsevec`, apt has 0.6). I stood in for the Supabase-managed schemas (`auth`, `storage`, `vault`, `realtime`) with small stubs, then applied all 48 migrations in order. This is enough for these tests; it is not the exact `test-db.sh` setup, so run the four test files once on the server too. The container has `TEST_DATABASE_URL` set to an unrelated database (port 5432); I overrode it for my runs and never touched that database.
- The pgvector source was a public clone from GitHub as a build tool; no other repository was read.
- Nothing is rendered in an app yet; the lines are in the API view only. No mobile or web screen reads `loop.card` (not in this part).

What is left or risky:
- My wording and choices (the spec gives no more detail):
  - "Who's waiting": while the Plan is open: "Waiting for N more replies, then {organiser} locks the plan." where N counts approved members and guests still `invited` (a count, never who). With no replies pending: "Waiting on {organiser} to lock the plan." Locked (not by "outside"): "Waiting on {organiser} to book." Booking: "Waiting for the venue to confirm." Booked, happened, cancelled, expired: no line. `{organiser}` is the organiser's first name for a caller who is `in`, "you" for the organiser, and "the organiser" for anyone else. A friend is never named. Risk: with N = 1 someone who knows the invite list could guess who has not replied; N is about replies to the invite, not about votes, Pass, Can't or budgets. If the founder wants it hidden under a threshold, that is a one-line change in `card.ts`.
  - "Your say counted": `yourSay` is null unless the caller has a vote or pick on an active place. Line: "Your pick counted." (all picks) or "Your say counted: N places." Counts only the caller's own rows; no place names or IDs.
  - Head count line: "N going: A joined here, B added by Wanjiru" (members plus light guests are "joined here"; named guests are "added by <adder>"). With a head count set by hand: "N going (set by hand): ...". Only a `booked` Plan says "Booked for N". The adder is named only for a caller who is `in`, and only when the adder is in the Plan themselves ("you" if it is the caller); otherwise "a friend". A caller who is `maybe`, `out` or `invited` gets no first names (counts only). Strictest reading of 1.10; say if `maybe` should see names.
  - "What changed" carries `what`, the stored `summary` and the time, but not who made the change. All current summaries are fixed text with at most a place name, no person names.
- `lockLoop`'s `plan_changes` insert now sets `created_at = clock_timestamp()`. Reason: a shape D Plan writes a "mode" row and a "lock" row in one transaction with the same `now()`, so "latest" would be a coin flip. The `plan_changes` inserts in `routes.ts` (head count, create) were not touched (not in my list); those are in their own transactions or are followed by the lock insert, so ordering is correct today. If a later part writes two changes in one transaction outside `loop.ts`, it should do the same.
- plg3x and plg3v1 also edit `loopView`/`contracts/src/plans.ts`. My edit there is one added line in the return of `loopView`, one import, the new `PlanCard` schema above `PlanLoop`, and one optional field in `PlanLoop`. A merge conflict, if any, is a trivial keep-both.
- Notification types: none used. No TODO for plg3n2 needed.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
