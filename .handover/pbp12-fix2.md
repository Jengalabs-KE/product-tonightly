Status: finished
Model and effort I ran as: sonnet, medium
What I did: Wrote the four failing strings into the tests first, and saw them fail. Widened the countdown row to all four "left" verbs. Added one row for verb + noun + chache/kidogo.
Files changed: ops/tools/copylint-words.csv, ops/tools/tests/test_copylint.py, .handover/pbp12-fix2.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest ops/tools/tests/test_copylint.py -q`: pass, "44 passed in 6.46s" (before the fix: 2 failed, 42 passed)
- `python3 ops/tools/copylint.py words`: "copylint words: 107 words (en 59, sw 48), 0 problems"
- `python3 ops/tools/opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `python3 ops/tools/copylint.py scan`: exit 1 as expected, "copylint: 1309 files, 25 banned, 47 held, 0 waived" (same as the base: no new hit)
Self-check against the brief:
- "Zimesalia dakika 10", "Imebaki saa 1", "Imesalia sekunde 30", "Zimebaki tiketi chache" are banned: added to `test_swahili_scarcity_and_countdown_orders`, which passes.
- "Zimebaki dakika 10" still banned: same test. Each of the six strings is reported once: `test_one_phrase_is_reported_once` now loops over them and passes.
- Clean Swahili strings stay clean: `test_swahili_clean_strings_stay_clean` passes.
- No new false hit: scan count 25 banned, 47 held, same as base.
Known limits: Swahili wording still needs a native-speaker check. The new row matches any single word between the verb and chache/kidogo.
What is left or risky: Round 2 minors and low (findings 2 to 5) are not touched; they are not this part's work.

## Founder said
nothing
