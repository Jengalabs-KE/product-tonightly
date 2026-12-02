Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major in .review/plb26b-r1.md (finding 1): never-read sites now match on any country domain. Fixed finding 2 (trailing dot) too, as it is the same function. No other finding touched.
Files changed: services/discovery/src/discovery/sites.py, services/discovery/tests/test_plb26b_parsers.py, .handover/plb26b-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 major: google.co.ke Maps, eventbrite.<tld>, g.page got through | `sites.py`: hosts `google.*/maps`, `maps.google.*`, `g.page`, `eventbrite.*`; `_matches` treats `.*` as any one- or two-label country domain | `test_never_read_sites_are_matched_on_any_country_domain_and_with_a_trailing_dot` (14 URL forms); `test_country_domain_matching_does_not_catch_other_pages` (google.co.ke calendar, /mapsfoo, search, notgoogle, myeventbrite stay allowed); `test_the_top_300_job_never_fetches_a_place_whose_website_is_google_maps_on_a_country_domain` (through `run_top_recheck`, zero fetches). Without the fix: 14 failed. |
| 2 minor: trailing dot (same function) | `_host` and `_matches` strip `.` | eventbrite.com., hustlesasa.com., meetup.com., google.co.ke. cases in the same test |

Tests run and result:
- `cd services/discovery && uv run pytest -p no:warnings`: pass, `234 passed, 81 skipped in 2.52s` (81 are the Postgres tests, no database here). Before the fix with the new tests: `14 failed, 220 passed, 81 skipped`.
- `cd services/ingest && uv run --with pytest python -m pytest -q`: pass, 26 passed, 4 skipped.
- `uvx ruff check --isolated --select F,E9` on the two changed Python files: All checks passed.
Self-check against the brief:
- Each blocker and major has a fix and a test: there were no blockers; the one major is in the table with 3 tests that fail before and pass after.
- No file outside the list changed: `git diff --stat` shows only the two files above plus this hand-over.
- Hand-over says finished and is pushed.
Known limits: Minors 3 to 10 left alone as the brief says (only blockers and majors). The `.*` match also blocks hosts like `google.evil.com/maps` (over-blocking, safe). Postgres tests not run here (finding 8, for jenga-cloud).
What is left or risky: Minors 3 to 7 and 9 may be fixed in a later part if Nilay wants; 7 and 10 are Nilay's/orchestrator's call.

## Founder said
nothing
