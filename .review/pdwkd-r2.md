# Review: pdwkd (Wikidata venues), round 2

Reviewed: the fix diff only, `git diff e3591da2..origin/oracle/pdwkd` (head 4b65fa90): `wikidata.py`,
`test_wikidata.py` and `.handover/pdwkd-fix1.md`. Reviewer: a fresh session that did not write the code
and did not review round 1. Draft: tests not yet run.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/ingest/README.md:92 The README still says the job loads "monuments and attractions". With tourist attraction (Q570116) dropped, an item whose only listed class was tourist attraction (for example an item with `instance of: tourist attraction` and no other listed class) is no longer loaded. Fix: say in the README which kinds are left out (generic attractions with no listed class) and that OpenStreetMap and Overture cover them.
2. [low] services/ingest/tests/test_wikidata.py:87 The saved link table holds two links. Three more direct links were read on 8 Dec 2026 and are in the right order today: art museum (Q207694) -> museum (Q33506), opera house (Q153562) -> theatre building (Q24354), national park (Q46169) -> park (Q22698). Fix: add them to the table so the order test guards them.
3. [low] services/ingest/tonightly_ingest/wikidata.py:45 `EXTRACT_VERSION` stays `wikidata-venues/1` although the query and the shaping changed, against its own comment. Safe today (see answer 4). Fix: bump to `wikidata-venues/2` before the first real run, with the fixture and tests.
Tests: pending
Verdict: minors only
