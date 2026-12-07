# Review plg3s2b, check 2 (after round 2 and the merge of main)

Check: 2
Fixed: 0
Still open: 2
Tests: pass

Reviewer: a fresh session that did not write this code and did not resolve the conflict. Model opus, effort high.
Report only; nothing fixed. Round 2 had no blocker or major, so Fixed counts none. Both open findings are minors
that come from the merge (main's new cancel and re-open code meeting this branch's asks), not from the resolved hunk.

1. [minor] apps/api/src/modules/plans/close.ts:140 "Re-open the vote" (main's `reopenLoop`) stops every timer of the plan, the `repick_ask_lapse` timers too, and clears `repick_close_at`, but leaves open re-pick asks `open`. Nothing lapses them: the asker is never told, K17 ("the ask lapses 30 minutes after it") does not happen, and after the plan locks again the organiser sees the old ask as an open group on the new decision and can Keep it. Re-open is a natural answer to an ask. It ends only if a later ask's timer runs `lapseAsks`, which then lapses the old one. No wrong place is chosen. Fix: in `reopenLoop` (and before `stopAllTimers`), close open asks as `lapsed` (or a new closed state) and tell each member who asked, as the swap does in `repickLoop` (loop.ts:384-395).
2. [low] apps/api/src/modules/plans/close.ts:88 Cancel (main's `closePlan`) also stops the `repick_ask_lapse` timers and leaves open asks `open` on a cancelled plan, so the asker's own ask reads "open" for good. Keep is refused there, so nothing else follows. Fix: close the open asks in `closePlan` as in finding 1.

## The conflict resolution: right

The resolved `lockLoop` (`git diff de393a99 cefad2c8 -- apps packages services`) removes only the four marker lines and
the second `const changed` from the branch side. Result:

- `const changed` is declared once, at loop.ts:275, before `const slot` (loop.ts:279), which needs it.
- The K16 comment and `const closeAt = await repickCloseAtFor(...)` (loop.ts:295-296) stay right before the
  `update public.plans` that writes `repick_close_at` (loop.ts:297-299).
- Against the branch parent (`de393a99^1`): the only removed lines are the old one-line `why`, the old `reasons`,
  `counts`, change-line and message lines, all replaced by main's slot-aware versions, and the moved `const changed`.
  Nothing of the branch is lost.
- Against the main parent (`de393a99^2`): only additions (the `repickCloseAt` field, `repickCloseAtFor`, `bookingFacts`,
  `lockInfo`, `repickAsksOn`, `lockedAt`, the `repick_close_at` write, the swap's ask closing and lapse-timer stop).
  Nothing of main is lost.

## Step 1 checks

- Conflict markers: `git grep -nE "^(<<<<<<< |=======$|>>>>>>> |\|\|\|\|\|\|\| )"` printed nothing.
- Every lock writes `repick_close_at`: `lockLoop` is the only group-loop lock (the other `status = 'locked'` write is
  the older B09 path in lock.ts:110). `closeAt` is computed with no condition and written in the same update, so a
  swap (`repickLoop` calls `lockLoop`) writes it too. Re-open (main) sets it back to null, and the next lock writes it again.
- A lock that is not a change still agrees the slot: `const slot = changed ? null : await agreeSlot(tx, loop)`.
- `changed` and `slot` are used in `why` (`slot`), `reasons` (`slot.line`), `counts` (`slot.counts`), the change line
  (`changed`, `slot.line`), the message (`changed`, `slot.line`) and the notification type (`changed`).
- Round 2's lapse fix: `git diff ea42438 cefad2c8 -- apps/api/src/modules/plans/repick.ts` is empty; `askDueAt`,
  `planAskLapse`, `createAsk` and `lapseAsks` are as round 2 passed them. The worker handler and the two test files
  are unchanged too.
- Other spots the merge touched in this area: routes.ts and the contracts merged cleanly with no overlap (main's
  slots, cancel and buzz routes; the branch's ask routes). No migration clash: the branch adds no migration.

## Tests this check ran

- `pnpm install --frozen-lockfile`: every package in place, then it stopped on ignored build scripts (esbuild, sharp),
  as in round 2. The tests did not need them.
- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`: done (turbo not needed).
- apps/api `TEST_DB_REUSE=1 timeout 900 npx vitest run test/plans-repick-pure.test.ts`:
  `Test Files  1 passed (1)`, `Tests  15 passed (15)`.
- apps/api `pnpm run typecheck` (`tsc --noEmit`): clean, so `const changed` is declared once in `lockLoop` (a second
  declaration in the same block would fail with "Cannot redeclare block-scoped variable").
- apps/api `pnpm run lint` (`eslint .`): clean.
- Database tests, not run: no database (no Docker daemon; nothing answers on port 54322):
  - `test/contract/plans.test.ts`: not run: no database
  - `test/contract/plans-lifecycle.test.ts`: not run: no database
  - `test/contract/plans-slots.test.ts`: not run: no database
  - `test/contract/plans-timers.test.ts`: not run: no database
  - `test/contract/plans-repick-asks.test.ts`: not run: no database
  - `test/scenarios/shapes-bc.test.ts`: not run: no database

  These are the tests that would exercise the resolved `lockLoop` end to end (slot agreed at lock, `repick_close_at`
  written, swap). Run them on jenga-cloud before the merge.
