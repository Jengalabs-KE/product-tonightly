Check: 1
Fixed: 0
Still open: 2
1. [still open] major, loop.ts K8: the code looks right on reading (`loadLoop` sets `plan.cutoffOverride` to the capped cutoff when a hold is live, so `lockStep` and `isAtLockConfirm` see it), but the database tests have not run yet.
2. [still open] major, walk-in places: the code looks right on reading (`loopView` returns `walkIn` from the newest `plan_walkin_offer` row while the plan is `locked`), but the database tests have not run yet.
Tests: not run yet (first pass, reading only)

## Notes from reading (first pass)

- Base: newest review is `.review/plg3x-r1.md` (commit 7bfec43); no newer `plg3x-r*` file.
- K8: the override lives only on the in-memory `v2.Plan`. Nothing writes `plan.cutoffOverride` back to the database. `settleLoop` stores `deadline` only when `custom_deadline` is not set, and it stores the same capped value as before (`loopTimes` already capped it). The engine reads `cutoffOverride` only in `cutoffOf`. `holdOffer` returns `has_hold` before it reads `cutoffOf`, so the override does not change the offer. Shape D: `cutoffOf` returns undefined, so nothing is set. No-hold plans: `liveHold` is null, so nothing changes.
- Walk-in: `loopView` runs inside `deps.db.service` (`read.ts`), so the `notifications` own-row policy does not hide the offer row from a member who is not a host. `walkIn` holds only place ids and a booking id. Anyone who can read the plan sees it. That breaks no rule I can find: the places are public venues, and plan members already see the plan's booking state.
