Status: finished
Model and effort I ran as: Sonnet 5.5, high
What I did: Built the coverage tool (two CSV files in, scorecard out), made-up list and hub samples, 30 tests and the README.
Read plan row pex61 on origin/oracle/plansy-bplan-plan-mac (at e9c03500) and its "Coverage we cannot see" line in the Explore plan. No real list was made.

Files changed:
- ops/coverage/README.md (new)
- ops/tools/coverage.py (new)
- ops/tools/tests/test_coverage.py (new)
- ops/tools/tests/fixtures/coverage-sample.csv (new)
- ops/tools/tests/fixtures/coverage-sample-hub.csv (new)
- .handover/pex61-build.md (new)

Wiring files touched: none

Tests run and result (both through the heavy gate, on the committed code):
- `python3 -m unittest discover -s ops/tools/tests`: pass. "Ran 83 tests in 2.186s" / "OK (skipped=6)". The skips are in the older test_collections_load.py (it needs a local Postgres server program).
- `python3 ops/tools/opscheck.py validate`: pass. "OK: 8 data files checked, 0 problem(s)"

Self-check against the brief:
- Sample prints the three measures with hand-worked values: SampleScorecard (working written in its docstring): 75.0% (6 of 8); hours median 10.0, mean 18.0, slowest 48.0 (5 of 6); 40.0 wrong per 100 (4 of 10), 1 item not judged so marked PROVISIONAL.
- Empty list, no matches, missing time give a clear result, no division by zero: EdgeCases (empty files, only cancelled, nothing matched, missing times) print "not measurable".
- Broken row reported with line number, not counted silently: BrokenRow. Any broken row means exit 1 and no score at all.
- No database, no network: Offline (import list checked; run with sockets blocked).
- README tells a person how to make the real list: README sections "Make the real list" and "Make the hub file"; Readme test checks every column is in a table.
- Older ops tests and validate pass: see above.
- Hand-over finished and committed: this commit.

Choices I made that the plan did not spell out (please check):
- "Wrong item": matched item with another date, time or venue than the list, a cancelled event still shown, a second copy, or one the checker marked wrong. A hub item not on the list is not judged until a person sets `check`.
- "Hours to live": median of live_at minus announced_at over covered events that have both.
- A cancelled event is left out of share covered.
- The README tells the collector not to use Google, Instagram, Facebook, TikTok or X pages. The plan rule is about fetching; I applied it to hand collection too, the stricter reading. ops/accounts mentions a hand-read watch list, so if Nilay allows hand reading there, README step 4 changes.

Known limits:
- Matching is by words in the title, venue and day. It can miss a renamed event or pair two alike names; the tool prints every pair and `true_id` corrects it. Titles in scripts or languages that differ between list and hub need `true_id`.
- A wrong venue or date is only caught automatically when the title is close enough to match; otherwise it shows as "missed" plus "not judged".
- A hub item that went live after the event had started still counts as covered.
- An `announced_at` with a date but no time is not accepted; it must be left empty, so hours may be measured on few events.
- The hub file is filled by hand: no export from the database or admin console exists yet, and I did not check that the console shows `live_at`.
- The tool's name is the same as the PyPI "coverage" package; it matters only if someone runs these ops tests under that package.

What is left or risky:
- ops/README.md (not mine to touch): add a table row "| `coverage/` | The coverage test: one weekend, hand-made list against the hub | `README.md` |"; under Tools add "python3 ops/tools/coverage.py LIST.csv HUB.csv   # coverage scorecard"; the "# 18 tests" comment is out of date (83 run now, so better drop the number).
- ops/tools/opscheck.py: no change needed. A real list saved as .csv under ops/ would be refused by `validate` as unknown, which is intended: real lists stay outside the repository.
- Possible later row: an export that writes HUB.csv from the hub (would give reliable `live_at`).

Blocked on: not blocked

## Founder said
nothing
