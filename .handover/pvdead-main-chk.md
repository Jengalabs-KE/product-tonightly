# pvdead-main-chk: short check of the pvdead merge

Status: finished

Model and effort: as the brief sets them (effort high). The model's name is left out of the repository on purpose.

**Result: ready to land. 0 blockers, 0 majors, 3 minors.** The report is `.review/pvdead-main-chk.md`.

## What changed

Two documents only: this one and the report. No code. The merge was made locally and not pushed.

## What I checked

- `claude/pvdead-main-integration-1oe8cx` at `45bb4bf92`, merged with `origin/main` at `f58ce8595`. No conflict.
- Main moved twice during the check. I ran everything again on the last one.
- The two things that differ from the reviewed part: both are main's own rule, and both are right.

## Tests

Merged with main at `f58ce8595`:

- API, four parts:
  - `Tests  485 passed, 1 expected fail (486)`
  - `Tests  396 passed, 5 expected fail (401)`
  - `Tests  1 failed, 515 passed, 4 expected fail (520)`
  - `Tests  519 passed (519)`
- API modules, each with its own settings: ask `124 passed (124)`, seen `20 passed (20)`, takes `143 passed (143)`, whatsapp `82 passed (82)`, whatsapp offline `29 passed (29)`, advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`
- `infra/monitoring/test.sh`: `Result: 91 passed, 0 failed`
- Typecheck and lint, API: clean

The one failure is in `plans-late-close.test.ts`. It fails the same on main and depends on the time of day.

## Done when

- Merged locally with main, not pushed: **yes**.
- Tests of each package it changes (the API is the only one): **run; one failure, which main has too**.
- All API module tests with their own settings: **run, all pass**.
- Type checks: **clean** (API).
- Sha of main named: **yes, `f58ce8595`**.
- The two differences checked: **yes**.
- Report with counts and "Tests:" at the top: **yes**.
- No steps to abuse anything: **yes**.

## Known limits

- Typecheck was run for the API only.
- The time-of-day runs moved the city's clock in the test database, not the machine's clock.
- Not run: web, phone, notify, contracts, the plan rules engine, browser journeys, pgTAP, GitHub Actions. The branch changes none of their files.
- The branch name does not follow the repository's naming rule. I pushed only to the assigned branch.

## What is left

- Land the branch.
- Finding 1 as a small job: a deadline job whose plan was deleted should end, not repeat for 7 days.
- Two sentences in the outage runbook (findings 2 and 3).
- `plans-late-close.test.ts` needs a set time of day, and one read of the clock. `docs/OPEN-ITEMS.md` has only the first.
