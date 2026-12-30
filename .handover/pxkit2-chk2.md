# pxkit2-chk2: check of the repair, round 2 of 2

Status: finished

Ran as: the model tier the brief named (left out of this pushed file, per the session rule), effort high.

The report: `.review/pxkit2-r2.md`. Reviewed commit 5c24ce914. Verdict: may it land: **no, not as it is.** One new major; a repair of a few lines was tried and works. If the owner accepts that known limit as it is, nothing else in the check holds the branch.

## What changed

Only these two files. No source file was touched: this is a report. The tried repairs were made on a copy outside the repository and are written out in the report.

## In short

- Round 1: both majors, the five minors and the older ones 1 and 3 are closed. Older 2 is closed but for one way round it.
- New major 1: addresses with raw letters of a script without spaces are cut, and their rest is asked.
- Major 2 (also on main): a too long text put over a longer one is still cut at Send.
- Four minors. Four older things, the same on main; one of them is a double tap on Tilly's answer buttons or "Try again".
- A recorded no holds. Nothing in the box is sent twice.

## Tests run

- Phone app whole, once, alone: `Test Files  194 passed (194)`, `Tests  3123 passed | 2 skipped (3125)`. A first start was stopped: the shared packages were not built, so no test loaded.
- Phone kit whole: `Test Files  35 passed (35)`, `Tests  1517 passed (1517)`.
- Types, both packages: exit 0. Lint on the changed files and folder: exit 0.
- New tests on the source before the repair: `Tests  29 failed | 55 passed (84)` and `Tests  22 failed | 135 passed (157)`.
- Own probes, not kept: 300,000 mixed texts through the old and the new rule, 562 typed texts, 20 cases in the sheet on the branch and on main, the largest text in the web build.
- No database test, no workflow run.

## "Done when", line by line

- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- Nothing was tried on a phone or simulator. See "Not checked" in the report.
- The assigned branch name does not follow the repository's branch-name rule. Give it another name when it lands, and keep the old name out of the merge subject.

## What is left

- Major 1 before landing (the lines are in the report), with a table row for each case; major 2 is one more line.
- The ready rows for `docs/OPEN-ITEMS.md` are in the report; that file was not touched.
