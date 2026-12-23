# pvdead-fix1: a late try never locks a plan whose time has started

Status: finished

**The code is in `.handover/pvdead-fix1.patch`, not as commits on this branch.** See "For the orchestrator".

Model opus, effort medium.

## For the orchestrator

- **How to take the work:** on `claude/pvdead-etgzol` (`c329ada7`), run `git am .handover/pvdead-fix1.patch`. Checked on a fresh copy: it applies and gives the same files I tested.
- **Why a patch:** my mistake. The local copy started at main, and I pushed the "started" note from there. That put this branch on main (`ce05c6e8`), not on `claude/pvdead-etgzol`. Moving it needs a force-push or a merge of main, and the brief forbids both. **Do not merge this branch in place of the patch: it holds no code.**
- **The patch has two commits:**
  1. The major: a late try never locks a plan whose time has started. It also carries `.review/pvdead-r1.md`.
  2. Minor 2: a plan that changes between failed tries is still decided. It can be left out if the separate task on main covers it.
- **It still lands after pf20.**
- **`claude/pvdead-etgzol` now conflicts with main** (`ce05c6e8`) in `apps/api/src/modules/plans/close.ts` and `services/agents/src/finder/extract.ts`. The review found no conflict with the older main. This patch adds none.
- **The branch name does not follow the repository's naming rule.** I pushed only to the assigned branch.
- No migration and no new setting.

## What changed

**1. The major.** When a deadline job gets through only after the plan's time has started, it now ends as `too_late`. The plan stays open, and nobody is told anything: no "It's on", no "vote now", no question to the organiser.
- It works for the older flow and the group loop. A "when?" plan is judged by the time slot that won.
- A vote cast after that does not lock the plan either. The organiser can still lock it, under the same rules as before.
- **A plan made at short notice still locks.** Its deadline can fall at or after its start. It locks when that deadline comes, and counts as late 5 minutes after it. The 5 minutes is my choice (`LOCK_GRACE_MS` in `apps/api/src/modules/plans/timers.ts`).
- Case F of `docs/runbooks/outage.md` now says that RECOVERED can also mean the plan was too late to lock.

**2. Minor 2.** From the second try on, the job reads the plan as it is now. Before, that began only after the fifth try.
- The first try still checks the version. So the older fault ("Most people") is not fixed here, as the brief asks.

Files: `lock.ts`, `loop.ts`, `slots.ts` and `timers.ts` in `apps/api/src/modules/plans/`, `apps/api/src/worker/handlers.ts`, `apps/api/test/worker/worker.test.ts`, `docs/runbooks/outage.md`.

## Tests

Only the files changed and those beside them, on a real database.

| What | Result |
| --- | --- |
| Worker and plan rules (final code) | `Test Files 2 passed (2)`, `Tests 52 passed (52)` |
| Plans, votes and scenarios, part 1 | `Test Files 8 passed (8)`, `Tests 134 passed, 1 expected fail (135)` |
| Part 2 | `Test Files 8 passed (8)`, `Tests 98 passed, 4 expected fail (102)` |
| Part 3 | `Test Files 8 passed (8)`, `Tests 122 passed, 3 expected fail (125)` |
| Part 4 | `Test Files 7 passed (7)`, `Tests 92 passed, 2 expected fail (94)` |

Typecheck is clean for the API. Lint is clean for the folders changed.

**The six new tests failed first:**
- Late try, older flow: got `locked: true`, wanted `too_late`.
- Late try without enough votes: got `extended`, wanted `too_late`.
- Short notice, two hours late: `expected 'locked' to be 'voting'`.
- Group loop, and "when?" plan: got `locked: true, how: deadline`. Shown by taking out only the group-loop check.
- Plan changed between tries: `expected 'voting' to be 'locked'`.

Not run: the full suite, web, phone, notify, browser journeys, pgTAP, GitHub Actions.

## Done when

- A late try never locks a plan or says "It's on" after its time has started: **yes**, in both flows.
- With a test that failed first: **yes**.
- Minor 2, only if small: **yes**, one line and one test.
- The review is copied into the branch: **yes**, here and in the patch.
- The older fault on main is not duplicated: **yes**.
- Based on `claude/pvdead-etgzol`, main not merged: **the patch is; this branch is not** (see above).

## Known limits

- A plan left open this way stays open until the organiser locks it or calls it off. Nothing closes it, and nobody is told why.
- If everyone's last vote comes in after the plan's start and its deadline was before the start, the plan no longer locks by itself. The organiser locks it.

## What is left

- Apply the patch, then a short check of findings 1 and 2.
- Minors 3 to 6 of the review are open. Only the RECOVERED wording for this new case is done.
