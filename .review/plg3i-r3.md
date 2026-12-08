# Review: plg3i, round 3 (final branch)

Reviewer: a fresh session (Opus 5.5, effort high). It did not write this code and did none of the earlier reviews or checks.
Reviewed: `origin/oracle/plg3i` at 8a563968, against `origin/main` at 5da80a5e (merge base 69504b0e). This replaces the
earlier round 3 file, which covered only the conflict resolution.

Round: 3
Findings: 1
Blockers: 0
Majors: 0
1. [minor] packages/contracts/test/guests.test.ts:27 The branch does not land on `main` without a conflict. `git merge-tree --write-tree origin/main origin/oracle/plg3i` stops with "CONFLICT (content): Merge conflict in packages/contracts/test/guests.test.ts" (the only conflict). Since the merge base both sides changed the same test from seven to eight guest routes: `main` (fix-up 405c6e9c) titles it "(plg3i adds We're here)"; the branch (part fixm) keeps the old title and adds `expect(names).toContain("hereGuestPlan")`. Same behaviour; the branch's side checks a little more. Suggested fix: at landing take the branch's side of this one hunk (or merge `main` into `oracle/plg3i` first and keep the branch's lines).
Tests: pass
Verdict: minors only

## The goal, checked against the final code

- One place ends the night: `markHappened` (`apps/api/src/modules/plans/happened.ts:29`). Callers: members' "We're here"
  (`night/routes.ts:76`), "Yes, we went" (`night/routes.ts:99`, only when `went` is true), booking check-in
  (`bookings/self/routes.ts:381`) and the guest's "We're here" (`guests/routes.ts:385`). No other code sets `happened`
  (the old `setPlanStatus(..., "happened")` in check-in is gone).
- `locked`, `booking`, `booked` become `happened`; any other status changes nothing. One visit per signed-in member,
  guarded by `not exists` under the plan row lock; a guest (`userId: null`) writes none. An unanswered self-route
  booking (`handed_off`, self route, not awaiting approval, not arrived) is closed `completed` / `user_reported` and its
  self-checks stop. Pending loop timers on the plan are marked fired with result `happened`.
- "No, we didn't go" writes only the `plan_night` row and calls nothing else. An undecided plan is refused (409) by
  `decidedPlan` for members and by the status check at `guests/routes.ts:381` for guests.
- `hereGuestPlan` needs a guest token of this plan (401 otherwise), a guest who is in and approved (409), and refuses
  before the night opens: `nightHasOpened` under the plan row lock, table time minus 2 hours. The refusal throws inside
  the transaction, so nothing changes (tested with a full snapshot of plan, booking and timers).
- Nothing extra: the diff against the merge base touches only the 14 task files plus `.handover`/`.review` files.

## Round 1 and round 2 majors on the final branch

- Round 1 major 1 and round 2 major 1 (database tests not run): **fixed.** They ran here against the real local
  Supabase database (see Tests): `guest-routes`, `plans-happened`, `bookings-self`, `wiring2`, `plans-slots`,
  `shipped-app` and `route-table` all pass. (Check 2 had also run them, on a stand-in database.)
- Round 1 major 2 (`hereGuestPlan` had no time guard): **fixed.** `guests/routes.ts:384`. Shown by
  `test/guests/guest-routes.test.ts` "a guest's We're here > is refused before the night opens, and changes neither
  plan, booking nor timer" (3 days and 2 h 5 min early: 409, snapshot unchanged) and "is open from 2 hours before the
  table time", both pass in this run.

## The changes since the round 2 head (ec1d0ff3)

- fix2, `git diff ec1d0ff3 69baf0c2`: two lines in `apps/api/test/guests/guest-routes.test.ts` (`tableAt(..., "1 hour")`
  for the "not in" and "not approved" guests) plus its hand-over. Result: right; each case can now be refused only by
  its own rule. No product code.
- Conflict resolution, `git diff 189d9975 ab75c4e7 -- . ':!.handover'`: only the import block of
  `apps/api/src/modules/guests/routes.ts`; the three markers go and both import lines stay. Result: right. No marker is
  left anywhere (`git grep` for marker lines at 8a563968 prints nothing).
- fixm, `git diff 25c8020b origin/oracle/plg3i -- . ':!.handover' ':!.review'`: only
  `packages/contracts/test/guests.test.ts` (seven routes become eight, plus `toContain("hereGuestPlan")`). Result:
  right; the contract has eight public guest routes and the test passes (10 of 10).
- Where main's slot answers meet `happened` (`guests/routes.ts`): a slot tap or an empty clear on a happened plan is
  refused by `asGuest(..., "slots")` at line 250 (409 `plan_closed`) before `answerSlots`; "out" is refused by
  `takesAnswers` at line 252 before `clearSlotAnswers`. Slot answers are kept. Result: right.

## Comparison with `main`

- `main` has moved on since the brief: it is now 5da80a5e, not a6ffc6bd. `git diff --stat a6ffc6bd origin/main` over
  `apps/api/src/modules`, `packages/contracts`, the task's test folders and `supabase/migrations` prints nothing, so the
  move does not touch this task.
- `git merge-base origin/main origin/oracle/plg3i`: 69504b0e. `git log 69504b0e..origin/main` over the task's source
  files lists 86edd5c (the task's code) and 405c6e9 (the "eight guest routes" fix-up).
- `git diff origin/main origin/oracle/plg3i -- <the 14 task files>`: one file differs,
  `packages/contracts/test/guests.test.ts`, 2 insertions and 1 deletion (the title and the `toContain` line).
  Every product file is the same on both, so any fault below in product code is also on `main`.
- Does it matter: not for behaviour (both expect eight routes and both pass). It does conflict at landing (finding 1).

## Rules

No secrets, real people's data or hard-coded paths in the task files. No change to `main` on the branch, no workflow
change. Task commits since ec1d0ff3 are authored as Jenga Labs or jenga-cloud. No AI vendor name in the task's code or
comments.

## Lock order and double taps

Every path that can end the night locks the plan row first (`decidedPlan(..., true)`, `memberPlan(..., true)`,
`loadPlan(..., true)`), then booking rows (`endNight` `for update`). Two guest taps take turns on the plan row; the
second sees `happened`, `nightHasOpened` returns true, `markHappened` writes nothing. Concurrent member taps write one
visit each ("taps at the same moment" passes).

## Earlier minors and lows, still open (not counted)

- Round 1 minor 3: members' "We're here" has no time guard (`night/routes.ts:70`). On `main` too.
- Round 1 minor 4: a member who is out, invited or maybe can end the night (`requireMember` checks only approval). On `main` too.
- Round 1 minor 5: on a `booked` plan, ending the night first blocks the confirmed table's check-in (`plan_closed`).
  Note: a guest can now end it from 2 hours before, while check-in opens only 1 hour before. Still latent: `src/app.ts`
  does not mount the self-booking routes. On `main` too.
- Round 1 minor 6: a live agent booking attempt is left running when the night ends.
- Round 1 low 7: the guest web page has no "We're here" button.
- Round 2 minor 3: on "when?" plans with no agreed slot the table time is the window start. Round 2 low 4: unreachable
  plan-date fallback.
- Earlier round 3 low 1: no committed test of a slot tap, empty clear or "out" on a happened plan (the code is right).
- Within the 2-hour window, any link holder on a plan with "anyone with the link" and no approval can join and end the
  night. This is the spec (a light guest's "We're here" ends the night; approval is the organiser's setting), not a finding.
- Outside the task: the collect merges name the session branch (e.g. 8a56396 "Merge claude/plg3i-rev4-..."), which
  puts the AI vendor's name in commit messages (CLAUDE.md rule 8). History is not rewritten.

## Tests (this session, branch at 8a563968)

Set-up: `pnpm install --frozen-lockfile` (installed; exited 1 on ERR_PNPM_IGNORED_BUILDS for esbuild and sharp, as
before), `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build` (pass), `dockerd`, then
`pnpm db:start -x gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`
("Supabase is up. All ports are bound to 127.0.0.1."; the first try failed on creating the Docker network, so I
created `supabase_network_tonightly` with the localhost bind by hand and ran it again). The test setup reported
"Built tonightly_api_test from 63 migrations."

- `timeout 900 pnpm --filter @tonightly/contracts exec vitest run test/guests.test.ts`: Test Files 1 passed (1),
  Tests 10 passed (10).
- `timeout 900 pnpm --filter @tonightly/api exec vitest run test/guests/guest-routes.test.ts test/night-window.test.ts
  test/contract/plans-happened.test.ts test/contract/bookings-self.test.ts test/contract/wiring2.test.ts
  test/contract/plans-slots.test.ts test/scenarios/shipped-app.test.ts test/route-table.test.ts`:
  Test Files 8 passed (8), Tests 113 passed | 1 expected fail (114). Run twice (second time verbose), same result.
  Per file: guest-routes 16, night-window 7, plans-happened 17, bookings-self 23, wiring2 19, plans-slots 19,
  route-table 10, shipped-app 3 (2 pass, 1 expected fail: "the organiser can record their own booking", a known gap
  outside this task, the self-booking routes are not mounted).
- Not run, by the brief's rule: the full suite, lint, typecheck, GitHub Actions.
