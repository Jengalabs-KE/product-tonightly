# Hand-over: pdwkd rev2 (review round 2)

Status: finished
Model and effort: opus (claude-opus-5-5), effort high

## What I did

- Reviewed the fix diff `e3591da2..origin/oracle/pdwkd` (head 4b65fa90) against round 1's major.
- Round 1 major: **fixed**. Zoo is `family/zoo`, amusement park is `family/amusement_park`.
- Read subclass links on Wikidata's entity JSON pages (allowed by robots.txt), slowly. 15 requests,
  then a 429 on park (Q22698), so I stopped. Checked direct links for the first 15 listed classes;
  all in the right order. Not checked: direct parents of park, shopping mall, hotel, nightclub,
  casino, bar, coffeehouse, restaurant, and any link two or more steps up. The report names the
  open pairs.
- Ran the four new tests against the pre-fix code in a copy: all four fail, so they test the fix.
- Report: `.review/pdwkd-r2.md`. Findings 3: 0 blockers, 0 majors, 1 minor, 2 low.
  Verdict: minors only. Tests: pass.

## Tests run

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- `timeout 900 python3 -m pytest -q tests/test_wikidata.py tests/test_wikidata_db.py tests/test_refresh.py`:
  `102 passed, 3 skipped in 0.72s`
- `ruff check tonightly_ingest tests`: `All checks passed!`
- New tests against pre-fix `wikidata.py`: `4 failed` (expected)

## Database tests skipped

The three tests in `tests/test_wikidata_db.py` (DATABASE_URL not set). No database started.

## Known limits

- Python 3.13.18 here, not 3.12.
- The class-order check is partial (429 after 15 requests); see the report's "Not checked" list.
- No query was sent to the query service.

## What is left or risky

- Minor: the README still says "attractions" (finding 1).
- Low: add the three confirmed links to the test table; bump `EXTRACT_VERSION` before the first run.

## Founder said

nothing
