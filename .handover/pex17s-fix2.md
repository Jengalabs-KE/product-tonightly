Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Each known gap that compares two values is now pinned to them (new KNOWN_GAP_VALUES, 16 pins: 14 writer-differs, 2 db-differs). A changed value, or a valued gap with no pin, fails the check with the pinned and found values shown.
Gaps without values (db-no-list-row, spelling) are left as they were. No gap added or dropped; no other file touched.
Files changed: ops/tools/opscheck.py, ops/tools/tests/test_source_health.py, .handover/pex17s-fix2.md
Wiring files touched: none
Tests run and result:
- python3 -m unittest discover -s ops/tools/tests: pass ("Ran 183 tests in 5.631s", "OK")
- python3 ops/tools/opscheck.py source-health: exit 0, last line "OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 19 known gap(s)"
- python3 ops/tools/opscheck.py validate: exit 0, "OK: 10 data files checked, 0 problem(s)"
Findings: 1 (round 2 major): fixed, and round 1 minor 6 for db-differs. Proved by the new class PinnedGaps in test_source_health.py, which runs the real check on a copy of main.
Self-check against the brief:
- ticketsasa "low": test_ticketsasa_risk_tier_medium_to_low_fails
- vendor:apify "low": test_vendor_apify_high_to_low_fails
- RISK["medium"] = 1: test_writer_risk_medium_changed_to_1_fails
- poster licence "open": test_a_poster_licence_open_fails
- ig_connected ("feed", "open"): test_ig_connected_filed_as_feed_open_fails
- db-differs value changed: test_a_changed_db_value_behind_a_db_differs_gap_fails
- Unchanged tree exits 0, same 19 gaps: test_passes_on_main, test_the_copy_of_main_is_clean, and the command output above
- Fixed gap still fails: test_a_named_gap_that_is_fixed_fails (unchanged, passes)
- A valued gap with no pin fails: test_a_valued_gap_with_no_pin_fails
Known limits: The pin holds the two compared values only (writer or database value, list value). A change that leaves both values the same is not a mismatch. A custom `known` passed by a test has no pin unless `pins` is given (the real run is strict). source_health_problems keeps its two-value tuples; the values come from the new internal _source_health_findings.
What is left or risky: nothing

## Founder said
nothing
