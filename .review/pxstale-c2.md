# Check pxstale, round 2: the first fix

Round: 2
Blockers: 0
Majors: 1 (already on main, not made by this fix)
Minors: 2
Tests: pass

Checked: `claude/pxstale-fix1-7wp71g` at `21d7d8b0e`, merged locally with `origin/main` at `4fd225be1`. The merge has no conflict and was not pushed. `main` moved to `11a3e8cd5` while I worked: that commit changes only the phone app and documents, and the branch still merges with no conflict.
Checker: a session that did not write this code. Model opus, effort high. Report only, nothing fixed. Made-up data only, on a real database with all 139 migrations.

In short: the major from round 1 is closed in every row of its table. No plan was locked or announced after its start by a timer. But a plan can still stay open for good, and a button on our own screens leads there: the organiser confirms an earlier time. Main does the same. One small change closes it and most of minor 2.

## The review's table

Plans made through the API, time passed minute by minute, the worker running.

| Plan | On main | With the fix |
| --- | --- | --- |
| Phone, "In 1 hour", table in 60 minutes | locks at the start | locks 15 minutes before |
| Web, "In 1 hour", table in 65 minutes | locks 10 minutes after | locks 5 minutes before |
| Web, no closing time, table in 30 minutes | locks 5 minutes after | locks 10 minutes before |
| Web, no closing time, table in 15 minutes | locks 20 minutes after | locks 5 minutes before |
| Called off, brought back 50 minutes before | not run again (round 1: 15 minutes after) | locks 15 minutes before |

I ran the first four again with my own script. The last row is the branch's own test, which passes. I also ran 13 other mixes of start (2 to 90 minutes away) and closing time. All locked 1 to 20 minutes before the start, and each person was told once.

## Findings

