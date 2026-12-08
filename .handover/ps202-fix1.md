Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 4 majors of review round 1. The planner now sends same-source pairs more than 30 m apart (no unique contact) to a person, reads OSM's brand flag, ranks Overture before "holds merges", and writes an ask row the bench can read. The ps202 migration moves the Overture key to the kept place, makes the split exact after a reload, and makes a queue merge on an ask row really merge.
Files changed:
- services/ingest/tonightly_ingest/dedupe.py
- services/ingest/tonightly_ingest/load.py
- services/ingest/tonightly_ingest/osm.py
- services/ingest/tonightly_ingest/refresh.py
- services/ingest/tests/test_dedupe.py, services/ingest/tests/test_dedupe_db.py
- supabase/migrations/20261209140200_ps202_one_record.sql (edited in place; older functions replaced by `create or replace`: `admin_record_merge`, `admin_merge_undo`, `admin_queue_decide`, copied from 20261202170000 with only my change)
- supabase/tests/ps202_one_record_test.sql
- apps/admin/src/lib/queue.ts, apps/admin/src/components/QueueBench.tsx, apps/admin/test/unit/lib.test.ts
- .handover/ps202-fix1.md
Wiring files touched: load.py (names the writer `overture` before the upsert), osm.py (the place query skips records merged into another), refresh.py (the "may have closed" mark goes to the kept record), QueueBench.tsx and queue.ts (show both places of an ask row). match.py: not touched. The older migration file: not touched.
Tests run and result:
- in services/ingest: `python3 -m pytest -q tests/test_match.py tests/test_dedupe.py tests/test_dedupe_db.py tests/test_load.py tests/test_osm.py tests/test_osm_load.py tests/test_refresh.py`: pass, `133 passed, 22 skipped` (the skipped ones are database tests)
- in services/ingest: `ruff check tonightly_ingest tests`: pass, `All checks passed!`
- `pnpm install --frozen-lockfile`: installed; exits 1 with the container's ignored-build-scripts notice (esbuild, sharp), as in the review
- `pnpm --filter @tonightly/admin lint`: pass (no findings)
- `pnpm --filter @tonightly/admin typecheck`: pass (no errors)
- `pnpm --filter @tonightly/admin test`: pass, `Tests 39 passed (39)`
Findings:
1. fixed. Ask row has `evidence.text` naming both places with `/places/<id>` links, `evidence.url`, and `fields.name`. A queue merge on a `dedupe_pair` row calls `admin_record_merge` (the place chosen stays, the other is hidden); a merge into a place the item does not name is refused (22023); Approve and edit-and-approve are refused (22023). The asked rule: a pair counts as asked while its item is not decided, after a reject, and while a hold lasts (7 days); a dropped hold is planned again. The bench shows both places.
2. fixed. On a merge the Overture key moves to the kept place when it has none (with the Overture credit row), recorded as `moved_source_ids` so the undo puts it back. Keeper order is now used or claimed, then Overture, then holds-merges, then oldest. The Overture loader names its source so a kept place with an OSM ID too can be updated. The OSM loader skips records merged into another; the closure mark resolves to the kept record. Both the job's merge and staff `admin_record_merge` move the key.
3. fixed. `admin_merge_undo` now deletes the kept place's values from every source whose ID (or the Overture key) moves back, moves that source's `place_sources` row back, and recomputes with the lost fields so a column left with no value is cleared. A source the kept place holds through its own ID never moves, so its values stay.
4. fixed. Two records of one source merge by themselves only within 30 m or with a unique contact; otherwise asked (`same_source_apart`). `brand` is read from the OSM source's raw tags (`brand` or `brand:wikidata`), so a branded pair's phone is no proof. Records now carry their source keys.
5-9: left for the open-items list. (7, the one big transaction, and 8, the `others` list, are untouched. Minor 6 is untouched.)
Database tests owed:
- `supabase test db` (or the server gate's pgTAP run) for `supabase/tests/ps202_one_record_test.sql`. New cases: section 5 (Overture key moves, reload updates the kept place, split puts it back), section 6 (merge, OSM reload, split: no OSM value left on the kept place, credit row and ID back), section 7 (queue merge on an ask row merges; Approve and a wrong merge target refused). The new sections assume `places.status` defaults to `unverified`; check that at the gate.
- in services/ingest with DATABASE_URL: `python3 -m pytest -q tests/test_dedupe_db.py`. New cases: the asked rule (open, rejected, live hold, dropped hold), the ask row reads in the bench.
Self-check against the brief:
- Ask row text, links and name: `tests/test_dedupe.py::test_an_ask_row_names_both_places_with_links_and_has_a_name` (passes).
- Queue merge really merges or is refused: pgTAP section 7 (owed; not run here). The SQL path is `admin_queue_decide` calling `admin_record_merge`.
- Asked again after a hold: SQL in `ASKED_SQL` checked by `test_the_asked_rule_counts_open_and_rejected_items_and_a_live_hold` (text only) and `test_dedupe_db.py::test_a_pair_is_asked_only_while_open_after_a_reject_or_during_a_hold` (owed).
- Overture key moves and undo restores it: pgTAP section 5 (owed). Keeper order, no database: `test_the_overture_record_is_kept_before_one_that_holds_merges` and `test_a_record_that_holds_merges_is_kept_before_an_older_one_without` (pass).
- Merge, reload, split: pgTAP section 6 (owed).
- Same-source rules: `test_same_source_same_name_120m_apart_is_asked_not_merged`, `..._within_30m_is_merged`, `..._with_a_unique_phone_is_merged`, `test_a_branded_pair_phone_is_no_proof` (pass).
- Hand-over says finished and is pushed.
Known limits:
- No database here: none of the SQL was run. Every SQL change is untested until the server gate; the risk is a typo or a wrong column name.
- A hold counts as asked for 7 days, so a pair is not asked again during a live hold; the brief said a held ask "can be planned again", and I read that as after the hold is dropped.
- Brand is read from `place_sources.raw_facts` of the OSM source. A record whose OSM link was removed has no brand flag.
- A kept place that takes over the Overture key while it holds an OSM-only `source_ids` now has two keys; the OSM loader then refreshes it through the several-sources path (drop and re-add OSM values), which is the normal path for a joined place.
- Staff `admin_record_merge` also moves the Overture key (needed so a staff merge is not stale either); this is beyond the brief's wording but follows its finding 2.
What is left or risky: run the owed database tests first; if the pgTAP default-status assumption in section 5 is wrong, change the expected value there. Minors 5-9 stay open.

## Founder said
nothing
