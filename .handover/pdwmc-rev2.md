# Hand-over: pdwmc rev2 (review round 2)

Status: finished
Model and effort: opus, high
Started: 2026-12-08 23:20 UTC
Base: origin/oracle/pdwmc at 14eac707; reviewed the fix diff e476c7df..14eac707 only.

## Result

Report: `.review/pdwmc-r2.md`. 7 findings: 0 blockers, 2 majors, 4 minors, 1 low. Tests: pass. Verdict: fix needed.

- Round-1 major 1 (venue takedown): fixed as asked, but the venue opt-out it records is global. The vendor
  import reads it by place id and deletes that place's vendor data (finding 1, major).
- Round-1 major 2 (person's name in a title): still open. "BY JANE ...", "(Jane Wanjiru)", "Jane Wanjiru, <place>",
  "<place> - John Kamau" and "John Kamau dining at <place>" still get through (finding 2, major).
- Round-1 major 3 (photos of people): the part asked of the fixer is done (words, singulars, categories, COMMONS.md warning).
- Minors: the name rule skips many place-only titles and removes held ones on refresh; places whose own name holds a
  people word never get a photo; an unknown place id reports success; "friends" and "clients" are missing.

## Checks that ran

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- `timeout 900 python3 -m pytest -q -rs tests/test_commons.py tests/test_commons_db.py` (services/ingest):
  `118 passed, 8 skipped in 0.40s`. All 8 skipped are database tests (DATABASE_URL not set); no database was started.
- `ruff check tonightly_ingest tests`: `All checks passed!`

## Founder said

(nothing)
