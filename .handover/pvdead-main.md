# pvdead-main: plan deadlines, nudges and asks, brought onto main

Status: finished

Model model, effort medium. Built on main at `40d5c1d1`.

**One thing in the reviewed part was left out on purpose: the 5-minute exception for plans that have already started.** Main has a landed rule that forbids it. See "What I settled", point 3.

## What changed

- A deadline job that keeps failing is never dropped. It raises one alarm per plan and runs again every 5 minutes until it works, for up to 7 days.
- A re-opened plan nudges people like a new one.
- Open asks for another place lapse when a plan is re-opened, called off, expires, has happened, or loses its last member.
- The two-worker test fails when the lock is taken out.
- The health check, its README and case F of `docs/runbooks/outage.md` match the new worker.
- No migration and no new setting. No web, phone or shared package file changed.

## What I settled

I took the four fix commits from `pvdead-etgzol` and the two commits in the patch. The merge commit was left behind: it is pf20's work, which main has.

1. **`plans/close.ts`, calling a plan off: both kept.** Main closes bookings left behind; this part lapses the open asks. Both run.
2. **`worker/handlers.ts`, the deadline jobs: main's rule, plus this part's list of jobs that are never dropped.** Main ignores the plan's old version on every try. This part did so only from the second try, so main's rule already covers it. This also covers the code in the patch's second commit. Its test came over and passes.
3. **`plans/lock.ts` and `plans/loop.ts`, a plan whose time has started: main's rule.** Main and the patch fixed the same major in two ways.
   - Main: once a plan has started, no timer or vote locks it. The job ends as `started`, and the plan's own chat says so once.
   - The patch: the same, but the job ended as `too_late` in silence, and a plan whose lock time fell at or after its start could still lock for 5 minutes.
   - Both cannot be true. Main's rule is reviewed and has its own tests. Main also refuses a deadline after the start, or moves it to before the start, so the exception had almost no case left.
   - So `tooLateToLock`, `lockStartOf` and the 5-minute grace were not brought over.
4. **Tests of the patch: all kept, worded for main's rule.** They expect `started`, and one line in the plan's chat. The short-notice test now expects a started plan to stay open.
5. **`screen-claims.test.ts`: commit skipped.** Main already has the same change.
6. **The runbook** says `started` and names the chat line.
7. **The first review** (`.review/pvdead-r1.md`) came with the patch. I shortened the branch names in it.

## Did any behaviour change beyond keeping both?

- **Against main: no**, apart from the fixes listed under "What changed".
- **Against the reviewed part: yes, two things**, both from point 3. A plan that has started never locks by itself, not even within 5 minutes of its lock time. And the plan's chat says once that its time came, where the part said nothing.
- Findings 1, 2 and 4 of the second review were about the code left out. Finding 3 is partly met: the plan now says so in its chat, but the organiser still gets no message.

I compared the final code with the reviewed part line by line. Only the points above differ.

## Tests

Real database, a separate one for each part.

| What | Result |
| --- | --- |
| API, all of `apps/api/test`, part 1 | `Test Files 49 passed (49)`, `Tests 619 passed, 1 expected fail (620)` |
| Part 2 | `Test Files 1 failed, 47 passed (48)`, `Tests 1 failed, 613 passed, 9 expected fail (623)` |
| Part 3 | `Test Files 48 passed (48)`, `Tests 669 passed (669)` |
| API WhatsApp, with the database | `Test Files 10 passed (10)`, `Tests 82 passed (82)` |
| API WhatsApp, without it | `Test Files 3 passed, 1 skipped (4)`, `Tests 20 passed, 9 skipped (29)` |
| Plan rules engine | `Test Files 20 passed (20)`, `Tests 272 passed (272)` |
| `infra/monitoring/test.sh` | `Result: 89 passed, 0 failed` |
| Web first screens | `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`. Plan page `/p/...`: 278.7 KB |
| Typecheck and lint, API | clean |

**Failing on main too** (same test, same error, on a clean copy of main at `40d5c1d1`):
- `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": `This Plan is decided or closed. Votes and changes are off.` It is the one failure in part 2. I did not look for its cause.

Not run: web and phone unit tests, notify, contracts, browser journeys, pgTAP, GitHub Actions. This part changes none of their files. Typecheck was run for the API only.

## Done when

- Branch made from main, with only this part's own work: **yes**.
- Both behaviours kept where they clash: **yes, except point 3**, where they contradict each other and main's stands.
- Nothing wider changed: **yes**.
- All tests of each package changed (the API is the only one): **run; one failure, which main has too**.
- API WhatsApp tests, type checks, web first-screen check with the plan page under 300 KB: **yes**.
- What fails on main too: **said above**.

## Known limits

- **Put the new health check and the new worker live together**, or the alert clears after an hour.
- `/me` is 0.2 KB under the limit. This part does not touch it, but the next change to that page may fail the check.
- Asks already stuck open on staging stay open. That needs a one-off clean-up.
- A plan that is moved, or brought back after being called off, can still lose its nudges. The part's own hand-over names this too.
- `scripts/db-start.sh` failed on a machine with no database network yet. I made the network by hand and did not change the script.
- The branch name does not follow the repository's naming rule. I pushed only to the assigned branch.

## Line for STATUS.md

> **23 Dec 2026: plan deadlines, nudges and asks (pvdead).** A deadline that keeps failing raises one alarm and is tried every 5 minutes until it works. A re-opened plan nudges again. Asks for another place close when a plan is re-opened or ends. The two-worker test now needs the lock.

## What is left

- Land this branch.
- **For Nilay:** should the organiser get a message when a plan's time came before it was decided? Today it is only a line in the plan's chat.
