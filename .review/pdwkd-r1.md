# Review: pdwkd (Wikidata venues), round 1

Reviewed: `git diff 9c124f40...origin/oracle/pdwkd` (fa6f424), the builder's hand-over, and the
migrations, matcher and loaders the change relies on. Reviewer: a fresh session that did not write the code.

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] services/ingest/tonightly_ingest/wikidata.py:52 The class list is not "most specific first", so some venues get the wrong category. Checked on Wikidata's public entity pages on 8 Dec 2026: amusement park (Q194195) is a direct subclass of tourist attraction (Q570116), and zoo (Q43501) is a direct subclass of park (Q22698). Tourist attraction and park are listed first, and `shape` takes the first listed class an item is in (line 373). So every amusement park is stored as `culture/historic_site`, and every zoo as `family/park`. Tourist attraction is a broad parent, so other attraction subclasses will also land in `culture/historic_site`. Fix: put each class before its parents (zoo and amusement park before park and tourist attraction), add a test that checks the order against a saved table of subclass links, and map tourist attraction to a neutral subcategory or drop it.
2. [minor] services/ingest/tonightly_ingest/wikidata.py:173 When robots.txt answers 404, 410 or 429, the code treats it as "no robots.txt, no rules". So if robots.txt fails to load with a 429, the query goes out even though robots.txt today says `Disallow: /sparql`. Only 200, 401, 403 and 5xx answers are handled. Once the source is unpaused, this check is the only thing that stops a live query. The source must be unpaused to load any `--input` reply at all. No test covers robots.txt failing to load. Fix: treat every answer except 200 as a refusal (a clean 404 may be the one exception), and at least 429. Add tests for 404, 429 and a network error.
3. [minor] supabase/migrations/20261209112000_pdwkd_wikidata_source.sql:21 `on conflict (key) do update set fills_gaps_only = true` leaves `paused` as it was. If a `wikidata` row already exists (added by hand, or by a parallel part such as pdgeo), the source does not ship paused. Fix: `do update set fills_gaps_only = true, paused = true`.
4. [minor] services/ingest/tonightly_ingest/wikidata.py:328 The phone pattern in `_address` throws away ordinary Kenyan postal addresses. "P.O. Box 30000-00100, Nairobi" matches `\+?\d[\d\s-]{8,}\d` (checked), so that address is dropped. Fix: do not treat a `NNNNN-NNNNN` postcode as a phone number, and add a P.O. Box case to the tests.
5. [minor] services/ingest/README.md:147 The README says a removed place is "never updated, re-linked or re-created, also under a new item ID". That holds only when the matcher sees the new item as the same place: same name within 150 m, a near name within 60 m, or a near name within 200 m (sent to review). A taken-down venue can come back under a new item ID with its point moved more than 200 m, or with a changed name. It is then added as a new live place. Wikidata points are often coarse. Fix: state this limit in the README, or send any new item that is near a removed or held place and has a similar name to review instead of adding it.
6. [minor] services/ingest/tonightly_ingest/refresh.py:303 Once the source is on (needed to load a saved reply), every `refresh` run without `--wikidata-input` fetches live. While robots.txt refuses, Wikidata ends as `error` and the whole run exits 3 every month. The README (line 121) says switching the source on "does nothing live". Fix: say in the README that refresh fails until there is a robots-allowed way in, or report a robots refusal as a skip with a warning.
Tests: pass
Verdict: fix needed

## Step 1: was round 1 earned?

Yes. The hand-over (`.handover/pdwkd-build.md`) maps each edge case to a named test. It pastes the
test and lint results (`214 passed, 38 skipped`; `All checks passed!`), and it has a self-check and
known limits. The build brief itself is not in the repo; I checked against the brief's summary in the
review brief.

## Answers to "Look for"

1. **Does it do what the goal says, and nothing extra?** Yes. It is its own job with the `wikidata` tag,
   provenance, a kill switch, takedown handling, a monthly refresh slot and `cli.py wikidata` with
   `--dry-run` and `--input`. Nothing extra. The class mapping is wrong for some classes (finding 1).
2. **Bugs.** Findings 1 and 4. Error handling: a partial reply, a 4xx or 5xx from the query service,
   a time-out and a broken saved file all raise before anything is loaded, and refresh records
   `error` with no new snapshot. Checked.
