Check: 1
Fixed: 1
Still open: 1
Tests: pass

Targeted check of the round 2 fix (`git diff d15d098 e69c374`, merged at 683a107 on oracle/plb43). Reviewer: a fresh session, opus, effort high. Report only; nothing was fixed.

## Finding 1 [blocker]: fixed

A removed venue no longer comes back as a new live place, whether or not its OSM twin was linked. Proof, on a real database (probe output below):
- (a) Overture place removed before the first OSM run: run 1 gives `new 2, skipped_removed 1`; runs 2 and 3 give `skipped_removed 1` and nothing new. One "Fixture Rooftop Bar" row, still `removed`; `node/1001` is written on that row.
- (b) OSM-only place removed, then the same venue under new IDs: `way/9003` alone, then with `node/1003`, then with a third ID 30 m off: `skipped_removed` 1, 2, 3; nothing new. One "Fixture Dance Club" row, still `removed`.
- Held place (open takedown): skipped, no OSM values added. Once the takedown is rejected, the next run refreshes it from its true twin, which is right.
- Unsure-grade twin (165 m) of a removed place: skipped, not new.
- Tests: test_osm_load.py::test_removed_overture_place_is_not_resurrected_by_first_osm_run, ::test_removed_osm_place_is_not_resurrected_under_a_new_osm_id, ::test_osm_twin_of_a_held_place_adds_nothing, test_match.py::test_twin_of_a_removed_place_is_skipped_not_new. All pass.

But the way it was fixed swallows nearby different venues: see new finding A.

## Finding 2 [major]: still open

Branches of a chain still merge on a shared website without matching names, so the founder's rule ("never merged unless within 500 m AND the names match") can be got round in normal use. Two ways:

1. No "names match" rule was added (the fix hand-over says so). OSM "KFC" with no `brand` tag and Overture "KFC Sarit Centre", 220 m apart, the site held once on each side: `matched 1`, contact=True (probe `p_major_single_run`). The fix's own test only covers a `brand`-tagged OSM venue at 180 m.
2. "Unique across the whole run" is not across the whole run. `match()` counts contacts only over what `load_osm` passes in: OSM venues not yet linked or waiting, and Overture places that no OSM record has joined (osm.py:505-506 and `OVERTURE_VENUES_SQL`). So a chain site that is shared on run 1 becomes "unique" on run 2 once some branches are joined. Probe `p_major_rerun`: Overture has "KFC" (2.5 km away) and "KFC Sarit Centre", both with kfc.co.ke. Run 1 joins OSM "KFC" to Overture "KFC" by name. Run 2 adds an OSM node for a third branch, "KFC", 220 m from Sarit Centre: it is matched to "KFC Sarit Centre" with contact=True, so two different branches become one record. The control (`p_major_rerun_control`), the same two OSM nodes in one first run, does not merge (`new 1`). So the rule holds on the first run only; every later run (the normal case) can merge branches.

Overture carries no brand flag in our extract, so the `brand` rule protects only the OSM side, and only when OSM tags it.

Fix direction (not done): require the names to match for a contact-based merge, as the founder said, or count contacts over every place in the box (joined ones included) and every OSM venue in the extract (linked and waiting ones included).

On "a branch-suffix pair at 220 m now loads as two venues, not a review entry": acceptable. Two venues is the safe side of the founder's rule (never a wrong merge); if they were one venue, staff can merge the duplicate later. It does not meet the literal ask of finding 2 ("220 m ... goes to review"), and the fix's test uses 180 m instead; at 180 m it does go to review (probe `p_branded_220`). Not counted as a new finding.

## New problems the fix caused

A. [major] An unsure match to a removed or held place is treated as certain, and the OSM ID is pinned to that row for good. A different, live venue nearby is swallowed.
- osm.py:519-521 and match.py:293-296. An "unsure" pair (same name anywhere within 500 m, or a near name within 200 m) is enough to skip the OSM venue and write its ID onto the removed or held row. Every later run then skips it by ID.
- Removed place: a different branch "Java House" 421 m from a removed "Java House" is skipped on every run and never appears (probe `p_swallow_same_name_branch`: `skipped_removed 1`, rerun the same; `node/7002` sits on the removed row).
- Held place, hold later rejected: "Chicken Inn Yaya Centre" 180 m from a held "Chicken Inn" (name score 0.80, which round 1 sends to review) is pinned while held. After the takedown is rejected, the next run treats the pin as an earlier link and merges the other branch into "Chicken Inn": OSM name "Chicken Inn Yaya Centre", its location 180 m off, and an OSM source `node/7003` are filed on the Chicken Inn place (probe `p_swallow_suffix_branch_then_hold_lifted`). A pair that should have gone to a person was merged with no review.
- Why major: a real case gives a wrong result (a live venue missing for good, or two branches merged), and no one is asked.
- Fix direction (not done): when only an unsure target is blocked, do not pin the ID; send it to review with the blocked place named, or skip this run without writing the link. Pin only on a "match" grade pair.

B. [minor] A removed duplicate can take an OSM twin away from the live place. A live "Probe Lounge Live" and a removed duplicate 40 m away; the OSM node 5 m from the removed one is pinned to the removed row and the live place gets no OSM data (probe `p_removed_duplicate_outranks_live`). Missing enrichment only, nothing wrong is shown. Merged duplicates go to `hidden`, not `removed`, so this needs a staff removal of a duplicate.

## Minors 3 to 5: nothing broken

- 3 (type clash never auto-matches): test_match.py::test_type_clash_with_shared_site_goes_to_review passes; the near-name tests that share a type word still match.
- 4 (held place gets no OSM values): test_osm_load.py::test_osm_twin_of_a_held_place_adds_nothing passes; probe `p_held_then_rejected` shows no OSM values while held. See new finding A for what happens after the hold.
- 5 (paused source stops the load): test_osm_load.py::test_paused_osm_source_stops_the_load passes.
- The fixture counts are unchanged: 7 loaded, 3 matched, 2 new, 2 unsure.

