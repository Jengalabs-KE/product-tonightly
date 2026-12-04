Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 and 2 and minors 3, 4, 7, 8 and lows 9, 10 in `partner.py`, each with a test.
A file feed must sit inside the settings file's folder (no absolute path, no `..`, no symlink out). A CSV with an unclosed quote now loses only that row (reported with its number); later rows load.
Minor 5 is left (needs the cleaner). Minor 6 is a correction note (below).

Files changed: services/discovery/src/discovery/adapters/partner.py, services/discovery/tests/test_partner.py, .handover/pex18-fix1.md
Wiring files touched: none
Tests run and result: `cd services/discovery && uv run pytest tests/test_partner.py tests/test_adapters.py`: pass, "74 passed in 0.33s" (was 58; 16 new). No lint or type check is defined in this package's pyproject. Offline only.

Self-check against the brief:
- Absolute path, `..` and symlink-out each give an error and no items; a plain file beside the settings file loads: met (`test_a_feed_that_is_an_absolute_path_is_refused`, `..._climbs_out_with_dots_...`, `..._symlink_out_...`, `test_a_plain_file_beside_the_settings_file_still_loads`).
- CSV unclosed quote: rows One, Three, Four load; row 2 reported with its number; a valid multi-line quoted field still loads: met (`test_an_unclosed_quote_loses_only_its_own_row_and_is_reported`, `test_a_valid_quoted_field_over_two_lines_still_loads`). A record may join at most 20 lines while a quote is open; after that the line is reported and the lines after it are read again.
- Each minor fixed has a test: 3 (`test_a_duplicate_ical_uid_...`; an override with RECURRENCE-ID may share its series UID), 4 (`test_an_all_day_row_...`), 7 (`test_a_folded_begin_vevent_...`), 8 (`test_a_feed_fetched_with_a_byte_order_mark_is_read`), 9 (`test_bad_coordinates_...`, `test_good_coordinates_are_kept`; a bad lat/lng drops both and is reported), 10 (`test_ids_are_not_booleans_...`; a boolean id skips the row with an error). Left: 5 (named below); 11 (see below).
- Hand-over finished and pushed: yes.

Known limits:
- The CSV quote check counts `"` characters per line group; it assumes standard CSV quoting.
- A boolean id skips the row (reported) rather than falling back to a made-up id, so ids never change meaning.

What is left or risky:
- Finding 5 (`normalise.py:225`): a partner's `organiser` skips the business-name-only rule because `partner_feed` is trusted. Needs the cleaner (off limits here). Exact change: add a settings flag `organiser_is_business` (default false) and run `privacy.looks_like_organisation` on partner rows when it is false. Keep it as a gate on the go-live row.
- Finding 6 (correction for `.handover/pex18-build.md:43`): the credit IS stored. `writer._event_sources` writes `json.dumps(m.evidence)` into `event_sources.evidence`, and `item.evidence` goes into `candidates.evidence.where`, so "via <partner>" is kept in both. But `dedupe.py:226` merges member evidence with `update`, so a merged item keeps only the last member's credit. Follow-up row: add `SourceLink.credit` and a store column. (I did not edit pex18-build.md; it is outside my files.)
- Finding 11 (build ran on Sonnet, rule 4 asks Opus): not mine to change; Nilay or the orchestrator should confirm it was on purpose.

## Founder said
nothing
