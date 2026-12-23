# PFRANKM-REV hand-over

Status: finished

Model: opus. Effort: high (both as set by the brief).
Branch: `claude/pfrankm-rev-tatffu` (assigned to this session).

Reviewed: `origin/claude/product-tonightly-fix-hze66t` at `2a0c9d074`, only the commits after `5a970c9ce`.
Report: `.review/pfrankm-r1.md`.

## Result

Blockers 0, majors 1, minors 3. Tests: pass. Verdict: fix needed.

- **Major:** Tilly's picks for a Plan can still choose a place that has not opened, with no notice to the group. The new rule is in the engine, but `find_things` does not pass the place's status to it. The gap is older than the branch; the fix for finding 6 misses it.
- **Minors:** the third-pick fix is on a path the app does not use; the new notice note would be lost on that same path; a place stays out of picks after its opening day until staff change its status.
- No food or safety limit is loosened: 6,000 made-up asks, before against after, brought back nothing a hard rule had left out.

## What changed

Only `.review/pfrankm-r1.md` and this file. No code. Scratch tests were run in a separate copy and not kept.

## Tests run

On the branch as it is:

- `packages/ranking` (`engine-minors`, `engine`, `today`): `Test Files  3 passed (3)`, `Tests  56 passed (56)`
- `apps/api` (`picks-minors`, `engine-paths`, `picks-wiring`, `picks-eval`): `Test Files  4 passed (4)`, `Tests  21 passed (21)`
- New tests on the start point: `Tests  5 failed | 3 passed (8)` and `Tests  2 failed (2)`, as they should
- 50-ask set, before and after: `Total: 44 of 50 pass (88%)`
- Type checks of ranking and the API, and lint of the changed files: no errors

## Done when

- Only the added commits reviewed, findings 6 to 9: **yes**.
- A place closed or not yet open is never picked: **checked; not met** for "not yet open" (the major).
- No food or safety limit loosened: **checked; met**.
- Diff tests and type checks run on the branch as it is: **yes**.
- pf20's own open findings not counted: **yes**.
- Report with counts and "Tests:" at the top: **yes**.

## Known limits

- No Docker here, so nothing that needs the database was run. The major was shown with the real search and pick code, and a stand-in for the database search and the group score.

## Left

1. Fix the major, and correct the STATUS.md lines proposed in `.handover/pfrankm.md`.
2. A second review of that fix.
3. Landing still waits for pf20 on `main`.
