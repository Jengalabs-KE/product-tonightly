# PXSTALE3 review, round 1

Status: finished
Model and effort: the model named in the brief, effort high
Branch reviewed: `pxstale3-timer-closure-gws8bg` at `e51ffa1cf`, merged locally with `main` at `f8f6376d2` (not pushed)

## What changed

Only two files: the report `.review/pxstale3-r1.md` and this hand-over. No code.

Result: 0 blockers, 0 majors, 2 minors. Safe to land. **Take the branch's side only in the conflicting parts of `loop.ts`**; the whole file would undo `pf35fm`.

## Tests

On the final merge, on fresh databases with all 139 migrations:

- API, four parts: `Tests  466 passed | 1 expected fail (467)`, `Tests  396 passed | 5 expected fail (401)`, `Tests  486 passed | 4 expected fail (490)`, `Tests  485 passed (485)`
- API modules: ask `117 passed`, takes `143`, advisory `39`, consents `31`, editorial `6`, freshness `20`, seen `20`
- whatsapp: `Tests  9 failed | 64 passed (73)`; main alone `Tests  8 failed | 65 passed (73)`. Not from this branch
- Engine: `Tests  270 passed (270)`
- Type checks and API lint: clean

## Done when

- The case is closed: yes, all three rows lock.
- No other way to leave a plan with no timer: one left, through the API only (minor 2). None found on plans our screens can make.
- No plan announced after its time: none found.
- No double lock or repeated nagging: none found.
- All the API tests and type checks run: yes. The WhatsApp failures are on main too.
- The sha of main said: yes, `f8f6376d2`.
- Report only, counts and "Tests" at the top: yes.

## Known limits

- `main` moved to `c9c28b49e` at the end. It touches no API code, so the tests were not run again.
- 140 of the 186 random plans ran on an earlier merge, with main at `936f6ee3e`.
- Time was passed by moving the plan and its timers, not by waiting. Screens were read, not clicked.
- The marketing site's type check, and web and phone tests, were not run.

## What is left

- Land the branch, as the report says.
- A small follow-up for minors 1 and 2.
- **On main, not from this branch: joining a plan by WhatsApp crashes since `4ea9f21b8`.** It needs its own fix.
