# pxkit2-chk3: short check of pxkit2-fix2

Status: finished

Ran as: the model tier the brief named, effort high. The model's name is left out of this pushed file, per the session rule.

Reviewed da0b9152b against 5c24ce914 and main (d9959bbac). The report is `.review/pxkit2-r3.md`.

## Result

May it land: no, not as it is. Blockers 0, majors 2, minors 4.

- Major 1, opened by this change: a question with a plain "?" in a script without spaces, straight after the first slash of an address, is not asked. 5c24ce914 asked it. A one-letter repair in two files was tried and works.
- Major 2, what is left of round 2's major 1: raw letters still cut an address in other places. It is a row in the fix's hand-over, but worse than main. A wider repair was tried and closes most of it. What stays is the owner's choice.
- Round 2's major 2 and older A are closed by their own triggers.

## What changed

Two files: the report and this hand-over. No source file, no test file, no row in `docs/OPEN-ITEMS.md` (the rows are ready in the report).

## Tests run

- Phone kit whole: `Test Files  35 passed (35)`, `Tests  1531 passed (1531)`.
- Phone app whole, once: `Test Files  194 passed (194)`, `Tests  3143 passed | 2 skipped (3145)`.
- Red without the change: kit table `Tests  11 failed | 87 passed (98)`; the app's link files `Tests  17 failed | 175 passed (192)`.
- Types, both packages: exit 0. Lint, the kit and the app's `ask` folder: exit 0.
- The two tried repairs, each: `Tests  98 passed (98)` in the kit table and `Tests  201 passed (201)` in the app's link files (192 of the repository, 9 of my own probes).
- No database test, no workflow run.

## "Done when", line by line

- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- Nothing was tried on a phone or simulator, or with a real screen reader.
- The tried repairs ran with the box's tests only, not with the whole runs.
- The shared packages were built one by one, because the repository's build runner does not start in this container. The packages and the tests are the same.
- The branch this session was assigned does not follow the repository's branch-name rule; give it another name when it lands, and keep the old name out of the merge subject.

## What is left

- The owner's choice on major 2, and the one-letter repair of major 1 with a table row.
