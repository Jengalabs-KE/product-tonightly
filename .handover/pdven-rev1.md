# Hand-over: pdven rev1 (review round 1)

Status: finished
Model: opus, effort: high (fresh review session; did not write this code)
Branch: claude/pdven-rev1-a1-pvvyrs, based on oracle/pdven at 5aa56784
Report: .review/pdven-r1.md

## Result

Round 1: 14 findings, 0 blockers, 4 majors, 9 minors, 1 low. Tests: pass. Verdict: fix needed.

The majors:
1. Hours from a menu page replace the full week from the hours page (newest value wins). The shipped fixture
   shows it: the menu page gives 2 days, the hours page 7.
2. `hours_from_line` gives every day on a line every time range on it, and ignores "closed". "Mon-Thu 10am-10pm,
   Fri-Sat 10am-2am, Sun closed" shows Sunday open with both ranges; "We're open 8am - 10pm" reads as Wednesday
   only.
3. Opt-outs live only in the git-ignored `data/optout.json`. The admin console's database opt-outs
   (`discovery_optouts`, `source_optouts`) are never read, and `takedown --host` does not survive another checkout
   or data folder.
4. Page memory keeps a page's hash after `no_match`, `review`, `empty` or `venue_menu_kept`, so the page is never
   loaded again until its HTML changes. `takedown --all` does not clear the memory either.

The gate held up: path tricks, look-alike hosts, redirects and robots.txt fetches are all checked. Crawl4AI made
no network attempt, even with sockets blocked before its first import. No migration on `origin/main` clashes with
`20261209122000_pdven_venue_site_source.sql`.

## Checks run (on this branch, in services/venue-crawl, offline)

- `uv sync --frozen`: ok.
- `timeout 900 uv run pytest -q`: all passed. The project's settings hide the count line, so I ran it again with
  `pytest -o addopts= -q -rs`: `108 passed, 6 skipped in 1.20s`.
- Not run (no database here; owed to the server gate), all 6 in `tests/test_db.py`:
  test_db_the_source_row_starts_paused, test_db_write_then_takedown, test_db_a_venue_claim_is_never_replaced,
  test_db_paused_source_writes_nothing, test_db_a_place_under_takedown_is_not_updated,
  test_db_two_places_on_one_site_go_to_review.
- `timeout 900 uv run ruff check .`: `All checks passed!`
- `uv run venue-crawl run --dry-run --fixtures tests/fixtures --sites tests/fixtures/sites.toml`: Jiko menu read
  (hours for 2 days, 2 menu items, 2 left out); Jiko hours read (hours for 7 days); Rooftop drinks read (3 items,
  3 left out); Guarded blocked (captcha or bot check); `NOT CLEARED, NOT READ (1)` unknown.example.
- Two probe scripts in my scratch folder, not committed: the hours, prices and gate cases in the report, and a
  Crawl4AI import with sockets blocked.
- Not run: any live website, the full repository suite, GitHub Actions.

## Founder said

(nothing)
