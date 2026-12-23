# Review: pxread, round 1 (DRAFT, by code reading; tests and attack runs still to come)

Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/agents/src/finder/router.ts:802-810 A search result whose page is refused is dropped, not linked, and the "sources slow" note may show. Fix in router.ts, outside this part.
2. [minor] services/discovery/src/discovery/reader_list.py:36-45 Social hosts that discovery's seed finder refuses (seedprobe.py:60: fb.watch, instagr.am, m.me, ig.me and others) are not on the list, so the reader would ask them.
3. [minor] services/discovery/config/seeds/nairobi-clearance.toml Venue sites marked `cleared = "no"` are still open to the reader. Nilay's call.
Tests: not run yet
Verdict: not final
