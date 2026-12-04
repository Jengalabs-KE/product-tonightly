Check: 2
Fixed: 0
Still open: 1
Tests: fail

Interim. The API contract test has not run yet (database set-up under way), so "fail" stands until it passes.

Read: `git diff 4111f572 0ac0b616` (decide.ts, types.ts, loop.ts, open.test.ts, plans-cant.test.ts),
`.handover/plg3k-fix2.md`, `.review/plg3k-r2.md`, the `plan_cants` table and its guard trigger
(`supabase/migrations/20261204130000_g2_01_group_loop.sql:202-248`) and `overrideCant` in `cant.ts:141-154`.

Verdict on the round 2 major: the reported case and every guest-flag path are fixed. One path of the same defect is
still open: the organiser's Remove on a place a member flagged first and the organiser then kept still jumps the
queue and puts back a place already removed (S4 below).

Probe of `applyStep1` (built `dist`, throwaway script outside the repo; `removedAt` set as loop.ts sets it):
- S1, round 2's case: removed [b], list [a, c], 1 note. Fixed.
- S2, Remove at 13 on a place a guest flagged at 11, after a member removal at 12: removed [a], list [b, c]. Fixed.
- S3, Remove, Keep, Remove on a guest-flagged place (the trigger moves `overridden_at` to the last change):
  B removed at 14 stays removed after the second Remove at 15; C held with a note. Fixed.
- S4, member m1's Can't on C at 12 (C off), organiser Keeps C at 13 (C back), m2's Can't on B at 14 ("Done. This
  place is off the list."), organiser Removes C at 15 with the list at 2: removed flips from [b] to [c], list from
  [a, c] to [a, b]. B comes back and C vanishes. Still open.

Tests run so far:
- `pnpm --filter @tonightly/huddle-engine exec vitest run test/v2`: 6 files, 79 passed.
- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: 2 files, 16 passed.
- `plans-cant.test.ts`: not run yet.
