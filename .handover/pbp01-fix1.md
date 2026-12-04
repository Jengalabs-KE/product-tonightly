Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Findings 1 to 3 of review round 1 fixed, tests first, no minors touched.
Added the "Unknown [U]" status and used it on the 25 rows (all off). The switch rule now lets only Clear rows be on, plus a named exception for Luma (src-027).
Set the switch "on" for submissions, posters, claimed venues, takes and signals, and Overture, from sources.csv; README names sources.csv as the live switch.
Files changed: ops/sources/source-register.csv, ops/sources/register_check.py, ops/sources/README.md, ops/tools/tests/test_register_check.py, .handover/pbp01-fix1.md
Wiring files touched: none
Tests run and result:
- `python3 -m unittest discover -s ops/tools/tests -p test_register_check.py -v`: pass. "Ran 27 tests in 0.190s / OK"
- `python3 ops/sources/register_check.py`: pass. "OK: 125 sources checked, 0 problem(s)"
- `python3 ops/tools/opscheck.py validate`: pass. "OK: 10 data files checked, 0 problem(s)"
Findings:
- 1 fixed. test_25_unknown_rows_are_unknown_and_off (real file, names the 25 rows) and test_unknown_row_with_switch_on_fails (planted row).
- 2 fixed. Planted-row tests: test_paused_row_with_switch_on_fails, test_ask_nilay_row_with_switch_on_fails, test_feed_terms_row_with_switch_on_fails, test_unknown_row_with_switch_on_fails; test_luma_is_the_only_named_exception and test_luma_exception_is_by_id_not_by_status (Ticketsasa on fails); test_only_clear_rows_and_luma_are_on (real file).
- 3 fixed. test_own_data_and_overture_switches_follow_the_live_file reads sources.csv and the README. Rows now on: src-001 Overture, src-013 submissions, src-014 posters, src-015 claims, src-017 takes/signals. All are Clear, so they pass the rule of finding 2.
Self-check against the brief:
- 25 rows Unknown and off, unknown on fails: the two tests above pass.
- Paused, Ask Nilay, Feed terms [U], Unknown on each fail: four planted-row tests pass.
- Luma passes by name only, another Ask Nilay row on fails: two tests pass.
- Live own-data rows and Overture on, file named: real-file test passes; README section "The live switch".
- Disagreements listed: see "What is left or risky".
- Real register and validate pass: command lines above.
Known limits: Decision column left as it was, as the brief says. src-016 (links and posters a user shares) stays off: sources.csv has shared-links "waiting". OpenStreetMap (src-002) stays off: sources.csv has "waiting". Nothing in minors 4 to 10 or lows was done.
What is left or risky: For Nilay, sources.csv versus plan 1a (I did not pick one and did not edit sources.csv):
1. Plan 1a says "Only Luma Nairobi is on" among feed adapters. sources.csv also has "on" for ical-venues, jsonld-seeds, press, aggregators and business-events. The register has these as off (Feed terms [U], Ask Nilay or Unknown), so the register and sources.csv disagree. If these are really running, they would not pass rule 2 unless Nilay adds them to ON_EXCEPTIONS after the named decision (3, 4 or 6).
2. sources.csv has venue-sites, partner-hotels, ig-watch-list and staff "on". Plan 2 has no matching row for these, or only "Ask Nilay" rows (page reads, decision 4).
3. OpenStreetMap: plan 1a says "On main, merged 3 Dec"; sources.csv says "waiting" (engine build held). Register says off, matching sources.csv.
4. Overture: plan 1a says "loaded by hand, no timetable"; sources.csv says "on". Register follows sources.csv and notes the hand load.
5. Facebook, Instagram pages and TikTok pages are "Never"; sources.csv has similar rows off. No disagreement.
No other change needed in files outside my list. opscheck.py still does not run the register rules (finding 8, a later part).
Blocked on (only if blocked): n/a

## Founder said
nothing
