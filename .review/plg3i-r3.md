# Review plg3i, round 3: the main-merge conflict resolution

Reviewer: a fresh review session (Opus 5.5, effort high). It did not write this code.
Scope: the merge 189d9975 (parents d6b40ce8 = task, 69504b0e = main, merge base 801de84d), its
resolution ab75c4e7 (part resolvm), branch head 25c8020b. One file: `apps/api/src/modules/guests/routes.ts`.
Nothing else in the task was re-reviewed.

Round: 3
Findings: 1
Blockers: 0
Majors: 0
1. [low] apps/api/test/contract/plans-slots.test.ts:345 No committed test covers a guest's slot tap, slot clear or "out" on a plan that has happened (only the locked case at line 365 is tested). The code is right (checked below with a scratch test), but the meeting point of the two sides has no guard. Suggested fix: add one case: lock a "when?" plan, move `agreed_window` near now, guest says "We're here", then `answerGuestSlots` with a slot and with `[]`, and `answerGuestPlan` out, each 409 plan_closed with the slot answer row kept.
Tests: pass
Verdict: minors only

## What was checked

### 1. Both sides' behaviour is kept

- `git diff 189d9975 ab75c4e7 -- . ':!.handover'`: the only change is in the import block. The three
  marker lines go and both import lines stay. Nothing else changed.
- `git diff 69504b0e ab75c4e7 -- routes.ts` (what the task side adds over main): the `happened` import
  and the `hereGuestPlan` handler. This is exactly the task side's change from the merge base
  (`git diff 801de84d d6b40ce8`). Nothing of main's was lost.
- `git diff d6b40ce8 ab75c4e7 -- routes.ts` (what main adds over the task side): the `slots` import,
  `slots` on the card (`buildCard`, `slotsOf`), the `"slots"` branch in `asGuest`,
  `answerGuestSlots`, and `clearSlotAnswers` on "out". This is main's whole change from the base.
  Nothing of the task's was lost.

Where the two sides meet without a marker (read line by line, then run):
- Slot tap or clear on a happened plan: `asGuest(..., "slots")` throws `over()` (409 plan_closed) on
  `happened` (line 250), before any write. Main already had this line, since the `happened` status
  existed at the merge base.
- "Out" on a happened plan, which would call `clearSlotAnswers`: `takesAnswers` leaves out
  `happened`, so `asGuest(..., "answer")` throws `over()` first (line 252). Slot answers stay as the record.
- "In", join, claim, rename on a happened plan: refused by `takesIn` / `takesAnswers` (lines 269, 349, 252).
- Votes on a happened plan: `over()` (line 245).
- "We're here" on a slot plan: the lock stores the winning slot as `agreed_window` (`agreeSlot` in
  `plans/slots.ts`), and `nightHasOpened` reads `lower(agreed_window)`, so the night opens from the
  agreed slot. The card after "We're here" still shows the slots (`buildCard` runs `slotsOf` for any status).
- Scratch test (written, run, deleted, not committed): a guest on a `pick_time` plan taps a slot, the
  organiser locks, the agreed window equals the winning slot, "We're here" is refused as too early,
  then works once the window is moved to start in an hour (status `happened`, the slot still shows
  as theirs). After that a slot tap, an empty clear and "out" are each 409 plan_closed, one slot
  answer row stays, and the guest stays in. Passed.

### 2. No conflict marker left

`git grep -n -E "^(<<<<<<<|=======|>>>>>>>|\|\|\|\|\|\|\|)( |$)"` at 25c8020b prints nothing.

### 3. Every imported helper exists, with the right signature, and is used

- `markHappened(tx, { planId, userId, evidence })` (plans/happened.ts:29): used at line 385 with
  `userId: null, evidence: "self"`.
- `nightHasOpened(tx, planId)` (happened.ts:43): used at line 384, under the plan row lock.
- `hasSlots(shape)` (plans/slots.ts:18): used at lines 176 and 249.
- `answerSlots(tx, planId, who, slotIds)` (slots.ts:70): used at line 324 with `{ guestId }`.
- `clearSlotAnswers(tx, planId, who)` (slots.ts:92): used at line 338 with `{ guestId }`.
- Both routes (`answerGuestSlots`, `hereGuestPlan`) are in `packages/contracts/src/guests.ts`.
  Typecheck and lint pass.

### 4. Rules

- No secrets or client data in the diff. The diff touches no `main` branch and no workflow.
- No vendor name in the resolution's code or hand-over.

## Tests (this session, in this container)

- `pnpm install --frozen-lockfile`: packages installed; pnpm then stopped on ERR_PNPM_IGNORED_BUILDS
  (esbuild, sharp build scripts), as for resolvm. No lockfile change.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build`: pass.
- `timeout 900 pnpm --filter @tonightly/api run typecheck`: pass, no errors.
- `timeout 900 pnpm --filter @tonightly/api run lint`: pass, no errors.
- Database: started `dockerd` here, then `pnpm db:start` with only the database service (the other
  Supabase services left out with `-x`); all migrations applied. The test setup built `tonightly_api_test` from 63 migrations.
- `timeout 900 pnpm --filter @tonightly/api exec vitest run test/guests/guest-routes.test.ts
  test/guests/guest-rules.test.ts test/guests/window.test.ts test/contract/plans-guests.test.ts
  test/contract/plans-happened.test.ts test/contract/plans-slots.test.ts`: 6 files, 87 tests, all pass.
- The scratch test above: 1 test, pass (not committed).

## Note outside this scope (not counted as a finding)

The collect merge 25c8020b has the message "Merge claude/plg3i-resolvm-a1-ojl823 into oracle/plg3i",
which names the AI vendor in a commit message (CLAUDE.md rule 8, decision 146). The name comes from
the session branch the orchestrator assigns, not from the resolution. History is not rewritten
(no force-push). The collect step could word its merge messages without the branch name.
