# Review: pdwkd (Wikidata venues), round 2

Reviewed: the fix diff only, `git diff e3591da2..origin/oracle/pdwkd` (head 4b65fa90): `wikidata.py`,
`test_wikidata.py` and `.handover/pdwkd-fix1.md`. Reviewer: a fresh session that did not write the code
and did not review round 1.

**Round 1 major: fixed.** A zoo that is also a park is now `family/zoo`. An amusement park is
`family/amusement_park`. No listed class comes after a listed parent in the links read (see answer 1).

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] services/ingest/README.md:92 The README still says the job loads "monuments and attractions". With tourist attraction (Q570116) dropped, an item whose only listed class was tourist attraction (for example `instance of: tourist attraction` and nothing else on the list) is no longer loaded. Fix: say in the README that generic attractions with no listed class are left out, and that OpenStreetMap and Overture cover them.
2. [low] services/ingest/tests/test_wikidata.py:87 The saved link table holds two links, and one of them (amusement park -> tourist attraction) no longer guards anything, because its parent is not listed. Three more direct links were read on 8 Dec 2026 and are in the right order today: art museum (Q207694) -> museum (Q33506), opera house (Q153562) -> theatre building (Q24354), national park (Q46169) -> park (Q22698). Fix: add them to the table so the order test guards them.
3. [low] services/ingest/tonightly_ingest/wikidata.py:45 `EXTRACT_VERSION` stays `wikidata-venues/1` although the query and the shaping changed, against its own comment ("change when the query or the shaping changes"). Safe today (see answer 4). Fix: bump to `wikidata-venues/2` before the first real run, with the fixture and tests.
Tests: pass
Verdict: minors only

## Answers to "Look for"

1. **The major.** Fixed. `CLASSES` now lists zoo (Q43501) and amusement park (Q194195) before park
   (Q22698), and tourist attraction is gone. `shape` takes the first listed class (line 373), and the
   new tests show a zoo-and-park item as `family/zoo` and an amusement park as `family/amusement_park`.

   I read `https://www.wikidata.org/wiki/Special:EntityData/<id>.json` (robots.txt allows
   `/wiki/Special:EntityData/*.`), one request every 1.5 s, on 8 Dec 2026. After 15 requests the 16th
   (park, Q22698) got a 429, so I stopped. Direct subclass-of (P279) links, non-deprecated:

   | Pair asked about | Direct link? | Order in `CLASSES` |
   |---|---|---|
   | art museum -> museum | yes (Q207694 -> Q33506) | child first: right |
   | opera house -> theatre building | yes (Q153562 -> Q24354) | child first: right |
   | national park -> nature reserve | no (both sit under protected area Q473972) | same subcategory, so order cannot change the result |
   | national park -> park | yes (Q46169 -> Q22698) | child first: right |
   | botanical garden -> park | no direct link | botanical garden is listed first, so right either way |
   | zoo -> park | yes (Q43501 -> Q22698) | child first: right (the fix) |
   | amusement park -> tourist attraction | yes | parent no longer listed |

   No other listed class was a direct parent of any of the first 15 listed classes (art museum to
   amusement park). Also seen: concert hall is not a subclass of theatre building (both sit under
   performing arts building Q57660343), cinema is not under theatre building, and art gallery is not
   directly under museum.

   **Not checked** (429): the direct parents of park, shopping mall, hotel, nightclub, casino, bar,
   coffeehouse and restaurant, and every link two or more steps up. So these pairs are open:
   nightclub -> bar or concert hall, coffeehouse -> restaurant or bar, bar -> restaurant,
   casino -> hotel or nightclub, art gallery -> museum two steps up, cinema -> theatre building two
   steps up, and park under any earlier class. In each likely pair the child is already listed first,
   except a deep art gallery -> museum or cinema -> theatre building link, which would store galleries as
   museums or cinemas as theatres. I found no sign of either in the direct links.
2. **Dropping tourist attraction.** What stops loading: items that reach the list only through tourist
   attraction, such as an item whose only class is "tourist attraction", or classes under it that are not
   on the list (viewpoints, generic landmarks). Before the fix these were stored as
   `culture/historic_site`, which was wrong for most of them. The goal names no class, and Wikidata
   only fills gaps, so this is a coverage loss, not a broken rule. Nothing else expects Q570116: the
   query is built from `CLASSES` (a test checks it is gone), the fixture holds no Q570116 row, and the
   refresh drift stop compares against a last run that has never happened. The README line about
   "attractions" is out of date (finding 1). The only other mentions are the new tests, the link
   table and a code comment, all on purpose.
3. **Do the new tests fail without the fix?** Yes. I ran the four new tests against the pre-fix
   `wikidata.py` (from e3591da2) in a copy. All four fail: the order test (`Q22698 is listed before
   its subclass Q43501`), the zoo test (`family/park`), the amusement park test
   (`culture/historic_site`) and the tourist-attraction-only test (the item is kept).
4. **`EXTRACT_VERSION` left at `wikidata-venues/1`.** Safe today. The source ships paused and
   robots.txt refuses `/sparql`, so no live reply was ever fetched or stored. A saved or cached reply
   (`data/wikidata-<area>.json` or `--input`) is shaped again on every read with the current
   `CLASSES`, and `read_reply` labels it with the current module version, not the one saved in the
   file. The new query asks for a subset of the old classes, so an old reply shapes the same as a new
   one: tourist-attraction rows are dropped by `shape`, and an amusement park still has its own row.
   The cache is not keyed on the version, and refresh does not compare versions. The only cost is
   provenance: places loaded from a saved reply under the old mapping, for example on a dev database,
   carry the same version label as new ones. Hence finding 3, low.
5. **Round 1 minors 2 to 6.** None made worse. The fix touches only `CLASSES`, a comment and tests.

## Tests run (on 4b65fa90, in services/ingest)

Python 3.13.18 (the container's python3; the brief names 3.12).

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- `timeout 900 python3 -m pytest -q tests/test_wikidata.py tests/test_wikidata_db.py tests/test_refresh.py`:
  `102 passed, 3 skipped in 0.72s`. Skipped: the three tests in `tests/test_wikidata_db.py`
  (lines 34, 48, 86: DATABASE_URL not set). No database was started.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- The four new tests against the pre-fix `wikidata.py`, in a copy: `4 failed` (as expected).
