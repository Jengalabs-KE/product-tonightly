# pvdead-rev: first review of pvdead

Status: finished

Model opus, effort high. Report only: `.review/pvdead-r1.md`. No product code changed.

**Verdict: not ready to land. 0 blockers, 1 major, 5 minors. Tests: pass** (every test that failed here fails on main too).

## For the orchestrator

- **The task text and the branch do not match.** The brief speaks of removed code. pvdead is about plan deadlines, nudges, asks and the two-worker test. I reviewed what the hand-over names, and also checked the little code the branch removes: all of it is unused.
- **The branch is built on pf20**, so I reviewed only its own commits and did not merge main.
- **The major:** if a deadline's fault clears only after the night is over, the plan still locks and everyone is told "It's on".
- **A bug on main today, not from this branch:** a group plan never decides itself after someone sets "Most people" or the "then:" line. One line in the code this branch rewrote fixes it. Please have it fixed in the same round.
- **Main's browser journeys are broken:** 13 of 16 fail on one old test step. The one-line fix is in the report.
- **My branch name does not follow the repository's naming rule.** I pushed only to the assigned branch.

## What changed

- `.review/pvdead-r1.md`: the report.
- `.handover/pvdead-rev.md`: this file.

## Tests run

- API, all of `apps/api/test`, in six parts: `Tests 95 passed (95)`, `115 passed (115)`, `101 passed (101)`, `82 passed, 10 expected fail (92)`, `1 failed, 597 passed (598)`, `1 failed, 587 passed (588)`
- API Ask: `Tests 1 failed, 117 passed (118)`. API WhatsApp: `Tests 1 failed, 72 passed (73)`
- Contracts: `Tests 347 passed (347)`. Web: `Tests 513 passed (513)` and `Tests 1428 passed (1428)`. Phone: `Tests 354 passed, 2 skipped (356)`
- notify: `Tests 1 failed, 275 passed (276)`; its database tests `Tests 105 passed (105)`. WhatsApp service: `Tests 1 failed, 867 passed (868)`
- Monitoring: `Result: 89 passed, 0 failed`
- Browser journeys: 13 failed, 3 passed, the same on main; with one test step corrected in my copy, `16 passed (1.6m)`
- Typecheck clean on six packages. Lint clean on api, contracts and the touched web and phone folders.

## Done when

- Read the pvdead hand-over and the task it names: **yes**. The task is described in the hand-over; I found no separate brief file.
- Review its own commits only, main not merged: **yes**. A dry merge with main has no conflict.
- Removed code is unused on web, phone, API, jobs and database: **yes**.
- Diff tests, type checks and lint run: **yes**.
- No steps to abuse anything: **yes**.
- Report in `.review/pvdead-r1.md` with counts and the tests line at the top: **yes**.

## Known limits

- The fix for the major was not tried. The fix for finding 2 and for the bug on main was tried in a scratch copy and works.
- The major was proved on the older plan flow. For group plans it is by reading.
- Not run: pgTAP, the full web and phone suites, a real phone, GitHub Actions.

## What is left

Fix finding 1 and finding 2, then a short check. pf20 lands first.
