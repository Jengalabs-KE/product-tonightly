Status: blocked
Model and effort I ran as: opus, medium
What I did: Pushed the early hand-over, then checked the Needs. The two files and pnpm are there, but ps34 is not on this branch, so I stopped as the brief says. No code changed.
Files changed: .handover/pt40-build.md
Wiring files touched: none
Tests run and result: none (nothing built; stopped at Step 1)
For the batched server gate: none
Self-check against the brief: not reached (blocked at Step 1)
Known limits: none
What is left or risky: All of T40's "Done when" lines are still to check and build once ps34 is merged. What I saw on this branch's base (main 9c124f4): `apps/api/src/modules/squareup/routes.ts` already has a square-up (collector first, B23's `squareUp()` sums, "only the payer marks their own share paid", collector confirms). The next attempt should start from the ps34 result, not from this base.
Blocked on (only if blocked): ps34 is not on my branch. Where I looked:
- This branch `claude/pt40-build-a1-w8nkhm` starts at 9c124f4 (main on 8 Dec), the same commit as `oracle/pt40`. No ps34 commit and no `.handover/ps34-build.md` on it.
- `oracle/ps34` is at cee1bae, older than main: no ps34 work there.
- `mac/ps34-build-a1` (f4bfdcd) has ps34 slices 1 to 4 (group-flow rules, join and pitch, reminders, venue request and booking caps). Its hand-over still says `Status: started`, and no bill-split slice is there yet. It is not merged to main.
- The architect round pr1 also is not on main (`oracle/pr1`, `claude/pr1-*` branches exist, unmerged), so the group-flow and payments architecture notes are not on this branch either.
- The brief forbids merging another branch in, so I did not take ps34's work over.
Unblock: merge ps34 (with its bill-split slice, or its "Partial:" hand-over) and pr1 to main or `oracle/pt40`, then start a new attempt from there.

## Founder said
nothing
