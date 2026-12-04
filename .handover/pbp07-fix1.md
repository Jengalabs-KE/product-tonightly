Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 6 majors in the good-for list: dropped 6 non-negators from the Sheng negation list, removed the madem phrase and the 4 DJ/sound phrases (added 8 true live_music phrases), moved "band drowned out the chat" to quiet_talk, replaced "bei ni mbaya kidogo tu" with "bei iko chini".
  README now says a matched phrase is read whole; check.py prints a warning (no fail) for any for phrase holding a negation word, whole words only. 9 new tests.
Files changed: ops/goodfor/lexicon.csv, ops/goodfor/README.md, ops/goodfor/check.py, ops/tools/tests/test_goodfor_check.py, .handover/pbp07-fix1.md
Wiring files touched: none
Tests run and result:
- python3 -m pytest -q ops/tools/tests/test_goodfor_check.py: pass, "12 passed in 0.05s" (8 of the new tests failed before the fix)
- python3 ops/goodfor/check.py: pass, ends "OK: 0 problem(s)" with 5 WARN lines (did not break the bank, hakuna kelele, hakuna noise, mziki ni poa si juu, tunaongea bila kupiga kelele)
- python3 ops/tools/opscheck.py validate: pass, "OK: 10 data files checked, 0 problem(s)"
Self-check against the brief:
- Six words not negation rows, each language still has negation words: test_sheng_negation_has_only_true_negators; check.py OK.
- README states read whole; warning does not fail; "not" inside longer word does not warn: test_readme_says_phrase_read_whole, test_warns_on_for_phrase_with_negation, test_no_warning_for_negation_inside_longer_word.
- Madem and 4 DJ phrases gone, live_music for >= 25 with en, sw, sh: test_madem_phrase_removed, test_dj_and_sound_phrases_not_live_music.
- Band phrase only quiet_talk against: test_band_drowned_out_moved_to_quiet_talk.
- bei ni mbaya kidogo tu replaced: test_steep_price_phrase_replaced.
- Minimums and validate: test_counts_per_tag, check.py, opscheck validate.
Known limits: I changed lexicon.csv with a short one-off Python script (not Write/Edit) because it was a bulk row edit; the diff is only the intended rows. New Swahili and Sheng phrases are a first pass and need a native speaker. The new phrase "mwimbaji anaimba jukwaani" and others are my own wording.
What is left or risky: nothing. Minors and lows left as they are.

## Founder said
nothing
