Status: finished

Task: PL2 fix for .review/pl2-checks-c1.md (the major in finding 1, finding 4, finding 3's real case).
Run as: the model configured for this session (the Sonnet model in the brief), effort medium.

## What changed
- Started from origin/claude/pl2-checks-jrekct (merged into this branch, which already sat on main) and copied in the review file.
- ops/tools/copylint-words.csv: general countdown patterns for time running out (incl. mda, time, taimu spellings and "nearly over"),
  ends in a stated time, anyone left with a time, "you have / there are only N", other verb forms of baki,
  and English only/just in the middle. Clock times, dates and distances are left alone.
- ops/sources/register_check.py: a repeated decision number is an error; a source cannot be on when its cited decision says it waits.
- ops/tools/copylint.py header: what is not caught, and that a Swahili speaker checks public copy. ops/sources/README.md updated.
- Tests: 28 everyday countdown wordings (one new test), 19 ordinary sentences that stay allowed, 6 register tests.

## Tests
Before the fix, with the new tests in place: "Ran 238 tests", "FAILED (failures=28, errors=2, skipped=9)".
After:
- python3 -m unittest discover -s ops/tools/tests: "Ran 238 tests in 12.324s", "OK (skipped=9)" (the 9 need a local database)
- python3 ops/tools/copylint.py words: "copylint words: 112 words (en 59, sw 53), 0 problems"
- python3 ops/sources/register_check.py: "OK: 125 sources checked, 0 problem(s)"
- python3 ops/tools/opscheck.py validate: "OK: 10 data files checked, 0 problem(s)"
- python3 ops/tools/copylint.py scan: "copylint: 1629 files, 31 banned, 49 held, 0 waived", output identical to the scan before the change

## Done when
- Failing-then-passing tests for each: yes (countdowns, duplicate number, waiting source).
- ops/tools and ops/sources tests green: yes (the ops/sources tests live in ops/tools/tests).
- copylint scan gives no new hits on existing files: yes. A first draft added one (an eval fixture using "saa nne" as a clock time); fixed.

## Known limits
- See the header of copylint.py. Finding 2's rarer forms still pass.
- "Mna saa moja tu" passes: a bare "saa N" after "have only" is read as a clock time.
- A true allowance such as "Kuna siku mbili tu za kurudisha" would be refused; waive with a reason.
- "Muda umeisha" (time is up, as in an expired code) stays allowed.
- The waiting check reads only the cited decision and only the words waits, waiting, "confirmed ... before".
  A later reversal, "stays off", or a Clear row with no citation is not noticed.
- No native speaker has checked the Swahili or Sheng.
- The merge commit on this branch has git's default message, which includes the branch names and so names the AI vendor
  (repo rule 8, as in review finding 5). It was already pushed and history is not rewritten here: squash or reword when landing.
  The older merge commits from jrekct are the same.

## Left
Nothing for this task. The orchestrator lands the work.
