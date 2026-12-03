Status: finished
Model and effort I ran as: Sonnet 5.5, low
What I did: A one-word venue name now matches a longer name it starts, and `check` = `ok` clears a venue-only
difference. Tests written first (8 failures before the fix); README updated.
Files changed: ops/tools/coverage.py, ops/tools/tests/test_coverage.py, ops/coverage/README.md
Wiring files touched: none
Tests run and result:
- `LC_ALL=en_US.UTF-8 python3 -m unittest discover -s ops/tools/tests`: Ran 89 tests, OK
  (without LC_ALL this Mac's initdb fails on the locale and the temporary-Postgres tests error; not from this change)
- `python3 ops/tools/opscheck.py validate`: OK: 8 data files checked, 0 problem(s)
Self-check against the brief (class VenueSpelling in test_coverage.py unless said):
- One-word first word is the same venue: test_one_word_venue_is_the_first_word_of_a_longer_one
- Not the first word is another place: test_one_word_venue_that_is_not_the_first_word_is_another_place
- `ok` clears a venue-only difference, full-name case: test_ok_clears_a_venue_only_difference (made-up "MICC")
- Empty `check` still wrong: test_without_ok_the_venue_difference_still_counts
- Date, time, cancelled, second copy still wrong and noted: test_ok_does_not_clear_the_rest
- `true_id` with `ok`: test_true_id_with_ok_is_covered_and_not_wrong
- Sample scorecard unchanged: SampleScorecard passes as it was
- README matches the code; the README column test passes
Known limits:
- The first-word rule joins any two places where one is named by the other's first word ("Mercury" and
  "Mercury Gym"). The title and day rules still apply, and `true_id` = `none` undoes a bad pair.
- `ok` clears the venue difference even if the checker set it without looking at the venue.
What is left or risky: review findings 2 and 3 (minor, low) go to the open items list, not fixed here.

## Founder said
nothing
