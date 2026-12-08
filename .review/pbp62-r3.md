Round: 3
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

# Review round 3 of pbp62: the conflict resolve

Reviewer: a fresh session that did not write this code. Model: Opus 5.5, effort: high.
Scope: only the resolve diff `git diff 0a4aa185 9cc30ff3`, and what the merge brought into
`apps/api/src/modules/pitches/routes.ts` (`git diff e7ab5c1a 9cc30ff3 -- <that file>`). The rest of `main` was not reviewed.

No new findings. The resolve removed the three marker lines and nothing else. The resolved file is exactly
`main`'s file (cee1bae) plus this task's import and its two `loadCards` calls.

## The four points the resolve had to keep true

1. **No conflict marker left, and both sides' imports stay: MET.**
   `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)( |$)" -- apps packages supabase` prints nothing.
   `pitches/routes.ts:6` imports `loadCards` from `../plans/from-request` (this task).
   `pitches/routes.ts:7` imports `askLimitChecks, makeRoom` from `../plans/list` (from `main`).
   All three are exported at 9cc30ff3 (`from-request.ts:141`, `list.ts:90`, `list.ts:158`) and all three are used.
   Typecheck and lint are clean.

2. **An ended or cancelled event, or a closed place, still cannot be pitched (409, no row), on both paths, before any write: MET.**
   - Group-loop path (`addLoopPitch`): `pitches/routes.ts:110` is the 404 `not_listed` check, then
     `:112` `await loadCards(tx, [...], Date.now(), true)`. Both come before the first write of any kind:
     `makeRoom` at `:143` (it sets the swapped pitch to `replaced`), the pitch insert at `:158`, the plan
     status update at `:162` and `askLimitChecks` at `:164` (it inserts notifications).
   - Older path (`createPitch`, not a loop plan): `:184` is `not_listed`, then `:185` `loadCards(..., true)`.
     Both come before the `replaced` updates at `:209` and `:212` and the insert at `:216`.
   - So a pitch is never withdrawn to make room for a place that is then refused for being ended or closed.
     After `makeRoom` (`:143`) the code has no `throw` before the insert. Any error after it (for example a
     failed insert) rolls back the whole `deps.db.service` transaction, `makeRoom`'s update included.
   - The pure tests in `test/plans-from-request.test.ts` pass (the ended-event refusal among them). The database
     cases are not run here (see below).

3. **`main`'s room-making and limit checks are still called: MET.**
   `makeRoom(tx, planId, userId)` at `:143`, only when the open-vote list is full (`:136-152`, unchanged from `main`).
   `if (row.mode === "open") await askLimitChecks(tx, planId)` at `:164`, after the insert.
   `replacedPitchId` from `main` is still returned by `addLoopPitch` (`:166`) and passed on in the reply (`:177`).
   The other caller, `createLoopPlan` (`plans/routes.ts:624`), reads only `pitch.id`, so the added field breaks nothing
   there (typecheck clean).

4. **Nothing else changed: MET.**
   `git diff 0a4aa185 9cc30ff3 --stat`: `apps/api/src/modules/pitches/routes.ts` 3 deletions (the three marker lines),
   and the new `.handover/pbp62-resolve.md`. `git diff cee1bae 9cc30ff3 -- <routes.ts>` (main's side against the result)
   shows only the `loadCards` import (`:6`), the comment and call at `:111-112`, and the call at `:185`. These are
   this task's lines, word for word as round 2 left them. `git diff e7ab5c1a 9cc30ff3 -- <routes.ts>` (round 2's
   branch against the result) shows only `main`'s import, `replacedPitchId`, the room-making block and
   `askLimitChecks`. Neither side lost a line.

## Where the two sides meet

- Order of checks: listed, then not ended or closed, then plan state and membership, then the per-person rules,
  then duplicate, then full list and room-making, then insert. The refusal for an ended or closed item comes first,
  so it can never follow a swap.
- Return values: `main` added `replacedPitchId`; this task's side did not touch the return. Both are intact.
- No other meeting point in this file.

## Round 2's four findings

1. [minor] `plans/tilly-pick.ts`: outside this diff. Unchanged, still open.
2. [minor] `plans/repeat.ts`: outside this diff. Unchanged, still open.
3. [low] `pitches/routes.ts`, `loadCards` before the member and plan-open checks: the resolve did not change it.
   The calls are now at `:112` (before `requireMember` at `:114` and `isOpen` at `:117`) and `:185` (before
   `requireMember` and `requireOpen` at `:188-189`). Still the same low, not counted again.
4. [low] `plans/routes.ts` older create path wording: outside this diff (the call is now at `plans/routes.ts:624`
   after the merge). Unchanged, still open.

## Rules

- The repo's `CLAUDE.md`: the resolve diff has no secrets, no personal data, no hard-coded paths and no AI vendor
  name (searched `pitches/routes.ts` and `.handover/pbp62-resolve.md` at 9cc30ff3).
- No `main` change: `origin/main` is at 5da80a5, and the resolve commit 6c1d9ef is not in it.
- No workflow change: `git diff e7ab5c1a 9cc30ff3 --stat -- .github` prints nothing. No GitHub Actions run by this review.

## Tests run by this review

8 Dec 2026, about 22:29 UTC, on this branch (9cc30ff3 plus this report and the hand-over only).
`pnpm install --frozen-lockfile` ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not run).
All 1192 packages were linked, and every check below ran. The resolve part saw the same.
- `pnpm --filter ./packages/geo --filter ./packages/huddle-engine build`: done, both.
- `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)( |$)" -- apps packages supabase`: prints nothing (pass).
- `pnpm --filter @tonightly/api typecheck` (`tsc --noEmit`): pass, no errors.
- `pnpm --filter @tonightly/api lint` (`eslint .`): pass, no errors.
- in `apps/api`: `TEST_DB_REUSE=1 timeout 900 npx vitest run test/plans-from-request.test.ts test/route-table.test.ts`:
  pass. `Test Files  2 passed (2)`, `Tests  30 passed (30)`.

Not run, need a database (none in the cloud session). Not claimed as passed:
- `apps/api/test/contract/plans-from-request.test.ts`
- `apps/api/test/contract/plans-list.test.ts`
- `apps/api/test/contract/plans.test.ts`
