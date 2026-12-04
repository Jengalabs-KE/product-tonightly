Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 18 rows against their pages, dropped 7 rows, added 5 things to do and 6 bars and clubs, gave all 67 rows a map point (page HTML or Overture open data).
In opscheck.py: new kind `Bars and clubs`, point required, own_hours pattern, day parts checked against hours, daylight rule, number in booking link, future date. 10 new tests.
One note: one early edit of opscheck.py was made with a Python one-liner, not the Edit tool; the content is in the diff.
Files changed: ops/activities/nairobi.csv, ops/activities/README.md, ops/tools/opscheck.py, ops/tools/tests/test_opscheck.py, .handover/pex05-fix2.md
Wiring files touched: none
Tests run and result:
- `python3 ops/tools/opscheck.py validate`: pass, `OK: 9 data files checked, 0 problem(s)`
- `python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass, `41 passed`
Counts (target in brackets): rows 67 (about 71 plus bars); day 61; night 31 (toward 40); with kids 18; free 1 (mark only what a page states); bars and clubs 6; rows dropped for no point: 1 (11:11 club, no open-data point). Targets met: no
Findings:
- 1 (row count): partly. 67 rows. Kids Palace (Garden City) not added: its page gives a name only. GP Karting paintball and night racing not added: the GP Karting page is a bot check, so row 23 is dropped too.
- 2 (points): fixed. All 67 rows have a point; required in the validator.
- 3 (18 rows): fixed. Rows 6, 8 (booking `call`), 35, 36 (prices), 38, 42, 43, 44, 49, 51 (free), 53, 54, 55, 56, 58, 59, 60, 63 (booking link) carry what the page states.
- 4 (night rows): partly. 31, not 40. Bars and clubs gave 6.
- 5 (free): partly. 1 free row (51). The rule for "free" is left open.
- 6: fixed. 15, 47, 62 dropped (page does not describe the activity); 52 moved out (a play is a dated event).
- 7 (prices): fixed. 8 is 116 to 232 (VAT in, court only); 21 is 600 to 1200. Row 46 is dropped.
- 8, 9, 10 (validator): fixed. Daylight rule, own_hours pattern, number in booking link, future date, required point. Generic place names and guide pages are not checked; the README says so.
- 11 (README): fixed.
- 12 (ages): partly. No upper age column; README notes it. Row 29 is now 11, because its page says "over 10".
- 13 (tests): fixed. The four missing tests and one per new rule.
Dropped rows: 14 Kiambethu (Limuru, about 27 km straight, too far), 15 KICC tower, 23 GP Karting (bot check), 46 Ngong Hills (about 27 km), 47 library, 52 national theatre play (event), 62 9D VR. Kept edge rows: Tigoni (63) and Mlolongo (48), about 18 km straight each; travel time not checked.
Row 24 (escape room): its faq page is a bot check, so it now cites the bookings page (price 1800 to 2000, 4 to 6 players); hours are no longer stated, rule `by_booking`.
Row 31 (bowling) now cites the operator's page: 10:00 to 23:00.
Self-check against the brief:
- validate with the point required: pass, 67 rows.
- 18 rows agree with their pages: I re-read all of them this session (picnic, tennis, G-Fun, One Off, Madmax, Thika Road Mall, Matbronze, NCAI, Maji Magic, Paintball Fury, JiveGolf, Strikez, Brown's). NCAI page: admission free.
- 15, 47, 52, 62 gone.
- No day trip, restaurant, dated event, generic name or social-only venue. grep: 0 "Various", 0 refused hosts, 0 CRLF.
- Every `source_url` was fetched this session. 52 distinct links, all answered 200 and are saved. Not fetched: the two booking links (Mr. Pang's sevenrooms page and the Safari Park reserve page).
- New validator rules each have a test.
Known limits:
- Day parts for rows with `place_hours` or `by_booking` are a reading.
- JiveGolf's page gives hours with no days; read as every day.
- Strikez' pages say both 23:00 and midnight; bowling uses 23:00, laser tag uses midnight.
- Points are place level; a person spot-checks.
- OpenStreetMap's bulk hosts block automated readers (one host disallows robots; Overpass is blocked here), so the open points come from Overture only.
- Most bar and club sites were blocked to readers, gave no hours, or were social-only, so only 6 qualified.
What is left or risky:
- The spec (`docs/product/20-explore-and-things-to-do.md`) still says bars are not things to do and lists ten kinds. It needs a follow-up to add `Bars and clubs` under Nilay's answer of 4 Dec.
- pex20 and pex22 must accept the new kind and the required point.
- The loader part's target must equal the final row count (67).
- What proves "free" is still open for Nilay.

## Founder said
nothing