3. **Tests.** They run and pass, and they test the change (fake HTTP, scripted cursor, the real
   robots.txt text). The 3 database tests skip with no `DATABASE_URL` and have never run against a
   database (the hand-over says so). Gaps: robots.txt failing to load (finding 2), the class order
   (finding 1), and a P.O. Box address (finding 4).
4. **Repo rules.** No secrets, no personal data (the fixture uses made-up `Q9000000xx` items), no
   hard-coded paths, no `main` change. Commits carry no assistant name or credit line. The contact
   comes only from `INGEST_CONTACT`. With it unset, nothing is sent (tested).
5. **DECISIONS #46 and rule 1, point by point.** Public open data (CC0), with the licence checked and
   linked. robots.txt is respected: I re-read
   https://query.wikidata.org/robots.txt on 8 Dec 2026 and it still says `User-agent: *` /
   `Disallow: /sparql` / `Disallow: /bigdata`, as the README says. The source ships paused and
   robots.txt is checked at run time, with the gaps in findings 2 and 3. No login, no fake account,
   no CAPTCHA, no proxy. One request at a time, `Retry-After`, back-off, a time-out. Venue facts
   only: the query names only P31, P279, P625, P856, P6375, P576 and P3999, and drops instances of
   human. The property IDs and labels are right (checked). Source tag, provenance and kill switch:
   yes. Credit: "Wikidata" is printed and stored. Takedown: a linked removed place is never touched,
   and a certain twin is pinned and skipped. See finding 5 for the limit.
6. **Attacks.**
   - *robots.txt refusal of `/sparql`:* `cli.py wikidata` and `refresh` both reach the network only
     through `wikidata.fetch`, which checks robots.txt first. A redirect is followed by urllib and the
     final robots.txt is parsed. A network error or a 5xx stops the run. A 404 or 429 is treated as
     "allowed" (finding 2).
   - *Kill switch:* paused or opted out means it is read first in both commands, and the loader
     reads it again inside the transaction. The database also refuses the rows (b08_17). With no
     database, nothing is fetched: `--input` and a cached file are only shaped and counted, and
     nothing is written. The migration upsert can leave the source on (finding 3).
   - *`recompute_place_fields`:* this is the only earlier definition, b08_09 (main has no later
     one). Compared line by line, the only change is the extra `s.fills_gaps_only` sort key after
     `licence_rank`. A `wikidata` value cannot outrank a venue (rank 1), our checks (`ours`, rank 2),
     Overture or OSM (same `open` rank, but they sort first). It does outrank partner, public-page
     and vendor values, as OSM and Overture already do under the licence order; that is not new.
   - *Taken-down places under a new ID, moved point or changed name:* a linked ID is skipped.
     A new ID that is a certain twin is pinned to the removed row and skipped. A near twin goes to a
     person without a link. A moved point or a renamed item gets past (finding 5).
   - *`refresh.py`:* the OSM and Overture outcomes, the drift stop, `--accept-drift` and the
     "may have closed" mark are unchanged. `SourceSkipped` only comes from Wikidata. A skip writes no
     run record and does not change the exit code. One message changed: "no importer yet" is now
     "no importer given". An unpaused source makes the run exit 3 while robots.txt refuses (finding 6).
   - *Personal data in a stored field:* the label is the item's name. A website with an `@` or that
     is not http(s) is dropped. An address holding an email or a phone pattern is dropped (too
     broadly: finding 4). Human items are filtered out. Phones and images are never asked for.
   - *Class IDs:* all 24 classes and 7 properties were looked up on
     `www.wikidata.org/wiki/Special:EntityData/<id>.json`, which robots.txt allows. 21 labels match
     the comments. Q24354, Q1060829 and Q622425 got a 429, so I stopped. Q24354 does show up as the
     parent of opera house, which fits "theatre". The ancestor check was cut short by the same 429s,
     so it is not complete. Wrong order: finding 1.

## Tests run (on fa6f424, Python 3.12, in services/ingest)

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- `timeout 900 python3 -m pytest -q tests/test_wikidata.py tests/test_wikidata_db.py tests/test_refresh.py`:
  `98 passed, 3 skipped in 0.49s`. Skipped: the three tests in `tests/test_wikidata_db.py`
  (DATABASE_URL not set).
- `ruff check tonightly_ingest tests`: `All checks passed!`
