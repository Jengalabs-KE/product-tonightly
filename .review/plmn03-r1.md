# Review: plmn03 round 1 (plan repeat, minor findings sweep)

Reviewer: fresh session, opus, effort high. Diff: `origin/main...origin/oracle/plmn03` (base 56b566e0, tip f106952).
Files: `apps/api/src/modules/plans/repeat.ts`, `packages/contracts/src/client.ts`, `tests/unit/plmn03-fix1.test.ts`,
`.handover/plmn03-fix1.md`.

Round 1 was earned: the fix brief has a "Done when"; the hand-over gives the unit run (7 passed), the contracts typecheck
(clean), the api typecheck (no errors in repeat.ts), names `plans-repeat.test.ts` as NOT run, and has a self-check and
known limits. Only allowed files changed. No secrets, personal data or hard-coded paths. No vendor name.

Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/plans/repeat.ts:256 The shape D fill-in checks the merged shape (`body.shape ?? draft.shape`), not the old Plan's shape. If the old Plan was shape A and the caller sends `shape: "rsvp"` with no `options`, the old Plan's other places (`suggestedOptions`) become the options. With exactly one still-listed non-winner, the new Plan is created and locked at once (`organiser_pick`) on a place the caller never chose, and the Crew is invited to it. With two or three, it is a 400 with a confusing "exactly one place" message. Fix: also require `draft.shape === "rsvp"` before filling `options` from `suggestedOptions`.
2. [minor] apps/api/src/modules/plans/repeat.ts:298 The late check reads "the latest timer closed as queued", not the timer that woke the job, and it does not look at the Crew's own weekday. The sweep puts `timerId` in the job payload, but `worker/handlers.ts:60` does not pass it on. So a direct call (no timer) still says "your usual day is tomorrow" whatever day it is. And any direct call once the Crew has had a past week's timer is always "late", so nothing is sent. Today only the worker calls this, so it is an edge case. On the timer path the rule holds: due 18:00 local + 6 hours is 00:00 on the usual day in a fixed-offset zone like Nairobi, and next week's timer is set on both the late and the normal path. Fix: compare `isoWeekday(now, zone)` with the usual day and the evening before in the Crew's zone, or pass `timerId` through (handlers.ts is outside this part's list, so name it).
3. [minor] packages/contracts/src/plans.ts:257 `suggestedOptions` is documented as "Places the old Plan offered, without the one that won". For shape D it now holds exactly the place that won (and equals `lastWinnerPlaceId`). The hand-over does not name this mismatch. Fix: update the doc (shape D: the host's one place) in a part that may touch contracts, and name it in the hand-over.
4. [minor] apps/api/src/modules/plans/repeat.ts:313 Finding 5 is only half done. `lastPlanId` is in the stored payload, but nothing reads it: the push template still links to `tonightly://crew/<id>/new-plan` (`services/notify/src/templates.ts:195`), and no app code reads the field. The follow-up is not named. The id also goes to every Crew member, including people who were not in that Plan (they get 404 if they try it). It can also point to a cancelled Plan, or to one whose live repeat gives 409. Fix: name a follow-up for the template link and the app reader, and say which Plan counts (finished, `happened` first; one the reader was in).
5. [minor] tests/unit/plmn03-fix1.test.ts:60 The finding-5 test never checks the payload. `payloads` stays empty, and the fake drops `tx.json`'s value, so the test only proves that a query with "status = any" ran. It would still pass if `lastPlanId` were left out of the payload. Fix: capture the value given to `tx.json` and expect `lastPlanId: "last1"` (and `null` with no finished Plan).
6. [minor] tests/unit/plmn03-fix1.test.ts:69 The finding-6 test only checks that the "replaced" update ran. The fake gives no row for `scheduleWeeklyPrompt`'s Crew and zone query (it does not match `/from public\.crews where id/`), so the function returns early and next week's timer is never inserted. The test passes anyway, so it does not prove "next week's timer is still set". The direct-call-with-no-timer case is not tested either. Fix: answer the zone query and expect `insert into public.job_timers`; add a no-timer case.
Tests: pass
Verdict: minors only

## The seven fix findings

1. Live repeat id leak (409). Fixed. `livePlanId` goes only to approved members of the live repeat. Others get a plain 409 with no id. The draft route goes through the same `loadSource`, so it is covered too. The SQL is correct against `plan_members` (`join_approved` defaults to true, so Crew invitees count as members). The quoted alias `"inLive"` survives `postgres.toCamel`. The contract test at plans-repeat.test.ts:199 still holds: friends are invited through the Crew with `join_approved` true.
2. Only the last winner in `options`. Fixed: now a 400 with an `options` issue. No contract test or app code sends only the winner, so nothing breaks. An empty `options: []` still goes through as before.
3. Shape D in one tap. Fixed for a shape D source: the host's place is suggested if still `live` and used when `options` is missing. The SQL matches `places.listing_status`. Caveats: findings 1 and 3 above.
4. Engine penalty from `repeat_of_plan_id`. Not done. It is named in the hand-over as a follow-up in loop.ts/engine.ts, which are outside this part's list. That is allowed by the brief.
5. K23 payload. Partly done: `lastPlanId` is added (SQL correct: `plans.crew_id`, `kind`, `status`). Nothing reads it yet: see findings 4 and 5 above.
6. Late sweep. Fixed on the timer path: it skips the send and still sets next week's timer. Gaps for a direct call and in the test: see findings 2 and 6 above.
7. Typed client `issues`. Fixed: `ApiCallError` has an optional `issues`, and the client passes `e.issues` (the field is in `ErrorBody`). Existing callers are unaffected because the new parameter is optional.

## Test runs

`Tests: pass` means every test that could run here passed.

- `tests/`: `timeout 900 npx vitest run unit/plmn03-fix1.test.ts`: Test Files 1 passed (1), Tests 7 passed (7).
- `packages/contracts`: `timeout 900 npx tsc --noEmit`: clean (no output).
- `apps/api`: `timeout 900 npx tsc --noEmit`: 48 errors, none in `repeat.ts`, `client.ts` or the test. All come from
  workspace packages that are not built here: 14 "Cannot find module" for `@tonightly/huddle-engine` (12) and
  `@tonightly/geo` (2), and the knock-on errors in plans/engine.ts, loop.ts, routes.ts, slots.ts, tilly-pick.ts,
  lock.ts, close.ts, read.ts, timers.ts, pitches/routes.ts, ask/suggest.ts, packages/ranking/src/client.ts and
  whatsapp/test-offline/huddle-parity.test.ts.
- NOT RUN: `apps/api/test/contract/plans-repeat.test.ts`. There is no Docker daemon and no test database here. It
  waits for the batched server DB gate. From reading it against the diff, it should still pass: the friends in the
  409 test (line 199) are approved members of the live repeat, the shape D test (line 232) sends `options`, and no
  case sends only the last winner.
