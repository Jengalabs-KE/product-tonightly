Check: 2
Fixed: 0
Still open: 1
Tests: pass

Reviewed: `git diff 4111f572 0ac0b616` (decide.ts, types.ts, loop.ts, open.test.ts, plans-cant.test.ts),
`.handover/plg3k-fix2.md` and `.review/plg3k-r2.md`, read against the `plan_cants` table and its guard trigger
(`supabase/migrations/20261204130000_g2_01_group_loop.sql:202-248`) and `overrideCant` (`cant.ts:141-154`).

## Verdict on round 2's major (removal order)

Partly fixed, so still open. The reported case and every guest-flag path are fixed: a guest flag no longer sets a
place's turn in the queue. One path of the same defect is left: the organiser's Remove on a place that a member
flagged first and the organiser then kept still jumps the queue and puts back a place already removed.

1. [major, still open] packages/huddle-engine/src/v2/decide.ts:159 and :165
   The removal time is the earlier of the first member Can't and the Remove time. A member Can't that the organiser
   overrode with Keep still counts, so a later Remove goes into the queue at that old time.
   Case, run through the real API (throwaway test outside the repo, 3 places, floor 2):
   - m1 taps Can't on C: "Done. This place is off the list." List [A, B].
   - The organiser keeps C. List [A, B, C].
   - m2 taps Can't on B: "Done. This place is off the list." List [A, C].
   - The organiser taps Remove on C. The view already said `canRemove: false` for C, but `overrideCant` accepts it
     (as `plans-cant.test.ts:322` expects, "held at 2"). Result: list [A, B]. B is back, C is gone, and the floor note
     says B "stays".
   So m2 was told B is off, and B comes back, against "Removals in the order the first Can't arrived, so the floor is
   fair to time". Same symptom as round 2's finding ("the organiser's Remove ... jumps the queue and puts back a
   place already removed"), reached through a kept member Can't instead of a guest flag. The old code did the same
   here; the fix did not close this path.
   Fix: either refuse Remove while the list is at the floor (`overrideCant` does not check `canRemove`; change the
   test at line 322 to expect the refusal), or stop a member Can't that came before a Keep from setting the place's
   removal time. The second needs the Keep time, because the trigger overwrites `overridden_at` on each change.
   With the list above the floor every unkept member Can't is already removed, so the order cannot change the
   result. That means the first option closes this path.

## Probe of `applyStep1` (built `dist`, throwaway script outside the repo; `removedAt` set as loop.ts sets it)

- S1, round 2's case (guest flags C; b's Can't on A kept; c's Can't removes B; organiser's Can't on C): removed [b],
  list [a, c], 1 note. Fixed.
- S2, Remove at 13 on a place a guest flagged at 11, after a member removal at 12: removed [a], list [b, c]. Fixed.
- S3, Remove, Keep, Remove on a guest-flagged place: the trigger moves `overridden_at` to the latest change, so
  B (removed at 14) stays removed after the second Remove at 15, and C is held with a note. No stale time. Fixed.
- S4, the case in finding 1: removed flips from [b] to [c]. Still open.
- Equal times: ties go to place id order, as before. A repeated Remove keeps its first time (the trigger changes
  `overridden_at` only when `override` changes). Floor of 2 holds in every case.
- Not counted (the same before the fix): a row inserted after a Remove carries no override and no time. If the only
  guest whose row carries the Remove time goes "out", the place falls back to a later guest's flag time and can
  swap with a member removal. It needs a guest to leave, and that drops a Can't anyway.

## loop.ts (look-for 2)

Correct. `overridden_at` is read and camel-cased like `created_at`. A null override and Keep set no `removedAt`. Only
"remove" with a time does. Every row of the place that had the Remove carries the time. `Date.getTime()` matches `at`.

## The new tests and line 178 (look-for 3)

- Both new engine tests fail on the old code: the guest flag at 11 put C first, so the old code removed [c] where
  the tests expect [b] and [a]. They pass now.
- `plans-cant.test.ts:178-179` ("2 people") is right, not bent to pass: a member and a guest tapped Can't on KA and
  the organiser kept it, and round 2 accepted major 2's rule that the count is members plus guests (`decide.ts:178`).
  The guest-only case at line 195 still expects "1 person".
- Nothing beyond the fix changed, apart from the `const s = await` tidy that round 2 asked for (its minor 6).

## Tests run (each under `timeout 900`)

- `pnpm --filter @tonightly/huddle-engine exec vitest run test/v2`: 6 files, 79 passed.
- `pnpm --filter @tonightly/contracts exec vitest run test/cant.test.ts test/guests.test.ts`: 2 files, 16 passed.
- `apps/api`: `TEST_DB_REUSE=1 npx vitest run test/contract/plans-cant.test.ts`: 1 file, 18 passed.
  Database: local Postgres 16, PostGIS 3.4.2, pgvector 0.8.0 built from source, stand-in auth, storage, realtime
  and vault schemas and roles, all 62 migrations applied. The set-up is outside the repo.
- The throwaway S4 API probe (not in the repo) fails as finding 1 describes. It is not one of the listed tests.

Verdict: fix needed (finding 1).
