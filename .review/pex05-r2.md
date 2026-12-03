Round: 2
Findings: 6 so far (first push; the source spot-check is still running)
Blockers: 2
Majors: 2
1. [blocker] ops/activities/nairobi.csv:2-64. 63 rows, not 120. The later loader part needs 110 matched rows, so it cannot load this file. More below under "The missed targets".
2. [blocker] ops/activities/nairobi.csv:2-64 with ops/tools/opscheck.py:303. No row has a map point: `lat` and `lon` are empty on all 63. The spec says area and point are "always set", and the loader needs a point per row. Validate passes only because the check lets both be empty.
3. [major] ops/activities/nairobi.csv (night rows). 23 night rows, not 40. 12 of the 23 have no stated hours; their evening is the builder's reading.
4. [major] ops/activities/nairobi.csv (price columns). 0 free rows, not 20. The Explore "free" filter would be empty.
5. [minor] ops/activities/nairobi.csv:43-45. The Thika Road Mall page states hours for Strike Zone, SmartVR and Kidzania Rides. The rows carry none and their day parts are narrower than the page.
6. [minor] ops/tools/opscheck.py:287-324. Day parts are not checked against the open rule or the stated hours; `own_hours` is free text.
Tests: pass
Verdict: fix needed

This is a first push. The full report follows in the next push.
