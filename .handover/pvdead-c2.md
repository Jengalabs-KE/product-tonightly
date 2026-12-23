# pvdead-c2: round 2 check of the first fix

Status: finished

Model opus, effort high. Report only: `.review/pvdead-c2.md`. No product code changed.

**Verdict: the major is closed in the patch. 0 blockers, 0 majors, 4 minors. Tests: pass** (every test that failed here also fails without the patch).

## For the orchestrator

- **Do not land `claude/pvdead-fix1-nqctcr`: it holds no code.** The brief says it is built on pf20; it is main plus documents. The fix is the file `.handover/pvdead-fix1.patch` on it. Apply it on `claude/pvdead-etgzol` with `git am`. That is what I checked.
- pf20 lands first. `claude/pvdead-etgzol` now conflicts with main in two files, with or without the patch.
- **For Nilay:** should the organiser be told when a plan was too late to lock? Today nobody is.
- My branch name does not follow the repository's naming rule. I pushed only to the assigned branch.

## What changed

- `.review/pvdead-c2.md`: the report.
- `.handover/pvdead-c2.md`: this file.

## Tests run

- API, all of `apps/api/test`, in three parts: `Tests 502 passed, 1 expected fail (503)`, `Tests 525 passed, 9 expected fail (534)`, `Tests 2 failed, 556 passed (558)`
- Worker tests alone: `Tests 28 passed (28)`
- API WhatsApp, three runs: `Tests 2 failed, 71 passed (73)`, `Tests 1 failed, 72 passed (73)`, `Tests 1 failed, 72 passed (73)`
- The same WhatsApp suite without the patch, two runs: `Tests 2 failed, 71 passed (73)` both times
- Plan rules engine: `Tests 271 passed (271)`
- Typecheck and lint, API: clean

An earlier start of the API suite was stopped and thrown away: my parallel runs shared one counter file. The counts above are from clean databases.

## Done when

- Is the major closed: **yes in the patch, no on the branch as it stands**.
- Can a late try still lock or announce a started plan: **answered**. Only when the lock time is at or after the start, and for 5 minutes at most.
- Did the fix break anything: **answered**. Nothing major; two small side effects (findings 1 and 2).
- Diff tests with the database, and type checks: **yes**.
- Report only, with counts and the tests line at the top: **yes**.
- Main not merged: **yes**.

## Known limits

- Web, phone, notify, contracts, browser journeys and pgTAP were not run. The patch changes none of their files.
- The late tries were made by moving a plan's times in the test database, not by waiting.

## What is left

Land pf20, then the patch. Finding 1 is one number and worth doing with it.
