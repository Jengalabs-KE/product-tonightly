Round: 1
Findings: 10
Blockers: 0
Majors: 1

Part: plmin1 fix1, the sweep of 14 minor findings in the plans card, cancel and re-open, and guest reset.
Reviewed: `origin/main...origin/oracle/plmin1` at a6d6994850a99b7179188e6102a0a5a237121ce5 (forked from main at
801de84d). Builder commit 3338eba, plus the orchestrator's merge a6d6994. Hand-over read: `.handover/plmin1-fix1.md`.
The source of each original finding was read on its branch: `.review/plg3g2-r1.md`, `.review/plg3v2-r1.md` and
`.review/plg3r-r1.md`. I did not write this code.

## Earned check

- The build brief has "Done when", with a test for each code fix: yes.
- Tests the diff touches, pasted: yes ("Tests 9 passed (9)", and 8 failed with the source stashed).
- Typecheck and lint, pasted: **no** (finding 1). The hand-over pastes a typecheck with "66 errors in other files" and
  no lint run at all.
- Self-check and known limits: yes. The database contract tests are named as not run, with the reason.

## Findings

1. [major] .handover/plmin1-fix1.md:10 The earned check is missing part of its evidence. Lint was never run. The
   typecheck pasted is not clean: 66 errors, put down to unbuilt packages. The brief asks for both, with output pasted.
   The code itself is fine. In this session, after building geo and huddle-engine, `tsc --noEmit` in `apps/api` exits 0
   with no errors. `eslint` on the three changed source files and on `tests/unit/plmin1-fix1.test.ts` exits 0 with no
   output. So the "66 errors" were caused by this container, not the diff. Fix: add the clean typecheck and lint lines
   to the hand-over, or take this run as the evidence. No code change is needed.
2. [minor] apps/api/src/modules/plans/close.ts:179 The fix for finding 5 is a TODO that is already out of date. The
   TODO says `plan_keep_or_cancel` "is added by plg3n1; send it from here once that part merges". plg3n1 is already on
   this branch's base: commit 2892e54 is an ancestor of a6d6994. The type exists in `packages/contracts/src/notify.ts:31`
   and in `services/notify/src/catalogue.ts:125`, where it is marked `later: true` ("Not produced yet"). The database
   has no check on notification types. So the organiser could be notified now, and still is not. The hand-over marks
   finding 5 "FIXED", which overstates it. Fix: either send the notification from `askKeepOrCancel` (an insert into
   `notifications` for the organiser, written like `announceCancel`, under the same `where` guard) and clear `later` in
   the catalogue, or, since the catalogue file is outside this part's list, reword the TODO to "the type exists (plg3n1);
   send it and clear `later` in catalogue.ts" and mark finding 5 as left.
3. [minor] apps/api/src/modules/plans/guests-admin.ts:144 The fix for finding 14 undoes the fix for finding 1 on a plan
   that is over. On `happened`, the reset clears a claimed name's `token_hash`. Clearing it is needed, because
   `guests/routes.ts:97` refuses only light tokens by date; for a claimed name, "a reset clears their token instead".
   But the card now decides "claimed" from `token_hash is not null` (`card.ts:98`). After the reset, that person moves
   from "joined here" back to "added by {organiser}" on the card of the finished night. This is the wrong "who" that
   finding 1 fixed. `joined_via` stays `name_chip`, and `unclaim` resets it to `added_by_organiser`, so `joined_via`
   is a reliable "claimed" marker in every state. Fix: in card.ts, count a named guest as claimed when
   `token_hash is not null or joined_via = 'name_chip'`. Add a test: reset a `happened` plan, then the card.
