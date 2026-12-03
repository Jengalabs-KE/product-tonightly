Status: finished
Model and effort I ran as: fable, high
What I did: Reviewed `origin/oracle/pex05-list-mac` at e736a80a against the spec and the plan row's done line. Read all 120 rows, recounted, ran validate, and fetched each of the 14 distinct source pages once, logged out. Report: `.review/pex05-r1.md`.
Verdict: fix needed (Findings: 15, Blockers: 2, Majors: 9). The branch cannot go to the merge seat; it needs a rerun as a real look-up, not a small fix part.
Tests run and result: `timeout 900 python3 ops/tools/opscheck.py validate` in the checked-out work: fail. Output: "activities/nairobi.csv: unknown CSV (add it to SPECS in ops/tools/opscheck.py)" and "FIX: 8 data files checked, 1 problem(s)". `git merge-tree --write-tree origin/main e736a80a`: clean, no conflict (it also brings the pex02 spec, not yet on main).
What is left or risky: 10 rows' source pages did not load from this session (rows 2, 5, 6, 14, 15, 30, 31, 65, 70, 116); they are listed under "Not checked". Two questions for Nilay are in the report: do day trips belong in the Nairobi list, and do bars, clubs and restaurants count as things to do. The main facts: 73 rows name no place (pex22 needs 110 to match), 46 rows have a kind outside the ten, 68 rows have a made-up source (9 point at pages that do not exist), night falls from 40 to 16 once the rows that are not things to do are taken out.

## Founder said
nothing
