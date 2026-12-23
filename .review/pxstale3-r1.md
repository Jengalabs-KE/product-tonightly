# Review PXSTALE3, round 1: a plan can stay open for good

Round: 1
Blockers: 0
Majors: 0
Minors: 2
Tests: pass (8 or 9 WhatsApp tests fail, the same on main without this branch; see "Tests")

Reviewed: branch `pxstale3-timer-closure-gws8bg` at `e51ffa1cf`, merged locally with `origin/main` at `f8f6376d2b7be082d60e5efb9bbd969fcadc2498`. The merge was not pushed. **It has conflicts, and one of them is a trap**: see "For landing". `main` moved to `c9c28b49e` while I wrote this. That change touches no API code, packages, database or `plan/`, so I did not run again.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only, on a real database with all 139 migrations.

In short: major 1 is closed. All three rows lock, 75 minutes after people change their minds, and each person is told once. No plan was announced after its time, nothing locked twice, and nobody was nagged. Two small gaps are left. Both have a one-line fix that I tried.

## The case

A dinner 8 hours away. Nothing can win, the vote closes after 2 hours, and the organiser is asked twice.

| Then | On main | Merged |
| --- | --- | --- |
| Only the votes change to In | no timer, open after the start | locks 75 minutes later, 269 minutes before the start |
| The organiser adds a place, both say In | no timer, open after the start | the same |
| Simple mode, both turned down, then a new place, both pick it | no timer, open after the start | the same |

In each merged row the vote closes again after an hour, the organiser is asked once more, and it locks 15 minutes later. There is one result, and one message per person.

The branch's test file on main's code gives `Tests  9 failed | 24 passed (33)`. The nine are the new cases. On main before PXSTALE2 landed (`936f6ee3e`) it was `19 failed | 14 passed (33)`.

## Findings

1. [minor] `apps/api/src/modules/plans/routes.ts:729` and `:796`, `apps/api/src/modules/guests/routes.ts:423`. **When a spending limit or a no-go was what stopped every place, taking it back does not make the plan look again.** It locks about 5 minutes before the start.
   - Steps, all on our screens: one friend's limit rules out every place. The vote closes and the organiser is asked twice. The friend then raises or clears the limit on the plan.
   - Proved: a place can win from that moment, but the plan waits 340 minutes. It locks 4 minutes before dinner, and that is when everyone hears "It's on". The organiser is not asked again.

   | After the close | Merged | With the fix |
   | --- | --- | --- |
   | A member raises the limit | 4 minutes before the start | 269 minutes before |
   | A member clears it | 4 | 269 |
   | A guest raises theirs on the guest page | 4 | 269 |
   | The organiser removes the guest whose limit it was | 4 | 4 (not in the fix I tried) |

   - Why minor: the plan has a timer, it locks before its time, and the organiser was asked and can tap "Lock it now". On main it never locks. But this is a natural next step after "nothing fits everyone", so I would fix it soon.
   - The hand-over says only "a change no tap reports" waits for the last look. These are taps on the plan itself.
   - Smallest fix, tried in my copy: call `queueLateCheck` at the end of `putNeeds`, `deleteNeeds` and `putGuestLimits`. `deleteGuestLimits` and `removeGuest` (`plans/guests-admin.ts:111`) need the same line; I did not try those two.

2. [minor, no screen gets there] `apps/api/src/modules/guests/routes.ts:527`. **On a "when?" plan, a guest's time tap does not make the plan look again, so it can still stay open with no timer.**
   - Proved: two times, today and tomorrow, and both places passed. Today's time comes, and the chat says "The time came before this plan was decided", although tomorrow is still possible. The guest says In, then taps tomorrow. A place can now win, but there is no timer and nothing locks. Main does the same, without the chat line.
   - A member's tap does queue a look (`plans/routes.ts`, `putAvailability`). Only the guest's does not.
   - Why minor: no web or phone screen makes time slots today, so only the API gets there.
   - Smallest fix, tried: `queueLateCheck` after `answerSlots`. The plan then closes again within the hour.

With the fix for both, the plan, guest, vote, limit, worker and scenario tests pass: `276 passed | 1 expected fail`, `251 passed | 9 expected fail`, `268 passed`. The API type check is clean.

