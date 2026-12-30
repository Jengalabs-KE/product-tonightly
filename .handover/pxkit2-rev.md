# pxkit2-rev: check of pxkit2, round 1 of 2

Status: finished

Ran as: the model tier the brief named (the identifier is left out of this pushed file, per the session rule), effort: the brief said high; the session's own setting was not checked.

Checked: 7a8e11c7e against main 08a821019. Report: `.review/pxkit2-r1.md`.

## Result

May it land: **no, not yet.** Blockers 0, majors 2, minors 5.

1. New: an address that really ends in "'s" is cut, so its card is for another page.
2. Also on main: an address still being typed is reported half-written when a word or ".com" is added in one step. Its open row (#3) was taken out too early.

Both are small. A one-line fix for the second was tried on a copy and works for the two triggers it was run with. Three older faults that fit the brief's word "major" are the same on main; they have ready rows and do not hold this branch.

Held up: Send sends once on a double tap (main sends twice), nothing more leaves the phone, and a recorded no holds.

## What changed

Only this file and the report. No code, no test, no open item was changed. The rows for `docs/OPEN-ITEMS.md` are ready in the report.

## Tests run

- Phone app whole, once, in two halves: `Test Files  97 passed (97)`, `Tests  1403 passed (1403)`; `Test Files  97 passed (97)`, `Tests  1689 passed | 2 skipped (1691)`.
- Phone kit whole: `Test Files  35 passed (35)`, `Tests  1481 passed (1481)`.
- New tests on the old code: `Tests  32 failed | 16 passed (48)`; `Tests  6 failed | 167 passed (173)`; the offline one `Tests  1 failed | 43 passed (44)`.
- Types, both packages: exit 0. Lint on the changed files and folder: exit 0.
- Own probes on main and on the build, not kept: the box, the phone sheet, a recorded no, and a comparison of what would be sent.

No database test, no workflow run.

## "Done when", line by line

- The report is pushed: yes, with this file.
- No test runs any more: yes.

## Known limits

- Nothing was tried on a phone, with a real keyboard, real dictation or a real screen reader.
- The largest text was read in the code, not seen.
- The recorded no was tried signed out only.
- This session's branch name does not follow the repository's branch-name rule; keep it out of the merge subject.

## What is left

- Round 2, after the two majors are fixed or the owner accepts them.
