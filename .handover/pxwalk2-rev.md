# pxwalk2-rev: check of the first-visit walk fixes, round 1 of 2

Status: finished

Model and effort: the ones the brief set, high. No helpers.

Reviewed `f069ee9d9` against `origin/main` at `e3e7d0d6f`. The report is `.review/pxwalk2-r1.md`.

## Result

May it land: no, not yet. Blockers 0, majors 1, minors 7.

The major: finding m10 of the walk is called mended, but "Open source" is still drawn over the source line on every Ask card. It is one line of style, tried in the browser. Everything else in the table is so.

## Founder said

Nothing was typed in this session after the brief.

## What changed

Only this file and `.review/pxwalk2-r1.md`. No product code. Fixes were tried in copies outside the repository and thrown away.

## Tests run

The whole website app, once, alone:

- ` Test Files  1 failed | 236 passed (237)`
- `      Tests  1 failed | 3131 passed (3132)`
- The red one is an unsteady older test. Alone, 8 runs a side: 0 red on the branch, 1 red on main.

The size check, alone, right after, because a red test stops it from starting:

- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`

The new tests against main's code, to see them red:

- ` Test Files  5 failed (5)`
- `      Tests  14 failed (14)`

`services/agents`, `test/ask-words.test.ts` and `test/finder`:

- ` Test Files  7 passed (7)`
- `      Tests  336 passed (336)`

One earlier start of the whole app does not count: the shared packages were not built yet.

No CI was run.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The two web servers for the browser check are stopped as well.

## Known limits

See "Not checked" in the report. In short: made-up answers in the browser, no real phone, no real screen reader, types and lint not run again.

## What is left

- The one line for the major, then round 2.
- The rows for `docs/OPEN-ITEMS.md` are ready in the report. They are not put in, because this session only reports.
- The assigned branch name does not follow rule 8 of the repository's rules. Rename it when landing.
