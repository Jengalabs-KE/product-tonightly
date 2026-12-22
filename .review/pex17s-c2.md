Check: 2
Fixed: 1
Still open: 0
Tests: pass

1. [major] fixed. ops/tools/opscheck.py:921-944 (KNOWN_GAP_VALUES, 16 pins) and :1254-1285 (source_health compares the pin).
   - Test class `PinnedGaps` in ops/tools/tests/test_source_health.py covers the five probes: ticketsasa medium->low,
     vendor:apify high->low, writer RISK medium->1, poster licence "open", ig_connected as ("feed","open"). Each now fails
     with the pinned and found values shown. `test_a_valued_gap_with_no_pin_fails` shows a valued gap with no pin fails in
     the real run (strict is on when `known` is not passed). The unchanged tree passes: source-health exit 0, 19 known gaps.
   - My own probes on a scratch copy outside the repo (all fail the check, exit 1, as wanted):
     writer SOURCE_KIND whatsapp_posters licence "public_page" -> "open" (pinned gap writer-differs:poster:whatsapp:licence_class);
     database seed for `submissions` risk 2 -> 1 (db-differs gap).
   - The pin holds the two compared values, so a change that makes them equal drops the gap and fails as "fixed gap still named".

Observation, not counted (pre-existing, not in the five probes, not introduced by fix2, minor):
   - opscheck.py:1192 uses its own fallback ("site", "public_page") for an adapter with no SOURCE_KIND entry. It does not
     read the writer's `SOURCE_KIND.get(s.adapter, (...))` default at writer.py:249. Probe: change that default to
     ("site", "open") in the scratch copy: the check still passes (exit 0, 19 gaps) though the four unmapped sources
     (ig:connected, fb_page_connected:nairobi, tiktok_connected:nairobi, ig:business_discovery) would be filed "open".
     Worth a pin or a read of the writer default later.

Tests run (this folder, through no gate: pure python, no database):
- python3 -m unittest discover -s ops/tools/tests: Ran 183 tests in 8.350s, OK (skipped=6)
- python3 ops/tools/opscheck.py source-health: exit 0, "OK: 36 list rows, 15 config sources, 10 database sources checked, 0 problem(s), 19 known gap(s)"
- python3 ops/tools/opscheck.py validate: exit 0, "OK: 10 data files checked, 0 problem(s)"