## Tests run

Local Postgres 16 + PostGIS 3.4.2 + pgvector 0.6.0, throwaway database. All 43 migrations from supabase/migrations applied from a scratch copy, with a scratch shim for the Supabase-only schemas (auth, storage, realtime, vault) and `sparsevec` changed to `text` and `hnsw.iterative_scan` dropped (pgvector 0.6 lacks both; they touch only search ranking). No repo file changed. Python 3.13 venv with requirements-dev.txt.

`DATABASE_URL=... PYTHONPATH=services/ingest timeout 900 pytest services/ingest/tests -rs`:
```
collected 66 items

services/ingest/tests/test_categories.py ......................          [ 33%]
services/ingest/tests/test_load.py .                                     [ 34%]
services/ingest/tests/test_match.py .....................                [ 66%]
services/ingest/tests/test_osm.py .....                                  [ 74%]
services/ingest/tests/test_osm_cli.py ..                                 [ 77%]
services/ingest/tests/test_osm_load.py ........                          [ 89%]
services/ingest/tests/test_overture.py ....                              [ 95%]
services/ingest/tests/test_rls.py ...                                    [100%]

============================== 66 passed in 1.68s ==============================
```
None skipped.

`ruff check tonightly_ingest tests` (services/ingest):
```
All checks passed!
```

## Probe output

A scratch script (not committed) loads made-up places into the same database, one rolled-back transaction per probe. No network, no personal data. Raw output:
```
=== p_a_reruns
run 1: {'loaded': 7, 'matched': 2, 'new': 2, 'unsure': 2, 'skipped_removed': 1}
run 2: {'loaded': 7, 'refreshed': 4, 'waiting': 2, 'skipped_removed': 1}
run 3: {'loaded': 7, 'refreshed': 4, 'waiting': 2, 'skipped_removed': 1}
Fixture Rooftop Bar rows: [('Fixture Rooftop Bar', 'removed', {'overture': 'fixture-01'})]
node/1001 -> ('Fixture Rooftop Bar', 'removed')

=== p_b_reruns
run 1 (['way/9003']): {'loaded': 1, 'skipped_removed': 1}
run 2 (['node/1003', 'way/9003']): {'loaded': 2, 'skipped_removed': 2}
run 3 (['node/1003', 'way/9003', 'relation/9903']): {'loaded': 3, 'skipped_removed': 3}
Fixture Dance Club rows: [('Fixture Dance Club', 'removed', {'osm': 'node/1003'})]

=== p_held_then_rejected
held run: {'loaded': 7, 'matched': 2, 'new': 2, 'unsure': 2, 'skipped_removed': 1} | osm values on held: []
after rejection: {'loaded': 7, 'refreshed': 5, 'waiting': 2} | osm values: [('location', '0101000020E6100000295C8FC2F56842407B14AE47E17AF4BF'), ('name', 'Fixture Rooftop Bar')]

=== p_unsure_to_removed
run: {'loaded': 1, 'skipped_removed': 1} | skipped reasons: [('node/7001', 'removed_or_held', 165)]
rows: [('Probe Grill', 'removed', {'overture': 'probe-o1'})]

=== p_swallow_same_name_branch
run: {'loaded': 1, 'skipped_removed': 1} | skipped: [('node/7002', 'removed_or_held', 421, 1.0)]
rows: [('Java House', 'removed', {'overture': 'probe-o2'})] | node/7002 -> ('Java House', 'removed')
rerun: {'loaded': 1, 'skipped_removed': 1}

=== p_swallow_suffix_branch_then_hold_lifted
held run: {'loaded': 1, 'skipped_removed': 1} | skipped: [('node/7003', 'removed_or_held', 180, 0.8)]
rows: [('Chicken Inn', 'live', {'overture': 'probe-o3'})]
after rejection: {'loaded': 1, 'refreshed': 1}
rows: [('Chicken Inn', 'live', {'overture': 'probe-o3'})]
osm values on the Chicken Inn place: [('location', '0101000020E6100000A4703D0AD7634240967F0F6828C6F4BF'), ('name', 'Chicken Inn Yaya Centre')]
osm sources on it: [('node/7003',)]

=== p_removed_duplicate_outranks_live
run: {'loaded': 1, 'skipped_removed': 1} | node/7004 -> ('Probe Lounge Live', 'removed')

=== p_major_single_run
run: {'loaded': 1, 'matched': 1} | matched: [('KFC', 'KFC Sarit Centre', 220, True)]

=== p_major_rerun
run 1: {'loaded': 1, 'matched': 1} | matched: [('KFC', 'KFC', False)]
run 2: {'loaded': 2, 'matched': 1, 'refreshed': 1} | matched: [('node/8003', 'KFC', 'KFC Sarit Centre', 220, True)]
KFC places and their sources: [('KFC', ['osm:node/8002', 'overture:probe-k2']), ('KFC Sarit Centre', ['osm:node/8003', 'overture:probe-k3'])]

=== p_major_rerun_control
one run: {'loaded': 2, 'matched': 1, 'new': 1} | matched: [('node/8002', 'KFC', False)]

=== p_branded_220
220 m: {'loaded': 1, 'new': 1}
180 m (separate node, same Overture place): {'loaded': 1, 'unsure': 1}
```

## Verdict

The blocker is fixed. The major is still open (no names-match rule; the run-wide uniqueness holds only on a first run). The fix adds one major (unsure matches to removed or held places are pinned for good) and one minor. Decision 144: this was the one targeted check, so Nilay decides what happens next.
