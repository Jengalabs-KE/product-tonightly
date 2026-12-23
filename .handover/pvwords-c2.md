# pvwords-c2: honest-words check, check of the first fix (round 2)

Status: finished

Run as: opus, effort high (as set in the brief).

Result: 0 blockers, 2 majors, 5 minors. Tests: pass. The report is `.review/pvwords-c2.md`.

## What changed
Only `.review/pvwords-c2.md` and this file. No code was changed. The local merge was not pushed.

## Findings in short
- Major 1 (a closing reason excuses a timer) is not fully closed. All 30 listed lines are stopped. 42 of my own pushing
  lines still pass that `main` refuses; 36 are clear pushes. The words before the place are not checked.
- Major 2 ("tonight" hides a "saa" countdown) is not fully closed. All 4 listed lines are stopped. 32 of my own lines
  still pass, when the push comes before the hour or uses a word that is not listed. They pass on `main` too.
- A rough version of the two suggested fixes caught 40 of the 42 and 30 of the 32. It changes one of the branch's
  own test lines from "pass" to "ask a person".

## Tests run
- `test_copylint.py`: "Ran 59 tests in 18.932s", "OK"
- `test_opscheck.py`: "Ran 62 tests in 0.461s", "OK"
- The branch's tests against the round 1 branch: "Ran 59 tests in 16.675s", "FAILED (failures=62)", as expected
- `copylint.py words`: "copylint words: 118 words (en 60, sw 58), 0 problems"
- `copylint.py scan`: exit 1 as on `main`, "copylint: 1725 files, 31 banned, 49 held, 0 waived, 0 to ask"
- `opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `brand/social/check.py`: "All checks passed."

## Done when, line by line
- Fix branch reviewed, merged locally with `origin/main`, merge not pushed: met. The branch already held that `main`.
- Say whether both majors are closed, with my own new lines: met. Neither is fully closed.
- Count the pushing lines that now pass and that `main` refused: met. 42 of 156.
- Run the diff tests: met.
- Report only, with the counts and "Tests:" at the top: met.

## Known limits
- No native speaker checked my Swahili or Sheng, or which lines I called pushing or honest.
- I wrote the lines to find gaps, so the counts are not rates for normal copy.
- The full test suite was not run.

## Left, for the orchestrator
- This was the last round and two majors are open. Decide: fix both as the report suggests, or land with them written down.
- Minor 3 would be a third major if "an honest notice refused" is read word for word.
- When landing, squash with a clean message: one merge commit message and two hand-over lines hold a branch name that
  repo rule 8 does not allow.