4. [minor] apps/api/src/modules/plans/close.ts:151 The new cap (table time less the 15-minute K2 gap) now refuses a
   re-open whenever the table is less than about 16 minutes away. That refusal matches the finding. But the message is
   "The new deadline must be at least a minute from now, before the time starts.", even when the organiser gave no
   deadline at all (the second case of the new test). The real cause is that the table is too soon for another vote.
   Also, an asked deadline later than the cap is moved up to 15 minutes earlier, and nothing says so. Fix: when
   `latest <= now + 60_000`, answer "The table is too soon to open the vote again." For a clamped asked deadline, either
   say so or refuse it.
5. [low] apps/api/src/modules/plans/guests-admin.ts:163 The new change row's summary, "Head count: N.", is word for word
   the summary the organiser's own hand-set writes (`routes.ts:202`). On the card's "What changed", friends cannot tell
   that the head count fell because guests have to rejoin, and not because the organiser set a number. Fix: for example,
   "Head count: N. Guests rejoin by the new link."
6. [low] apps/api/src/modules/plans/close.ts:57 `dropDeskRequests` sets `handled_by` to the organiser. That column says
   who on the desk handled the ask, so the desk's record shows the organiser as having handled a request they never saw.
   The guard trigger allows a drop with `handled_by` null (it sets `handled_at` itself). Fix: leave `handled_by` null on
   a drop.
7. [low] apps/api/src/modules/plans/card.ts:153 `headCount.namedGuests` still counts a claimed name, while the line now
   counts it under "joined here". A client that rebuilds the split from the fields (`members + lightGuests`) gets a
   different "joined here" from the line. Fix: say in the type's doc that `namedGuests` includes claimed names, or add a
   field later (that would be a contract change).
8. [low] tests/unit/plmin1-fix1.test.ts:113 The comment says "The engine package is not built here", but the import
   still needs `packages/huddle-engine/dist`. After a fresh install, the four "close and re-open" tests fail with
   `Failed to resolve entry for package "@tonightly/huddle-engine"` until geo and huddle-engine are built (seen here).
   Separately, the first assertion of "re-open refuses when no room is left" (line 140) is `rejects.toThrow()` with any
   error, and it passes on main too. Only the test's second case proves the fix. Fix: say in the comment that the build
   step is needed, and check the message in the first assertion.
9. [low] .handover/plmin1-fix1.md:22 The reason given for leaving finding 8 is half right. The hand-over says the fix
   needs `loop.ts`, but the review's first option ("stop only lock-phase and booking timers") fits in `close.ts`.
   Leaving it is still fine. On main, nothing writes a `plan_suggestions_close` or `organiser_silent` timer (I searched
   `apps/` and `services/`). The `walkin_offer` and `plan_expire` timers that a re-open stops are made again by
   `scheduleNightTimers` when the plan locks again (`loop.ts:211`, `timers.ts:93`). Fix: hand-over wording only.
10. [low] a6d6994 (merge message) The orchestrator's merge message names the `claude/plmin1-fix1-a1-la65fl` branch.
    CLAUDE.md rule 8 says no AI vendor name in commit messages. The builder's own commit, 3338eba, is clean. Fix: in
    the merge message template, not in this part.

## Each listed finding, checked against the code

1. Claimed name counted under "joined here": **fixed**, test passes. It matches `loop.ts:65-70`. See finding 3 for a
   plan that is over.
2. "then {organiser} locks the plan": **left**, and the reason holds. `plans-card.test.ts:164-171` and `:220` pin the
   old lines, and that file is not on the list.
3. "1 more reply": **left**. It is a founder call, and the same test pins the line.
4. Locked plan with a draft booking: **not a defect**, recorded in the comment at `close.ts:122-124`. plan/12 is not
   changed (it is outside the list).
5. "Keep or cancel?" is only a chat line: claimed **fixed as a TODO**, but the TODO is out of date (finding 2).
6. "Asked once": **left**. The guest-answer and leave paths are outside the list.
7. Desk requests stay open: **fixed**, with tests. The trigger `g4_desk_guard` allows `open` to `dropped` and sets
   `handled_at`. The unique open index and the alarm index both filter on `status = 'open'`, so a dropped request
   leaves both. The database itself was not run. See finding 6.
