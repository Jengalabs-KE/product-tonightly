Round: 1
Findings: 10
Blockers: 0
Majors: 2

Reviewer: a fresh session (part rev2, attempt 1), Opus 5.5, effort high. It did not write this code.
Scope: `git diff origin/main...origin/oracle/plg3e` (tip bd6e7d51, main 5f50a40d, merge base b9018383). The code is
all in `apps/api/test/scenarios/`: `driver.ts`, `sc-01`, `sc-04`, `sc-05`, `sc-06`, `sc-19`, `shipped-app` (build) and
`shapes-bc.test.ts` (fix1). Spec read: plan/12 sections 1.0 to 1.9, 4 and 7.2 (G10). This report replaces the
earlier round 1 report (part rev1, at 4fc15def), which was read first.

## The old major: shapes B and C (still open)

The old major: every walk was shape A; plan/12 7.2 asks for each row on each shape it applies to.

**Still open.** fix1 added `shapes-bc.test.ts` and shape support in `driver.ts`. Shape C is walked for rows 1, 4, 5, 6
and 19. Shape B is not, for rows 1 and 6:

- Row 1 on B (`shapes-bc.test.ts:35-38`) and row 6 on B (`shapes-bc.test.ts:78`) call `c.say()`, a place vote. The
  API refuses every place vote on shape B: `apps/api/src/modules/votes/routes.ts:33` throws 409 "This plan has one
  place: just say you're in." (the same line is on main). Both tests throw at that call on their first run. They
  were never run (fix1 had no database), so nobody saw it. See finding 1.
- Even without the vote, row 1 on B cannot end in `early_agree`. On B the place is fixed, so the ranking is empty
  and K5 is skipped (`packages/huddle-engine/src/v2/plan.ts:308`). "Everyone in has voted" counts place votes only
  (`everyoneVoted`, `plan.ts:326-338`); slot answers do not count. So the organiser's tap gives `organiser_pick`
  (`apps/api/src/modules/plans/loop.ts:276`). That is a product gap the test should record as `it.fails`.
- Row 4 on B and C, row 5 on B and C, row 6 on C, row 19 on B and C: walked. By reading, they should pass (not run).

The two rules the old major named:

- "A slot answer counts as a reply, so K2's reason is `deadline`" (rows 5 and 6): tested on B and C
  (`shapes-bc.test.ts:64-73`), and the test would go red if slot answers stopped counting (`lockStep`'s `replied`
  set, `plan.ts:299-304`). Good.
- "A slot tie goes to the earlier slot" (row 4): only in an `it.fails` (`shapes-bc.test.ts:149-169`), because the
  API never applies any slot result. That gap is real (below). No plain test shows the slot rule working, which is
  right while the gap is open.

### fix1's two recorded gaps, checked against the code

1. **Real.** `lockLoop` (`apps/api/src/modules/plans/loop.ts:227-259`) updates `status`, `decided_pitch_id` and
   `lock_reason`; it never writes `agreed_window`. Every caller passes only `place` and drops `decideLoop(...).slot`
   (`evaluateLoop` line 361, `lockOnLeader` 269, `lockOnPlace` 287). The same on main (only a `clock_timestamp()`
   changed in `lockLoop`). The gap is wider than the test says: no slot result is ever applied, tie or not
   (finding 3).
2. **Real.** On shape B `decidePlan` returns the fixed place with status `decided` and never reads `breaksLimit`
   (`plan.ts:201-217, 234-235`). So K2 locks it (`lockStep` → `evaluateLoop` → `confirmLeader`), and `lockPlan`
   would too. The `it.fails` at `shapes-bc.test.ts:203-211` fails for the right reason (the state check after K2),
   and would pass once the engine checks the limit (the plan stays open; `lockPlan` then refuses with 409).

### The driver's direct write to `plan_slot_answers`

`driver.ts:152-157` writes the row as the database admin. It matches the table: the keys, `works = true`, and the
`on conflict` target matches the partial unique index (`20261204130000_g2_01_group_loop.sql:274-287`). But there is
no product write to match: no route answers a slot (`plan_slot_answers` is only read, `loop.ts:126`, on main too).
So on shape B a friend has no way at all to answer through the API: place votes are refused and slots have no route.
The walks hide that behind a comment. See finding 4.

## Was round 1 earned (decision 144 (6))

For the build: yes (see the earlier report; its tests ran on the server). For fix1: **no**. fix1 changed the driver and
added 16 tests (13 plain, 3 `it.fails`), and ran none of them. Its hand-over gives typecheck and lint, and an
"expected" count (12 pass, 3 expected fails) that is wrong: there are 13 plain tests, and at least 2 of them throw
(finding 1). There is no self-check against the change. A
missing test run is a major under decision 144 (6) (finding 2). The cause was the session (no Docker), not care,
but the gate is the same.

## Findings

1. [major] `apps/api/test/scenarios/shapes-bc.test.ts:35-38, 78`: row 1 and row 6 on shape B call `c.say()`, and the
   API refuses every place vote on shape B with 409 (`apps/api/src/modules/votes/routes.ts:33`). Both tests fail on
   their first run, so rows 1 and 6 are not walked on B. Row 1 on B also cannot give `early_agree`: slot answers do
   not count as "everyone in has voted" (`everyoneVoted`, `packages/huddle-engine/src/v2/plan.ts:326-338`) and K5
   has no ranking on B. Fix: on B, answer slots only (`works()`); keep row 6's walk; record row 1 on B as an
   `it.fails` ("everyone in has answered the slots: the organiser's tap is an early lock") with a finding in the
   hand-over.
