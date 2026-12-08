# Hand-over: pdwkd, review round 1

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/pdwkd-rev1-a1-p6pebf (from origin/oracle/pdwkd at fa6f424)
Report: `.review/pdwkd-r1.md`

## Result

Verdict: fix needed. 6 findings: 0 blockers, 1 major, 5 minors.

- Major: the class allow list is not ordered most specific first. Amusement parks are stored as
  `culture/historic_site` and zoos as `family/park`, because amusement park is a subclass of tourist
  attraction and zoo is a subclass of park, and both parents are listed earlier.
- Minors: a robots.txt answer of 404 or 429 counts as "allowed"; the migration upsert can leave the
  source unpaused; the address filter drops Kenyan "P.O. Box NNNNN-00100" addresses; the README
  over-promises on taken-down places that come back under a new item ID; and once the source is on,
  refresh exits 3 every month while robots.txt refuses.

## Tests (on fa6f424, in services/ingest)

- `python3 -m pytest -q tests/test_wikidata.py tests/test_wikidata_db.py tests/test_refresh.py`:
  98 passed, 3 skipped. The skips are the three database tests in `tests/test_wikidata_db.py`
  (DATABASE_URL not set; no database was started).
- `ruff check tonightly_ingest tests`: All checks passed!

## Notes

- I sent no query to the query service. I read query.wikidata.org/robots.txt and
  www.wikidata.org/robots.txt, then looked up the 24 class IDs and 7 property IDs on
  `Special:EntityData/<id>.json`, which robots.txt allows. I used a generic User-Agent with no
  contact detail. Wikidata answered 429 to some requests partway through, so I stopped. Three
  class labels (Q24354, Q1060829, Q622425) and the deeper subclass search were not checked.
- Report only. No code was changed.

## Founder said

Nothing.
