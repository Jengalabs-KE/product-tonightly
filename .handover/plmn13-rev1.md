# Hand-over: plmn13 rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/plmn13-rev1-a1-nqjz6f (from oracle/plmn13 at 958b587). Attempt 1.

## Result

Report: `.review/plmn13-r1.md`. Round 1: 11 findings, 0 blockers, 1 major, 7 minor, 3 low. Tests: fail (ruff).
Verdict: fix needed.

- Major (1): the website key is now the host alone, and only four shared hosts are refused. Platform hosts such as
  `wa.me`, `x.com`, `tiktok.com`, `tripadvisor.com` and `booking.com` become "unique proof" when one venue on each side
  uses them. Proven by a probe: two "Pizza Inn" branches with different WhatsApp links go to review on `main`, but
  merge on this branch.
- Minors: an email in the website field is keyed on its mail provider (2); the removed-twin signal is weak for the
  reviewer and has no loader test (3); the city-name check refuses U+200C and other characters real names need (4);
  characters outside the Basic Multilingual Plane make the written TOML invalid, already on `main` (5); a malformed
  database URL can echo the password, already on `main` (6); the grid does not wrap at the date line, already on `main`
  (7); ruff fails with S311 on the new grid test (11).
- Lows: a raw U+202E in a test (8); odd time zones such as `localtime` are accepted (9); a merge commit names the
  vendor branch (10).

## The nine fix findings (answers in the report table)

1 time zone: agreed, not a crash; odd names remain (low). 2 register errors: fixed, rollback kept. 3 name in a
comment: fixed but too broad, and other values in the same file are still unsafe. 4 website key: fixed, but it brings
in the major. 5 numbered branch: fixed. 6 near name within 60 m: rightly left for Nilay. 7 removed twin: fixed in the
matcher, signal weakened, no loader test. 8 type clash: agreed, not true on `main`. 9 grid: fixed; brute force found
no misses at eight latitudes.

## Tests run

- `pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`:
  `74 passed, 1 skipped in 3.54s` (the skip needs a database).
- `ruff check tonightly_ingest tests` (ruff 0.17.6): `Found 1 error.` S311 at `tests/test_match.py:322:11`.
- Not run: database tests (no database here). No GitHub Actions.

## Files changed

- `.review/plmn13-r1.md` (new)
- `.handover/plmn13-rev1.md` (new)

## Founder said

(nothing typed in this session)