Minors 2, 3 and 4 of the PXSTALE2 review are still open. They are on main now and are not counted again.

## The questions asked

| Question | Answer |
| --- | --- |
| Is the case closed? | Yes, all three rows |
| Another way to leave a plan with no timer? | Only finding 2, through the API. Not found on any plan our screens can make |
| Is a plan ever announced after its time? | No. Worker away past the start, a vote after the start, votes 6, 4, 2 and half a minute before: it locks before the start, or says once that its time came |
| Double lock? | None. 8 plans with two workers at once, half with the organiser tapping "Lock it now", some with a late vote: one result each, one message per person |
| Repeated nagging? | No. Votes every 8 minutes for 48 minutes do not move the new closing time. With nothing changing, the organiser is asked twice in all. Asked again only when a place can win again: twice for each time the group changes its mind and back, over an hour apart |
| Friends nudged again when the vote closes again? | No, in the changes of mind above |
| The organiser leaves after the close | The new organiser is asked once, and the plan says its time came |
| A later time confirmed after the start | It closes again and locks before the new time |

**Random mixes.** 186 plans, 40 minutes to 10 hours away, where nothing could win at first. Each had one to four late changes: votes, a new place, limits, a guest's vote, settings, head count, another time, called off and back, people leaving. 97 locked, all before the start, with one result and one message per person. In the other 89 nothing could win, and the plan said so once. There was never a moment with no timer before the start. 46 of the 186 ran on the final merge, the rest on the merge with `936f6ee3e`.

## Tests

On the final merge, each part on its own fresh database.

| What | Result |
| --- | --- |
| API, the whole suite, part 1 of 4 | `Test Files  36 passed (36)`, `Tests  466 passed \| 1 expected fail (467)` |
| API, part 2 of 4 | `Test Files  36 passed (36)`, `Tests  396 passed \| 5 expected fail (401)` |
| API, part 3 of 4 | `Test Files  35 passed (35)`, `Tests  486 passed \| 4 expected fail (490)` |
| API, part 4 of 4 | `Test Files  35 passed (35)`, `Tests  485 passed (485)` |
| API modules with their own test setup: ask | `Tests  117 passed (117)` |
| takes, advisory, consents, editorial, freshness, seen | `143`, `39`, `31`, `6`, `20`, `20` passed, none failed |
| whatsapp | `Tests  9 failed \| 64 passed (73)`; main alone: `Tests  8 failed \| 65 passed (73)` |
| Huddle engine | `Test Files  20 passed (20)`, `Tests  270 passed (270)` |
| Type checks: every package but the marketing site, and the top-level `tests` folder | clean |
| Lint: API modules, contract and scenario tests | clean |

The API's production build also works (run on the first merge). Not run: web and phone tests, other services' tests, the marketing site's check (nothing there changed), GitHub Actions. Screens were read, not clicked.

**The WhatsApp failures are not from this branch, but one is a real fault on main.**
- With each file on its own database, five tests in three files still fail, and each of the three files shows the same crash: joining a plan by WhatsApp. `joinPlan` reads the web request's headers (`plans/routes.ts:412`, since `4ea9f21b8`), and the WhatsApp side calls it without a web request (`whatsapp/adapters.ts:181`). The job stops with "Cannot read properties of undefined (reading 'req')", and the person gets no answer. This needs its own fix.
- The other failures come and go with the order of the files. The ninth (`consent-race`) also failed once on main, and passes alone.

## For landing

- **Do not take the branch's whole `loop.ts`.** Main's `loop.ts` also holds `pf35fm` ("the decided card never says nobody voted when people did"), which the branch does not have. Taking the whole file would quietly undo it. Take the branch's side **only in the conflicting parts**: `git merge -X theirs <branch>` does this. The result is the branch's code plus `pf35fm`, and it is what I tested.
- The four conflicts: `loop.ts`, `plans-late-close.test.ts` and `plan/12-group-loop-build-out.md` (the branch's side), and `.handover/pxstale2.md` (main's side; the only difference is one line main took out).
- The commits have the right author, no credit lines and no vendor names.
- Nilay's yes is still not recorded on skipping the organiser's 15 minutes to confirm when a plan closes near its start.

Verdict: safe to land, with the merge done as above. Finding 1 is worth a small follow-up, and finding 2 can go with it.
