Status: blocked
Model and effort I ran as: claude-sonnet-5-5, low
What I did: Wrote the test, a header-only CSV and the README Terms rule. Probed the decision-4 sites and a few hotel pages. Found 0 rows that meet the rule.
Files changed: ops/tools/tests/test_weekly_programmes.py, ops/events/weekly-programmes.csv, ops/events/README.md, .handover/pbp06-build.md
Wiring files touched: none
Terms rule lives in: ops/events/README.md, "Terms rule" (change it there)
Tests run and result (pytest 9.2.0 from ~/Work/state/wt/tonightly-discovery/services/discovery/.venv, because system python3 has no pytest):
- pytest ops/tools/tests/test_weekly_programmes.py: FAIL, "2 failed, 4 passed" (0 rows, so the 60-row and 5-per-weekday checks fail, as they should)
- pytest ops/tools/tests/test_opscheck.py: pass, "62 passed, 10 subtests passed"
- python3 ops/tools/opscheck.py validate: pass, "OK: 10 data files checked, 0 problem(s)"
Self-check against the brief:
- 60 complete rows: NOT met (0)
- 5 per weekday: NOT met (monday 0, tuesday 0, wednesday 0, thursday 0, friday 0, saturday 0, sunday 0)
- No refused host: nothing to check in the data; the test covers it
- No personal data, validate passes: met
- README holds the Terms rule and this file names it: met
- Status finished: no, blocked
Known limits: this was a short probe, not a search of every venue. The event-markup check only looked for JSON-LD containing "Event" (not subtypes such as FoodEvent, not microdata). The row tests pass trivially on an empty file.
What is left or risky:
- The work-in-progress commit holds a failing test. Do not merge it as it is.
- https://www.tworivers.co.ke/ links to https://mega-sb-market.sbs/, which looks like injected spam. I did not open it.
Blocked on:
1. The Terms rule (decision 4 default) leaves very little to take. What the probe found (4 Dec 2026):
   - thehubkaren.com: disclaimer (https://thehubkaren.com/site-tools/disclaimer/) forbids re-using text without written consent, so the site is left out. Its events page also gave no start time.
   - goethe.de: robots.txt allows, but both pages tried returned HTTP 403. Stopped there. Terms not read.
   - tworivers.co.ke: home page read; no terms or events link matched.
   - museums.or.ke: home page gave no text and no terms or events link.
   - kicc.co.ke: answers (www.kicc.co.ke did not resolve); no terms link among the links matched.
   - centurycinemax.co.ke: home page read; no terms link matched.
   - Sunday brunch pages at hemingways-collection.com, ole-sereni.com, kempinski.com (Villa Rosa): robots allows, but no Event markup was found and no start time is stated as weekly. Their terms were not read.
   - alchemist.co.ke: did not resolve. ignitebistroke.lovable.app: robots.txt 404, so not read.
2. Needed from Nilay to reach 60: allow facts (venue, day, time, title, price) from the plain page text of venues' own pages where robots.txt allows and the terms do not bar it, and say what to do when a venue has no terms page. Or get the lists from venues directly (claims, submissions).

## Founder said
nothing
