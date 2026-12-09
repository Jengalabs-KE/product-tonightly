Check: 2
Fixed: 3
Still open: 0
Tests: pass

# pdven check 2 (draft, being finished)

Scope: `git diff 7fc58bcd 22914df3 -- services/ supabase/` (fix2), against majors 1 to 3 of `.review/pdven-r2.md`.

Draft: majors 1, 2 and 3 read as fixed so far. Findings below are being written up; the final report replaces this.

New findings so far:
- [minor] services/venue-crawl/src/venue_crawl/facts.py:181 Single-digit hours with minutes and no am/pm still read as early morning: "Sun 1:00-6:00" -> 01:00-06:00, "Sun 2:30-5:30" -> 02:30-05:30, "Sun 2.00-6.00" -> 02:00-06:00.

Tests: `timeout 900 uv run pytest -q tests/test_facts.py tests/test_load.py tests/test_cli.py` -> all dots (106 passed with `-o addopts=`).
