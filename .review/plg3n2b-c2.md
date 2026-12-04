Check: 2
Fixed: 2
Still open: 1
Tests: pass
1. [major] apps/api/src/modules/plans/notices.ts:199 Round 2 finding 1 is only half fixed: three places added one at a time still give two notices at a normal pace. The gathering delay is fixed at 60 s from the FIRST place and never slides, because `enqueue` drops a later place's job under the same key and keeps the first run time. Probe B, through the routes with the worker run after each action: places at 0 s, 40 s and (after the minute) 80 s give notices `[2, 1]`: two at 60 s, and the third after the 30-minute window. Probe D: a friend's vote inside the gathering minute runs the vote's own check at once (`groupNewPlaces`, line 249), which tells the first place alone; the next two follow after the window, so each voter gets two notices (`[1, 2]`). Fix: let the gathering job slide while it is still gathering (on a new place, move its `run_at` to now + 60 s, with a cap such as 5 minutes from the first place, and never move a window job), and have `groupNewPlaces` hold places younger than the gathering delay when it runs from a vote, leaving them to the gathering job. Test both with the worker run after each action and places spaced past the minute.

## Round 2 majors, one by one

| Round 2 | Result | Probe (through the routes, `env.worker.tick()` after each action) |
|---|---|---|
| 1 three places, one grouped notice | **Still open** (finding 1 above) | A: three places inside the minute, worker after each: one notice `[3]`, passes. B: places spaced past the minute: `[2, 1]`, fails. C: a place added while a delayed window job is queued joins that job: notices `[1, 2]`, the second covering both late places, so nothing is lost; passes. D: a friend votes inside the minute: two notices to each voter, `[1, 2]`. |
| 2 head count through `updatePlan` | **Fixed** | E: Simple, organiser and 2 friends picked, 1 friend invited. `updatePlan` head count 4, worker: no prompt (3 of 4). Head count 3, worker twice: one `everyone_voted`. Head count set to 3 again, worker: still one. |
| 3 two-hour clause with a friend invited | **Fixed** | F: Simple, no head count, 1 friend invited, organiser and friend pick the same place 1 hour after sharing: no prompt, and a `plan.check_lock:two_hours:<plan>` job is queued about 60 minutes ahead (between 58 and 61). Two hours on, the job comes due, worker twice: one `early_agree`. `leaderTally` matches the engine's own K5 leader and tally (`lockStep`, plan.ts:308), so it cannot disagree with the step. |

## Minors 4 and 5

- 4 (`maybe` holds the wait): **fixed**. Probe H: organiser and a friend on different places, a third friend on `maybe`: no prompt; that friend then answers out through `setMyState`: one `everyone_voted`. Probe G: with the friend on `maybe` and 2 In on one place, the two-hour check still gives `early_agree`.
- 5 (guest "out" queues a check): **fixed**. Probe I: a guest joins (in, no pick), then answers out on the guest page; `answerGuestPlan` queues `plan.check_lock` and the worker gives one `everyone_voted`. The call sits inside the guest's transaction and only on an open Plan.
- 6 and 7 were left on purpose and are not worse. The fix touches no Tilly path (6). For 7, the new delayed jobs belong to their own Plans, so another file's worker cannot take this Plan's check through them; `plan-rules` passed both in the set and alone.

## New problems from the fix

None found at blocker or major level besides finding 1. No double prompt: in probe E the head count set twice and the worker run three times give one prompt; the two-hour job, the vote's check and the gathering job share the Plan row lock and `raiseLockPrompt`'s once-only check. No lost notice: probe C shows a place added under a queued window job is told when the window ends.

## Tests run

Own Postgres 16 on port 54422 (outside the repo, `/var/tmp/plg-pg`), PostGIS 3.4.2, pgvector 0.8.0 built from source, stand-ins for `auth`, `realtime` (with the `event` column), `storage` and `vault`, all 59 migrations, `TEST_DB_REUSE=1`. `huddle-engine`, `geo` and `fixtures` built.

- `pnpm --filter @tonightly/api exec vitest run test/contract/plans-notices.test.ts test/scenarios/sc-01.test.ts test/scenarios/sc-05.test.ts`: pass. `Test Files 3 passed (3) / Tests 50 passed | 1 expected fail (51)`.
- `pnpm --filter @tonightly/api exec vitest run test/guests test/contract/plans.test.ts test/contract/plans-timers.test.ts test/contract/plan-rules.test.ts`: pass. `Test Files 6 passed (6) / Tests 85 passed (85)`.
- `plan-rules.test.ts` alone: pass, `Tests 23 passed (23)`. In the set above it also passed (the round 2 finding 7 race did not show this time).
- `pnpm --filter @tonightly/api typecheck`: pass (after a full workspace install; with only the API's dependencies installed it failed in other packages for missing `zod` and `postgres`, nothing in the API).
- `pnpm --filter @tonightly/api lint`: pass.
- Probes A to I in a scratch test file, deleted before committing: 8 passed, B failed (and D printed the split). These are the evidence for the table above; they are not committed.

`Tests: pass` covers the brief's runs. The open major is shown by probe B and D, not by a committed test: the fix's own test adds all three places inside the minute.
