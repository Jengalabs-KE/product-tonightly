# Review: plmn14, round 1

Reviewed: `git diff origin/main...origin/oracle/plmn14` (base b93662a, tip fa42aab).
Files: `services/notify/src/policy.ts` (`planCapHold`), `tests/unit/notify-plmn14-fix1.test.ts`, `.handover/plmn14-fix1.md`.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] tests/unit/notify-plmn14-fix1.test.ts:1 The only test of the new rule sits in `@tonightly/tests`, which does not depend on `@tonightly/notify` (it imports by relative path). Notify's own `vitest run` does not run it, and the lean run `pnpm turbo run test --filter='...[origin/main]'` on a notify-only change does not select the tests package (checked: `turbo run test --filter=...@tonightly/notify --dry=json` lists `@tonightly/notify` alone). A later change to `planCapHold` can undo the fix and pass every test the lean run picks. Fix: in a part that may touch `services/notify/test/plan-cap.test.ts`, move these cases there (or add `@tonightly/notify` as a dev dependency of `tests`).
2. [minor] services/notify/src/policy.ts:159 A quick re-pick and the place change it produces are two "change" rows. Once `plan_quick_repick` is sent (nothing emits it yet; `apps/api/src/modules/plans/loop.ts:275` emits only `plan_place_changed`), a friend at "It's on" + re-pick (2 counted, 1 change) now has the re-pick's result ("Now at X") held as `limit`, and the reminder gets the third slot. Before the fix the result went out and the reminder was held. Both fit "one extra message for a change", so this is the plan owner's "which wins" choice the fix brief named. Fix: note it for the plan owner (count a re-pick and its result as one change, or let the result win over the reminder); add a test either way.
3. [low] services/notify/src/policy.ts:143-146,159-160 The doc comment still says "3 once the place or time changed ... (this message counts as a change if it is one)" without saying a second change counts against the plain 2. The two lines are an XOR written as a ternary plus a compound test. Fix: one line, `const limit = Boolean(cap.change) !== had.changes > 0 ? friendWithChange : friend` (`cap.change` is optional, so it needs the `Boolean`), and add "a second change counts against the plain 2" to the doc comment.
4. [low] .handover/plmn14-fix1.md:9 "`facts.ts` has no co-organiser to read ... the co-organiser column came with a later migration": on `main` the column and role exist (`supabase/migrations/20261204130000_g2_01_group_loop.sql:20,67`); `facts.ts:121` simply does not read them. Leaving finding 1 is still right (the fix brief itself says to settle the cap with the plan owner first). Fix: correct the wording in the next hand-over.
Tests: pass
Verdict: minors only

## Tests run (each under `timeout 900`)

- `services/notify`: `npx vitest run test/plan-cap.test.ts test/policy.test.ts`: Test Files 2 passed (2), Tests 119 passed (119).
- `services/notify`: `pnpm typecheck` (`tsc --noEmit`): clean, no output.
- `services/notify`: `npx eslint src/policy.ts`: clean, no output, exit 0. This settles the missing lint line in the builder's hand-over.
- `tests`: `npx vitest run unit/notify-plmn14-fix1.test.ts`: Test Files 1 passed (1), Tests 3 passed (3).
- The same test with `main`'s `policy.ts` put back in the working tree (then restored): 1 failed, 2 passed. The failure is "a second change at two messages is held as limit". The test bites.
- Not run: `services/notify/test/db/plan-cap.test.ts` and the other database tests (no database here; the batched server gate follows). The full suite was not run.

## Was round 1 earned

- The fix brief has a "Done when" with a test for the fixed edge case: yes.
- The builder ran the touched tests and typecheck and pasted the summary lines (notify 220 passed, typecheck clean, new file 3 passed). No lint line: judged below.
- Self-check and known limits are there.

## The three fix findings

1. Co-organiser cap (`facts.ts:121`): rightly left. The fix brief says the plan owner settles the cap first. Still true on `main`: `isOrganiser` is `organiserId === userId`, so a co-organiser gets a friend's cap. See finding 4 for a wording slip.
2. Second change (`policy.ts:151`): fixed. A second change is now held against the plain cap of 2. See the table.
3. In-app type and the master push switch (`policy.ts:207-208`): rightly left. Still true on `main`. The one-line fix breaks `services/notify/test/plan-cap.test.ts:238` and `services/notify/test/policy.test.ts:219`, both of which assert `type_off` from the master switch for in-app types. Those files are under `services/notify/test/`, not `tests/**`, so they were off the list. Checked: both tests say what the hand-over says.

## `planCapHold` for a friend, before and after

Plain cap 2, cap with a change 3. `counted` and `changes` come from `facts.ts:217-232`: sent or in-flight push and WhatsApp rows of this person for this plan, of the friend's capped types (`plan_locked`, `plan_reminder`, `plan_place_changed`, `plan_quick_repick`), this row excluded. Suppressed or held rows do not count, so a held change never opens the third slot. `service.ts` only passes these counts on.

| This message | changes counted | counted | Limit before | Before | Limit after | After | Rule |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not a change | 0 | 0-1 | 2 | send | 2 | send | ok |
| not a change | 0 | 2+ | 2 | held | 2 | held | ok |
| not a change | 1 | 0-2 | 3 | send | 3 | send | ok |
| not a change | 1 | 3+ | 3 | held | 3 | held | ok |
| not a change | 2+ | 2 | 3 | send | 3 | send | ok: two changes inside the plain 2, then a third message |
| not a change | 2+ | 3+ | 3 | held | 3 | held | ok |
| change | 0 | 0-2 | 3 | send | 3 | send | ok: the one extra |
| change | 0 | 3+ | 3 | held | 3 | held | ok |
| change | 1 | 0-1 | 3 | send | 2 | send | ok: second change fits the plain 2 |
| change | 1 | 2 | 3 | **send** | 2 | **held** | the fix: one extra, not one per change |
| change | 1 | 3+ | 3 | held | 2 | held | ok |
| change | 2+ | 2+ | 3 | send at 2 | 2 | held | ok |

Sequences:
- "It's on", change, reminder: 1, then change at 1 (limit 3) sent, reminder at 2 with 1 change (limit 3) sent. 3 in all. Same before and after.
- "It's on", change, second change, reminder: before, the second change took the third slot and the reminder was held as `limit` (the bug). After, the second change is held and the reminder goes. 3 in all.
- "It's on", reminder, change: change at 2 with no change (limit 3) sent. Same before and after.
- Change, second change (both below the plain cap), "It's on", reminder: the second change at 1 is sent (limit 2), "It's on" at 2 is sent (limit 3), the reminder at 3 is held. 3 in all, and only one extra over the plain 2. Fits the rule.
- The organiser path (cap 5 before the table time) is unchanged.

## Does the new test bite

- "a second change at two messages is held as limit" fails on `main` (limit 3, so `send`). The other two pass on `main` and guard the cases around it.
- The tests package's `vitest.config.ts` includes `unit/**/*.test.ts`, so its normal `vitest run` picks the file up. See finding 1 for the lean run.

## Scope and repo rules

- Only the three listed paths changed. No database change, no new dependency.
- No secrets, personal data or hard-coded machine paths in the diff. No vendor name in commits or files.
