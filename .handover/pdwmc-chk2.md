# Hand-over: pdwmc chk2 (targeted check of fix2)

Status: finished
Model: opus, effort: high
Branch: claude/pdwmc-chk2-a1-idpa1c (from origin/oracle/pdwmc at 6a8f2ff)

## What I did

Checked fix2 against the two majors of `.review/pdwmc-r2.md`. I read only the majors, the fix hand-over and
`git diff 8db5dbca 6a8f2ff1`. Report: `.review/pdwmc-c2.md`. Result: Fixed 2, Still open 0, Tests pass.

- Major 1 (venue takedown was a global opt-out): fixed. The takedown writes only `wikimedia_commons:<place id>`.
  Commons honours it on a run and on refresh, for that place only. No other reader of `source_optouts` or
  `discovery_optouts` (vendor import, admin collections, discovery, pex activities, good-for, ask) matches it as
  a place id or name. `admin_add_optout` accepts it.
- Major 2 (names in titles): fixed. All seven titles and close variants give `person_name`. COMMONS.md says
  the rule can still miss.
- Two minors noted, not counted: the new forms skip 22 of 45 made-up place-only titles (0 of 45 before the fix),
  which makes round 2's minor 3 worse but still errs on the safe side; some name forms still get through
  (lower-case names, "(Name Name, 2021)", a name at the end with no separator).

## Checks run

- `services/ingest`: `timeout 900 python3 -m pytest -q -rs tests/test_commons.py tests/test_commons_db.py`
  gives `134 passed, 8 skipped in 0.37s` (the 8 are database tests: "DATABASE_URL not set").
- `services/ingest`: `ruff check tonightly_ingest tests` gives `All checks passed!`
- `services/vendor-import`: `timeout 900 python3 -m pytest -q tests/test_commons_optout.py` gives
  `2 passed in 0.10s`.
- A scratch probe (outside the repo) ran 90 made-up titles through `file_skip` at 6a8f2ff and at 8db5dbca.

## Not run

- The database tests (no DATABASE_URL here). I read the updated takedown database test against the code instead.

## Known limits

- The probe titles are my own made-up ones, not real Commons titles, so the 22 of 45 figure shows which forms
  skip, not how often they occur.

## Founder said

Nothing.
