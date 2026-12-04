Status: finished
Model and effort I ran as: sonnet, medium
What I did: A no-answer now counts against a page only in a tick where the server answered another page (settled after the loop), so a down server fails no page. A page put back after a killed tick keeps its "no answer in N ticks" count. Cleared the lint items fix1 added (mid-file imports, F811, RUF007).
Files changed: services/discovery/src/discovery/extract.py, services/discovery/src/discovery/cli.py, services/discovery/tests/test_cli.py, .handover/plmin4-fix2.md
Wiring files touched: none

Tests run and result:
- `uv run --directory services/discovery pytest tests/test_cli.py tests/test_extract_local.py tests/test_social_fbtt.py tests/test_social_ig.py`: pass, "172 passed, 1 skipped in 5.63s".
- Both new tests fail on the old extract.py (checked by stashing it), pass now.
- `uvx ruff check` on the 7 files fix1 changed: "Found 44 errors" before my lint edits. On extract.py, cli.py, test_cli.py after: "Found 10 errors" (all old style items: I001, UP035, FURB167, RUF046, ISC004). The three items fix1 added (mid-file import block, F811 city/src, RUF007) are gone. Not cleaned: old findings in extract.py, cli.py, social_fbtt.py, social_ig.py, test_social_*.py.
- No type checker is set up for this package. No database needed; none skipped (1 skip is an old one).

Self-check against the brief:
- Server down 10 ticks, then up: 0 failed, all done: `test_a_server_that_is_down_for_ten_ticks_fails_no_page_and_reads_all_when_it_returns` (fails on old code).
- Page that times out while others are answered fails at the cap: `test_a_page_the_server_never_finishes_fails_after_five_no_answers_and_stops_being_sent`. Set-up changed: it used a down server for every page, which is now exactly the case that must not fail pages. Now two pages always time out while a new good page is answered each tick; still 10 sends, 2 failed.
- `test_no_night_sends_more_than_the_cap_of_different_pages` passes unchanged (in test_extract_local.py, not touched).
- Killed mid-read keeps its count: `test_a_page_killed_mid_read_keeps_its_no_answer_count` (count 4, killed, fifth no-answer with another page answered: failed; fails on old code).
- Ruff output pasted above.

Known limits:
- I did not count a kill as one no-answer (it could fail pages while the server is down); the count is only kept.
- The count stays in the row's error text; a page whose text is rewritten elsewhere loses it.
- Pages that never get a tick with an answered page stay pending until they expire after 14 days.
- test_cli.py fixtures are bound as `city = tel.city`, `src = tel.src` to avoid F811.

What is left or risky: findings 3, 4, 6, 7, 8 of review round 1 are left (social_ig.py unsure accounts never rotate; fbtt flag key lacks page_id; "unsure" counted as not_reachable; extract tests belong in test_extract_local.py; merge commit names a vendor branch). Old ruff findings remain.

## Founder said
nothing
