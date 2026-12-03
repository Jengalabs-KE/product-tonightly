Check: 1
Fixed: 1
Still open: 0
1. [fixed] r1 major 1 ops/tools/coverage.py:213-223 and :247 Both parts of the suggested fix are in. (a) `same_venue` now treats a one-word name as the same place when it is the first word of the longer name, after small words are dropped. Probed here: "Alchemist" / "Alchemist Bar" True, "Mercury" / "Mercury Lounge" True, "The Alchemist" / "Alchemist" True, "Hall One" / "Hall One Westlands" True (unchanged); "Alchemist" / "Old Alchemist Bar" False, "Bar" / "Alchemist Bar" False. (b) `check` = `ok` on the hub row clears a venue-only difference (`differences`, :247). A different date, start time, a cancelled event or a second copy stays wrong and is still named under "Marked ok but still counted wrong" (`overruled`, :357). "KICC" and its full name stay different by the word rule, and `ok` clears them (test `test_ok_clears_a_venue_only_difference`). A pair that does not match at all is joined with `true_id` and cleared with `ok` (`test_true_id_with_ok_is_covered_and_not_wrong`). Each case of the finding has a test (class `VenueSpelling`, test_coverage.py:193-233), and the README (steps 5-6, the wrong-item rules, the venue rule) matches the code. The diff 73e08f47..3299f758 touches only coverage.py, its test, ops/coverage/README.md and the hand-over.

New findings (for open items):
- m1 [minor] ops/tools/coverage.py:222 The first-word rule joins two different places when one is named by the other's first word ("Mercury" and "Mercury Gym" on the same day with alike titles). The builder names it as a known limit; the title and day rules still apply and `true_id` = `none` undoes a bad pair. Say so in the README's "Matching is simple on purpose" paragraph.
- m2 [low] ops/tools/coverage.py:247 `ok` clears a venue difference even when the checker set it for another reason (judging an unmatched item) without looking at the venue. Known limit, named by the builder.
Round 1 findings 2 (live before announced) and 3 (module name `coverage`) were left out of this fix on purpose and stay open.

Tests: pass, run here at 3299f758:
- `python3 -m unittest discover -s ops/tools/tests -p test_coverage.py`: "Ran 36 tests in 0.073s" / "OK"
- `python3 ops/tools/opscheck.py validate`: "OK: 8 data files checked, 0 problem(s)"
Fix1's own run of the whole folder: "Ran 89 tests, OK".
Checked commit: 3299f758 (fix diff 73e08f47..3299f758)
