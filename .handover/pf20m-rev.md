# pf20m-rev: first review of pf20m (screen claims U25 to U67)

Status: finished

Model: as named in the brief. Effort: high.

Result: **0 blockers, 2 majors, 7 minors. Not ready to land.** The report is `.review/pf20m-r1.md`.

## The two majors

1. "How was it?" disappears from Activity at 9pm on the day it is sent (`services/notify/src/api.ts:142`). Proved on the test database.
2. Lint fails in `contracts` and `agents`: one unused import in each. The project's own check before a push stops on it.

Both are a line or two to fix. Finding 3 (WhatsApp still says "Ideas for Saturday") is best done in the same go.

## What changed

Two files, both new: `.review/pf20m-r1.md` and this one. No product code was touched.

## Tests run

- contracts: `Test Files 25 passed (25)`, `Tests 349 passed (349)`
- huddle-engine: `Test Files 20 passed (20)`, `Tests 239 passed (239)`
- agents: `Test Files 1 failed | 48 passed (49)`, `Tests 4 failed | 2217 passed (2221)`. All 4 are in the cost map test, from code that is the same on `main`
- notify unit: `Tests 29 passed (29)`; notify database: `Test Files 3 passed (3)`, `Tests 54 passed (54)`
- API: `Tests 17 passed (17)` (screen-claims, trending), `Tests 34 passed (34)` (takes), `Tests 2 passed (2)` (source-label)
- admin unit: `Test Files 14 passed (14)`, `Tests 108 passed (108)`
- site: `tests 27`, `pass 27`, `fail 0`
- web: `Test Files 133 passed (133)`, `Tests 2122 passed (2122)`
- phone: `Test Files 1 failed | 119 passed (120)`, `Tests 1 failed | 1916 passed | 2 skipped (1919)`. The failed file passes alone: `Tests 50 passed (50)`
- Page weight, fresh build: `61 measured, 0 over 300.0 KB`, biggest 299.2 KB
- Type checks: clean in all nine packages. Lint: fails in two (major 2), clean in seven

## Done when

- Read the pf20m hand-over and the task it names: done (`docs/quality/SCREEN-CLAIMS-2026-12-22.md`, U25 to U67).
- Review only its own commits over the pf20 start: done. How its merge settled conflicts was read too.
- Do not merge main, do not count pf20's own findings: kept.
- Run the diff tests and type checks: done.
- No steps to abuse anything: kept.
- Report only, with counts and "Tests: pass/fail" at the top: done.

## Known limits

- Not run: the browser journey, the Playwright specs, the API's full suite, a real phone.
- The cost map failures were not run on `main`; the files behind them were compared and are the same.
- Findings 3 to 9 are by reading. Finding 1 was run. Finding 2 is lint's own output.
- The local database was made for this review and is stopped. The throwaway test was not committed.

## What is left

A fix session for the 2 majors, then a short check. pf20 must land first.
