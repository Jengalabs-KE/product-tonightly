Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the three majors from review round 1 (`.review/pdrdt-r1.md`, findings 1 to 3), each with tests.
The failure alert now fires once per outage and is resolved on a good run. Generic titles, shared names, person names in any letter case and one-word names are no longer counted.
Files changed: services/discovery/src/discovery/reddit_counts.py, services/discovery/src/discovery/cli.py, services/discovery/tests/test_reddit_counts.py, services/discovery/README.md, .handover/pdrdt-fix1.md
Wiring files touched: cli.py (a `resolve_alert` callback calling `AlertBook.resolve(key, set(), now)`; Postgres only, as `alert` was). monitor.py not touched.
Tests run and result:
- `uv run pytest -p no:warnings -o addopts="" tests/test_reddit_counts.py`: pass, "43 passed, 1 skipped in 0.50s" (the skip is the Postgres test).
- same with `tests/test_reddit_counts.py tests/test_schedule.py tests/test_cli.py`: pass, "54 passed, 10 skipped in 0.85s" (run before the README and docstring edits; the 43-passed run came after them).
- `uv run ruff check` on the three python files: does NOT pass, but it did not pass before my change either. The base has 12 errors (import order, implicit string concatenation, `Callable` import, `timezone.utc`, unused `copy` import, unused `src`). I added none: my one new error (SIM905 on the new word list) is fixed. I left the old ones, which are outside this brief.
Self-check against the brief:
- Fail, recover, fail resolves and re-alerts: `test_alert_notifies_once_per_outage_and_resolves_on_recovery` (six fails, one alert, recovery calls resolve with `reddit_counts_failing:reddit:nairobi`, three more fails give a second alert).
- No more alerts after the threshold run: same test; the alert fires only when `failures == alert_after_failures`.
- Seven generic titles skipped: `test_generic_titles_are_skipped` (parametrised). Added "shop", "wine" and a few like words ("store", "beer", "food", "drink", "cocktail") in `GENERIC_EXTRA`, because they were in neither set.
- Name shared by more than one item counts for none: `test_name_shared_by_more_than_one_item_counts_for_none`, through `build_matchers`.
- "JOHN KAMAU", "john kamau", "John Kamau" skipped: `test_person_names_are_skipped_in_any_case`. The check is on the case-folded name, with a leading article dropped.
- "Wanjiru", "Mwangi", "Ochieng" skipped unless allow-listed; "My friend Wanjiru said..." counts nothing: `test_one_word_names_are_skipped_unless_allow_listed`.
- Distinct venue name with a venue word still counts: `test_matching_rules` ("Sunset Jazz Picnic", "Kipepeo Rooftop Bar") and `test_counts_only_known_live_items_and_nothing_new`.
- Terms gate, privacy and no-double-count tests still pass: the whole file passes.
Known limits:
- A real one-word venue counts only if its name is in the new `one_word_names` option of the source (lower-cased on read, empty by default). The shipped city file is unchanged and does not list any.
- A two-word venue with no venue word (for example "Zebra Crossing") is still read as a person and skipped, as before.
- Alert resolve works only on Postgres (`AlertBook`); on SQLite only the notify-once rule applies. After an outage the SQLite state file resets to 0 on recovery, so a second outage alerts again.
- Tests changed on purpose: `city()` in the test file now sets `one_word_names: ["Mawingu"]` so the "Mawingu" count in `EXPECTED` stays; `test_matching_rules` now expects "The Social" to be "a generic title" (was "a common word"), "Moyo" "a one-word name" (was "one short word"), and "Mawingu" to need the allow list.
- Finding 8 ("The Alchemist"): the person check now drops a leading "the", "a", "an". "The Alchemist" is still skipped, as a one-word name, so it is not worse and not fixed. No test for it.
What is left or risky:
- Minors and lows left alone: findings 4 to 7 and 9 to 11, plus finding 8 as above.
- Owed: the Postgres-marked test (`test_postgres_rerun_and_purge`) did not run here (no database). The alert resolve against a real `discovery_alerts` table is also not run.
- The old ruff errors in the three files (12) remain.

## Founder said
nothing
