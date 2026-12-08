Status: finished
Model and effort I ran as: sonnet, medium
What I did: Reordered `CLASSES` so zoo and amusement park come before park. Dropped tourist attraction (Q570116) from `CLASSES` (my choice per the brief; Nilay can change it).
Added a saved subclass-link table (checked 8 Dec 2026), an order test, and three shaping tests.
Files changed: services/ingest/tonightly_ingest/wikidata.py, services/ingest/tests/test_wikidata.py, .handover/pdwkd-fix1.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest -q tests/test_wikidata.py tests/test_wikidata_db.py tests/test_refresh.py`: pass. `102 passed, 3 skipped in 0.60s` (3 database tests skip: no database)
- `ruff check tonightly_ingest tests`: pass. `All checks passed!`
Findings: 1: fixed. 2-6: left (minors, go to the open-items list)

Self-check against the brief:
- Zoo that is also a park stored `family/zoo`: new test `test_a_zoo_that_is_also_a_park_is_stored_as_a_zoo`, passes.
- Amusement park that is also a tourist attraction stored `family/amusement_park`: new test, passes.
- Item whose only class is tourist attraction not kept, query does not name Q570116: new test, passes. The existing query test also still passes (query classes equal `CLASSES` plus Q5).
- No listed parent before its listed child: `test_no_listed_parent_class_comes_before_its_listed_child`, against a saved table with the two links the review checked (zoo -> park; amusement park -> tourist attraction).
- Hand-over pushed.

Known limits:
- I made no Wikidata requests. The link table holds only the two links the review read on 8 Dec 2026. Other listed pairs were not checked (for example art museum -> museum, opera house -> theatre building, national park -> nature reserve, botanical garden -> park). Current order already puts the first of each pair first, but it is not proven by a saved link.
- The amusement park link is in the table but its parent is no longer listed, so that pair only guards a future re-add.
- `EXTRACT_VERSION` is still `wikidata-venues/1` although shaping changed. The source is paused and has never run, so no stored data carries the old version. Left alone to stay inside the allowed files and avoid editing the fixture; Nilay may want to bump it before the first run.
What is left or risky: nothing else.

## Founder said
nothing