2. [major] `.handover/plg3e-fix1.md:29-32`: fix1's tests were never run, and its expected count is wrong
   (finding 1). Decision 144 (6) needs the builder's test output in the hand-over. Fix: run
   `vitest run test/scenarios` on `jenga-cloud` and paste the count lines; flip any `it.fails` that passes.
3. [minor] `apps/api/test/scenarios/shapes-bc.test.ts:143-169`: gap 1 is recorded as "a slot tie goes to the earlier
   slot", but no slot result is ever applied. Row 6 on B and C ("their choice stands": the organiser said 19:00
   works, `shapes-bc.test.ts:79`) and row 5 with one answer (`:67`) also leave the table time at the window start,
   and no test checks it. Fix: word gap 1 as "the winning slot is never applied", and add the row 6 slot check to
   the same `it.fails`.
4. [minor] `apps/api/test/scenarios/driver.ts:151-157`: `works()` writes the slot answer directly because no route
   exists. That skips what a route would do (open-state check, "in" check, member state, any lock check), and
   the missing route itself is not recorded as a test, only as a comment and a hand-over line. On shape B a friend
   cannot answer anything through the API. Fix: add an `it.fails` in `shipped-app.test.ts` ("a friend says which
   slot works") so the gap shows in the test run, and list it with build finding 1.
5. [minor] `apps/api/test/scenarios/shapes-bc.test.ts:105-126`: the test is titled "a tie on the place and on the
   slot", but both slot answers are on slot 2 (index 1), so there is no slot tie. Fix: rename it, or split the
   slot answers to make a tie.
6. [minor] `apps/api/test/scenarios/sc-04.test.ts:26-103` (old 2, still holds): not walked on the API: open-vote
   step 5 (fit after equal In and Pass, step 4 skipped); the guard; the "organiser picks" half of step 6; and a
   Simple-mode tie with a silent organiser and equal fit. Fix: one test each.
7. [minor] `apps/api/test/scenarios/sc-19.test.ts:83, 90-92` (old 3, still holds): finding 11's check matches
   `/loosen|budget|area|the time/i` over the group chat too, so a "fix" that wrote "budget" into the chat would
   turn it green while breaking the privacy rule. The missing shared area and budget settings are still not
   recorded. Fix: match only the organiser's prompt and the refusal; add the finding.
8. [minor] `apps/api/test/scenarios/sc-05.test.ts:121-123` (old 4, still holds): "an invited friend who never
   answered is told at the lock" is the builder's reading, recorded as a known bug. Fix: list it as a question for
   Nilay.
9. [minor] `apps/api/test/scenarios/shipped-app.test.ts:29-31, 51-53` (old 5, still holds): the gap is an `it.fails`
   on `toBe(201)` with a body (`saidYes: true`) the driver never sends; mounted routes that refuse that body with any
   4xx keep it green. Main still does not mount `mountSelfBookings`, so the gap is still real. Fix: assert
   `toBe(404)` as a plain test, or send `ApiWalk.book()`'s body.
10. [minor] `apps/api/test/scenarios/driver.ts:31` (old 6, still holds): the driver imports
    `tests/scenarios/harness/walk.ts`, outside the API package; `turbo.json` lists no such input, so a change to the
    walk alone neither selects nor re-runs these tests in the lean run. Fix: add the path to the API test task's
    inputs.

Old 7 (the clock's unshifted tables): fixed, `driver.ts:16-19` lists them. Old 8 (the build ran on Sonnet;
CLAUDE.md rule 4 puts feature builds on Opus): not counted again; fix1 also ran on Sonnet, medium effort. That is
the orchestrator's choice; flagged for the record.

Privacy (look-for 5): the B and C walks do not weaken it. Row 19 on C does not repeat sc-19's check that the cap
never reaches the result or the chat (`sc-19.test.ts:55`); sc-19 covers that path on shape A.

Main since the build's base: `lockLoop` gained a `clock_timestamp()` and the Plan view gained a per-caller card;
neither touches slots, votes on B, or the timers. The vote refusal on B and both recorded gaps are the same on main.
`mountSelfBookings` is still unmounted on main, so build finding 1 stands.

## Tests

Run in this session, on the branch tip (bd6e7d51):

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (exit 0).
- `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/huddle-engine build`: done (`tsc`, no errors).
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm exec eslint test/scenarios` in `apps/api`: pass (exit 0, no output).
- The same build, typecheck and lint on a scratch trial merge of the tip with main 5f50a40d (merge clean, not
  committed, scratch copy removed afterwards): pass.

Tests: pass

NOT RUN: `timeout 900 pnpm exec vitest run test/scenarios`. The global setup needs the Supabase Postgres container
("Container supabase_db_tonightly is not running. Run pnpm db:start."); this session has a Docker client but no
daemon. Result: `Test Files  no tests` / `Errors  1 error`. So no scenario test counts as passed here, and
`shapes-bc.test.ts` has now been run by nobody. Findings 1 and 3 come from reading the code; finding 1 is certain
by reading (the 409 is the first thing those two tests hit).

Verdict: fix needed