1. [major, already on main] `apps/api/src/modules/plans/loop.ts:272` (`add` in `scheduleLoopTimers`), reached from `confirmWindow` in `routes.ts`. **Confirming an earlier time can leave a plan open for good, and nobody is told.**
   - The time answers are on both the web and the phone plan page. When friends pick a different time, the organiser gets "Confirm this time".
   - With no closing time chosen (the web's default), the closing time is worked out again from the new start. If that is already past, both timers are skipped. Nothing ever fires.
   - Proved through the API. The same result on main and with the fix:

   | Plan, no closing time chosen | What happens |
   | --- | --- |
   | Made 4 hours before. 75 minutes later the organiser confirms one hour earlier | closing time becomes 45 minutes ago, no timers, still open after the start. Organiser not asked, friends not told |
   | Made 8 hours before. 90 minutes later the organiser confirms a time 2 hours from now | the same |
   | Made yesterday for 19:00 today. This morning the organiser confirms 14:00 | closing time becomes 20:00 last night, and the same |

   - Round 1 and the hand-over list this as "moving a plan's time", and say no screen sends it. That is true of `PATCH /plans`, but `confirmWindow` takes the same path.
   - Why major: it is an ordinary step on our screens, and it is the fault this work set out to remove. It does not make this branch worse than main.
   - Smallest fix: in `settleLoop`, when the plan is open, its start is ahead and its lock time has already passed, give it a fresh closing time. Use the rule `freshCutoff` already has for a plan brought back (in an hour, or 15 minutes before the start, or half-way).
   - Tried in my copy: all three rows lock before the start. The plan-flow, worker and scenario tests pass with it (`Tests  191 passed | 10 expected fail (201)`), and so do all 26 plan test files (443 tests, in three parts).

2. [minor, new here] `apps/api/src/modules/plans/loop.ts:279`. **When a plan locks as the vote closes, it has one timer and no second try.** Before, the second timer came 15 minutes later. Proved, each with the plan still open after its start and the friends told nothing:
   - The vote closes with every option turned down. The organiser is asked, taps "Open it to a vote", and both people say In with 9 minutes to go. Main locks this one 5 minutes after the start.
   - The vote has closed, and the organiser then confirms a time 15 minutes away. Main locks this one 2 minutes before the start, so here the fix is worse than main.
   - The organiser saves a setting, such as "hide votes", in the second or so between the close and the worker's next look. Main locks it 5 minutes after the start.
   - Why minor: it needs a plan that closes within 20 minutes of its start, and a rare step on top. In the first case the organiser has been asked.
   - Smallest fix: the same change as finding 1. It closed all three in my copy. By reading, one case stays: every option is passed, and someone changes their vote after the close without any other change. That sets no timer.

3. [minor, new here] `apps/mobile/src/features/plan/screens/Result.tsx:62`, from `packages/huddle-engine/src/lock.ts:131`. **"Decided after the extra time" can show when there was no extra time.** An older plan too close to its start now skips the extra 30 minutes, but its result is still stored as `extension`. Proved: starts in 60 minutes, closes in 45, no extra time given, stored as `extension`.
   - Why minor: today's new-plan screens make group-loop plans, not older ones. The place and time shown are right.
   - Smallest fix: store `deadline` when no extra time was used. Not tried.

## The questions asked

| Question | Answer |
| --- | --- |
| Is the major closed in every case of the table? | Yes |
| Can a plan still stay open for good? | Yes: findings 1 and 2. Also a plan made through the API for a time that has already started, which the hand-over names. Main locks that one late |
| Can it be announced in a misleading way? | Not by "It's on". No timer locked a plan after its start, and the message now ends at the start. The one wrong line is finding 3 |
| Did the fix break anything? | No test broke. The second case in finding 2 worked on main |
| Double lock | None. 10 plans with two workers at once, 5 of them with the organiser tapping too: one result and one message per person each time |
| Older plans | All 7 mixes of start and closing time lock 2 to 90 minutes before the start. Opened again 30 minutes before: locks 5 minutes before. Earlier time confirmed: locks at once |
| Round 1's minors 2, 3 and 4 | Closed. Their tests are in place and pass |

One effect to know: if a plan locks late at night for early next morning, quiet hours hold "It's on" until 9am. It used to arrive after an 8am start. Now it is not sent at all, and shows only in the app. That is better than a late message, but those friends still get no push. By reading the notify rules, not run.

## Tests

| What | Result |
| --- | --- |
| API, the whole suite, part 1 of 3 | `Test Files  47 passed (47)`, `Tests  564 passed \| 1 expected fail (565)` |
| API, part 2 of 3 | `Test Files  47 passed (47)`, `Tests  561 passed \| 9 expected fail (570)` |
| API, part 3 of 3 | `Test Files  46 passed (46)`, `Tests  635 passed (635)` |
| Takes module | `Test Files  11 passed (11)`, `Tests  143 passed (143)` |
| Freshness, editorial, advisory, consents, seen modules | 20, 6, 39, 31 and 20 passed, none failed |
| WhatsApp offline | `Tests  20 passed \| 9 skipped (29)` |
| Ask module | `Tests  1 failed \| 116 passed (117)`. `level1.test.ts` fails on main too |
| WhatsApp module | first run `Tests  2 failed \| 71 passed (73)`, second run `Tests  1 failed \| 72 passed (73)`. Both tests (`webhook.test.ts`, `order-and-crash.test.ts`) also fail on main. The second one comes and goes, and passes when run alone |
| Huddle engine | `Test Files  20 passed (20)`, `Tests  270 passed (270)` |
| Notify: policy and templates | `Test Files  2 passed (2)`, `Tests  118 passed (118)` |
| Type checks: API, engine, phone app | clean |
| Lint: plans, votes, worker, both new test files | clean |

"Tests: pass" means the API suite. The three module failures are main's, not this branch's.

Not run: web and phone tests (no code there changed), GitHub Actions. The services' WhatsApp package does not build in this container; this branch does not touch it.

## For landing

- The commits have the right author and no AI credit.
- Nilay's yes is still not recorded on skipping the organiser's 15 minutes to confirm when a plan closes this near its start.

Verdict: the fix does what round 1 asked and is better than main for every plan in the table. The goal, "a plan never stays open for good", is not met until finding 1 is fixed. It is one change in `settleLoop`, and it covers most of finding 2. I would add it before landing, with a test for confirming an earlier time, then a short check of findings 1 and 2.