8. Re-open stops every timer: **left**, and leaving it is acceptable (finding 9).
9. Cutoff capped at the table time: **fixed**, with tests. `v2.k2LockAt(0)` is `K.K2.afterK1Ms`, 15 minutes
   (`ktable.ts:33`), and that matches the test's stand-in. See finding 4.
10. Cancel text given once: **left**. `planBooking` is outside the list.
11. 409 when the head count was set by hand: **fixed**, with a test. `PlanRow.headCount` is read from
    `p.head_count` (`engine.ts:77`).
12. Confirm not tied to the numbers shown: **left**, and the reason holds. `ResetPlanLinkQuery` is
    `z.strictObject({ confirm: z.enum(["true"]) })` (`packages/contracts/src/guests.ts:122`).
13. No `plan_changes` row on reset: **fixed**, with tests. `head_count` is already allowed by the table's check
    (`g2_01_group_loop.sql:345`). The new total is read after the delete, under the plan row lock. A note, outside
    the findings and older than this part: `unclaim` sets a claimed name back to `in`. On a decided plan, a claimed
    name who had said "out" therefore raises the head count. That change is in neither the 409 message nor a change
    row when no light guest is in.
14. Reset on a plan that is over: **fixed**, with a test. No table check needs `joined_via` or `reachable` to change
    when the token goes (`plan_guests` checks at `g2_01_group_loop.sql:122-124`). See finding 3.

## The build's "Done when"

- Every numbered finding has one line in the hand-over: **met**. All 14 have one, though finding 5's line overstates
  what was done (finding 2).
- Each code fix has a test that failed before it and passes now: **met**. I put main's three source files back and ran
  the tests: "Tests 8 failed | 1 passed (9)". The one that passes is the "logs nothing when set by hand" guard.
  Findings 4 and 5 are comment-only. Then I put the branch's files back; the working tree is clean.
- No existing test is weakened: **met**. The only test file added is new, and no existing expectation changed. By
  reading, the existing contract tests still hold:
  - `plans-card.test.ts`: its fixture inserts named guests with no token (line 48), so their lines do not change.
  - `plans-guests.test.ts:161-193`: no head count is set by hand, so "head count goes to" still holds.
- Only listed files changed, the commands pass, and the hand-over is finished and pushed: files **met**, hand-over
  **met**, commands **not shown** (finding 1). Run here, they pass.

## Rules

- No secrets, personal data or hard-coded paths in the diff. Test names such as Wanjiru are fixtures and not real
  people.
- No GitHub Actions run or changed, and no `main` change.
- Vendor name: see finding 10 (merge message only).

## Test runs (this session)

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then
`pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`. `pnpm turbo run` cannot start a process in
this container ("Exec format error"), so each command was run directly. Every command was wrapped in `timeout 900`.

- `cd tests && npx vitest run unit/plmin1-fix1.test.ts`, before the build step: `Tests 4 failed | 5 passed (9)`. All
  four failures were `Failed to resolve entry for package "@tonightly/huddle-engine"` (finding 8).
- The same command after the build step: **pass**, `Test Files 1 passed (1)` / `Tests 9 passed (9)`.
- The same command with main's `card.ts`, `close.ts` and `guests-admin.ts` (restored afterwards):
  `Tests 8 failed | 1 passed (9)`.
- `cd apps/api && npx tsc --noEmit`: **pass** (exit 0, no output).
- `cd apps/api && npx eslint src/modules/plans/card.ts src/modules/plans/close.ts src/modules/plans/guests-admin.ts`:
  **pass** (exit 0, no output).
- `npx eslint tests/unit/plmin1-fix1.test.ts`: **pass** (exit 0, no output).
- Not run: the database contract tests `apps/api/test/contract/plans-guests.test.ts`, `plans-card.test.ts` and
  `plans-cancel.test.ts`. This session has no database. The builder did not run them either. They should run on the
  server before merge.

Tests: pass
Verdict: fix needed
