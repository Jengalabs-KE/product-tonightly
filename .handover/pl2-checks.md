Status: finished

Model and effort: sonnet, medium (as set in the brief).
Branch: claude/pl2-checks-jrekct (the one assigned branch; both items are on it). origin/oracle/pbp12 and origin/oracle/pbp01 are merged into it, on top of origin/main dc13a409.
Note: the assigned branch name carries a vendor name, against repo rule 8. Rename when landing if that matters.

## What changed

A (pbp12, honest words): commit "pl2-checks A"
- ops/tools/copylint-words.csv: the two narrow countdown rows are now one wider row. It covers either word order, more "left" verbs, number words, spelling and spacing forms and Sheng mixes. A clock time (usiku, asubuhi and so on) is not refused.
- New scarcity row for ticket and seat counts in words or with "tu". New held row for "bado dakika 10" (time still to go).
- The row "left and then a number" no longer also reports "zimebaki 5 mins" as scarcity.
- New tests in ops/tools/tests/test_copylint.py (class SwahiliCountdownNearForms).

B (pbp01, source register): commit "pl2-checks B"
- New column accepted_by in ops/sources/source-register.csv. Only Luma has a value: #53.
- ops/sources/register_check.py: the fixed Luma exception is gone. A row may be on only if Clear, or if it is "Ask Nilay" and cites a decision that exists in DECISIONS.md and names the source. No, Never, Paused, Unknown [U] and Feed terms [U] stay off whatever they cite. A bad citation fails even on an off row.
- ops/sources/README.md and tests updated.
- DECISIONS.md: decision #53 was not on main. I took the whole file exactly as it is on origin/mac/plansy-finish-plan, so it also brings #54, #55, #56 and the two to-do lines under them. It was taken whole so the two branches do not conflict. Row 54 refers to plan/24, which arrives with the finish plan branch.

## Tests

Failing before the fix:
- A: "Ran 48 tests" "FAILED (failures=52)" (failures count the sub-cases)
- B: "Ran 34 tests" "FAILED (failures=10, errors=3)"

After:
- python3 -m unittest discover -s ops/tools/tests: "Ran 230 tests in 15.027s" "OK (skipped=9)". All 9 skips: "the local Supabase Postgres is not running".
- register_check.py: "OK: 125 sources checked, 0 problem(s)"
- opscheck.py validate: "OK: 10 data files checked, 0 problem(s)"
- copylint.py words: "copylint words: 108 words (en 59, sw 49), 0 problems"
- copylint.py scan: "1629 files, 31 banned, 49 held, 0 waived", the same lines before and after part A. It exits 1 because of those existing hits, which are not from this work.
- ruff: "Found 7 errors", pyright: "6 errors" on the four changed Python files. Same counts and same ruff rules before my changes, so none are new. They were not run on main: these files are not on main yet.

## Done when

- Each major has a failing-then-passing test: yes, A and B (counts above).
- Merges cleanly into main: yes (git merge-tree). Also clean after origin/mac/plansy-finish-plan is merged into main first.

## Known limits

- A: the Swahili wordings were written without a native speaker. A word list cannot catch every phrasing.
- A: "Bado dakika 10" is reported (held), not refused, because it can also mean a plain arrival time.
- A: some strings are reported twice, as countdown and as scarcity (for example "Zimebaki siku chache").
- A: "Imebaki saa 2" with no time of day is still refused, although it could mean "it stays at 8 o'clock". Say "saa mbili usiku" or waive it.
- B: the check finds the source's name in the decision text. It cannot read whether the decision says on or off, so the person citing it must.
- B: ops/sources/sources.csv (the live switch file) was not changed or checked.

## What is left

- The orchestrator lands the branch.
- A native Swahili speaker reads the new test lists.
- Line for STATUS.md: "pl2-checks: fixed the two open majors (pbp12 Swahili countdown wording; pbp01 source register, Luma on under decision #53). On claude/pl2-checks-jrekct, waiting to land."
