Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Major 1 fixed: the inert `SearchTrendsAdapter` moved to `adapters/search_trends.py`; `discovery.search_trends` no longer imports the adapters package; `adapters/__init__.py` imports it from the new file. Still in `REGISTRY`, still inert.
- Major 2 fixed: `Vocabulary.keep` drops any term with a letter or digit that is non-ASCII after NFKD (new `has_unchecked_letters`), so no unchecked character reaches `term`, `term_key`, output, logs or state. Accented Latin ("Café Lumière") still kept.
Files changed: services/discovery/src/discovery/search_trends.py, services/discovery/src/discovery/adapters/search_trends.py (new), services/discovery/src/discovery/adapters/__init__.py, services/discovery/tests/test_search_trends.py, .handover/pdgtr-fix1.md
Wiring files touched: services/discovery/src/discovery/adapters/__init__.py (one import line)
Tests run and result:
- `cd services/discovery; uv run pytest tests/test_search_trends.py`: pass, `59 passed, 1 skipped in 1.01s`
- `uv run pytest tests/test_search_trends.py tests/test_adapters.py tests/test_cli.py tests/test_schedule.py tests/test_store_freshness_takedown.py tests/test_writer.py`: pass, `97 passed, 32 skipped in 1.55s` (skips are Postgres)
- Diff stat vs base f2bf663: 5 files, 111 insertions, 17 deletions (the five files above).
Self-check against the brief:
- fresh `import discovery.search_trends`; store-only `purge_source`; store-only `takedown(venue=...)`; adapters-first registry with inert adapter: four new subprocess tests (they failed before the fix at collection/ImportError, pass now).
- test_search_trends.py passes alone: first command above.
- Cyrillic, Arabic, Chinese, Amharic next to a known venue: parametrised filter test and parametrised full-run test (checks result, state file, stdout, alert log and DB dump for the foreign words, and that all stored terms are ASCII-alnum).
- Non-Latin letter inside or attached to a word ("MawinguИ Rooftop", "Rooftoр", etc.): new parametrised test.
- Plain and accented Latin venues still kept: new test; existing tests still pass.
- Findings 3 to 10 untouched; diff stat above shows only the files for the two fixes.
Known limits:
- Non-ASCII letters without an ASCII decomposition (ø, ß, đ) now drop the term, even in a Latin venue name. Safe side by design; such venues would not have matched anyway because norm_name removed those letters.
- Symbols/emoji (non-alphanumeric) in a kept raw term are still stored as in the feed; they are not letters of a name.
What is left or risky: nothing

## Founder said
nothing
