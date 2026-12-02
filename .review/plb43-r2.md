Round: 2
Findings: 5
Blockers: 1
Majors: 1
1. [blocker] services/ingest/tonightly_ingest/osm.py:345 A takedown is still undone on the main path. The fix finds earlier links by OSM ID, but a removed venue whose OSM twin was never linked still comes back as a new live place, because removed places are not match targets: OVERTURE_VENUES_SQL drops `listing_status = 'removed'`, so the twin finds nothing and is inserted as new at line 506. Reproduced on the fixtures against a real database. (a) Load Overture, remove the rooftop bar's Overture place (`admin_remove_listing`), then do the first OSM run (the order `run-nairobi.sh` uses). Result: new=3, skipped_removed=0, and a second "Fixture Rooftop Bar" row that is live with `source_ids {"osm": "node/1001"}`. So every venue taken down before OSM is switched on comes back on the first OSM load. (b) Remove an OSM-only place, then rerun with the same venue under a new OSM ID (a node redrawn as a building way, which is common). Result: new=1 and a new live "Fixture Dance Club". Round 1's finding 1 named this cause (line 341 leaving removed places out) and asked for "never insert a new place for it". The fix covers only OSM IDs that are already linked. Fix: match against every place in the box, including removed and held ones (that also starts on round 1's minor 4). When the best match or unsure target is removed or under a takedown hold, insert nothing and count it as skipped_removed. Write the OSM ID into place_external_ids on that removed row, so later runs skip it by ID. Add database tests for (a) and (b).
2. [major] services/ingest/tonightly_ingest/match.py:260 A chain's website or call-centre number still merges two different branches; round 1's major 3 is only fixed when the two names are identical. The new "unique within 500 m" test passes in round 1's own scenario, where one branch is in each source, because each side then holds exactly one place with that website. Only the identical-name exclusion (line 216) stops it. Branch names usually differ between sources. Checked: OSM "KFC" and Overture "KFC Sarit Centre" 220 m apart, both with kfc.co.ke, come out matched with contact=True. The same holds for "Java House" vs "Java House Westlands" (234 m, brand site) and "Pizza Inn" vs "Pizza Inn Westlands" (shared call-centre number). Without the contact, the first pair loads as two venues. The hand-over lists this as a known limit, but it is the wrong-merge case round 1 asked to fix. Fix: count a phone or website as proof only if it is unique across the whole run (every place in the box on the other side, every OSM venue in the extract), not just within 500 m. Also ignore contacts on OSM venues that carry `brand` or `brand:wikidata`. Add a test: "KFC" vs "KFC Sarit Centre", 220 m apart, same brand website, goes to review.
3. [minor] services/ingest/tonightly_ingest/match.py:213 A shared contact still overrides a type-word clash, so a hotel's bar and its restaurant that both list the hotel's website or switchboard merge. Checked: "Sky Bar" (OSM) and "Sky Restaurant" (Overture), 40 m apart, both with the hotel's site, come out matched (score 0.85, contact=True). Without the site they go to review. Round 1's suggested fix allowed this exception, which is why this is minor. Fix: let a type clash always go to review, or accept only a phone number unique across the run as proof.
4. [minor] services/ingest/tonightly_ingest/osm.py:498 The new-match path does not check takedown holds. An OSM venue that matches an Overture place under an open takedown (hidden or still live while staff decide) is linked, and its values are added: 8 OSM field values on the held place in the probe. This breaks the rule the admin code keeps elsewhere ("that place is removed or under a takedown; nothing is added to it", private.admin_merge_candidate) and the vendor importer's hold check. Removal later deletes these values, so nothing stays wrong after a decision; that is why this is minor. Fix: leave out held places as match targets for writing (with finding 1, skip and link only), and add a test.
5. [minor] services/ingest/tonightly_ingest/osm.py:450 load_osm does not check whether the `osm` source is paused or opted out. A source purge (private.purge_source, used on a takedown of a whole source) pauses the source and deletes all OSM place_sources, field values and external IDs. The next `run-nairobi.sh` then loads every OSM venue again. This was there before the fix and is outside round 2's scope; the Overture loader has the same gap. Fix: stop with a clear message when `sources.paused or sources.opted_out` for `osm`.
Tests: pass
Verdict: fix needed

## Round 2 earned (decision 144 (6))
- Definition of done with a test per line: yes. The five Done-when lines are quoted in the review brief, and each has a named test.
- The builder ran the tests and lint and pasted the output: yes, but only the summary lines (`57 passed in 0.92s`, `All checks passed!`, plus `6 failed, 51 passed` before the fix) in .handover/plb43-fix1.md. That is the same as round 1, and I accept it.
- Self-check against the brief, with known limits: yes, in .handover/plb43-fix1.md.

## Round 1 findings, checked
- 1 blocker (takedown undone by the next OSM run): fixed for the case reported. Links now come from place_external_ids, and removed or held places are skipped. test_osm_load.py::test_takedown_stays_removed_after_next_osm_run and ::test_open_takedown_hold_blocks_osm_refresh both fail on the old code and pass now. Still open by the same route: see finding 1 above.
- 2 major (type-word merge): fixed. test_match.py::test_different_type_word_is_review_not_merge and ::test_type_word_in_one_name_only_still_matches. What is left is minor finding 3.
- 3 major (chain contact): fixed only for identical names. test_match.py::test_chain_website_is_not_proof_of_same_branch, ::test_chain_website_on_two_other_branches_is_ignored, ::test_chain_website_on_two_osm_branches_is_ignored and ::test_unique_contact_still_proves_the_same_venue pass, but the case with a branch suffix still merges: finding 2 above.
- Minors and lows 4 to 9: not fixed, as decision 144 allows.
- What the fix broke: nothing found. The fixture counts are unchanged (7 loaded, 3 matched, 2 new, 2 unsure). Identical names with a unique shared contact now go to review at 150 to 250 m instead of merging, which is the safer side. Merged places: a merge moves the OSM ID to the kept place, so reruns now refresh the kept place, which is better than before.

## Checks I ran
- `pytest services/ingest/tests` with DATABASE_URL set: `57 passed in 1.09s`, none skipped. The database tests ran on a local Postgres 16 + PostGIS 3 + pgvector 0.6, with every migration in supabase/migrations plus a shim for the Supabase-only schemas (auth, storage, realtime, vault). In a scratch copy of the migrations only, `sparsevec` was changed to `text` and `hnsw.iterative_scan` dropped; those touch only search ranking. No repo file was changed.
- The same suite with osm.py and match.py put back to the round 1 code: `6 failed, 51 passed`. The six new tests fail before the fix.
- `ruff check tonightly_ingest tests`: All checks passed.
- Python 3.13 venv with the pinned requirements-dev.txt; not the 3.12 Docker image (no Docker here).
- Not run: the repo-wide `pnpm turbo run lint typecheck test`. The change is Python in services/ingest only.
- Probes (scratch, not committed): three database probes for findings 1 and 4, and matcher probes for findings 2 and 3.

## Done when, line by line
- An OSM fixture loads into the place shape with attribution (test): holds. test_osm.py::test_osm_fixture_loads_into_place_shape_with_attribution.
- A venue in both sources becomes one record with both sources kept (test): holds. test_osm_load.py::test_osm_joins_overture_one_record_per_venue.
- Same name 2 km apart stays two venues (test): holds. test_match.py::test_same_name_two_km_apart_stays_two_venues.
- Unsure matches go to the review list, not merged (test): holds for the tested cases. Findings 2 and 3 are real unsure cases that still merge.
- A dry run on a Nairobi sample prints loaded, matched, new and unsure counts (test): holds. test_osm_cli.py::test_dry_run_prints_counts.
- Own tests named in the hand-overs: yes.

## Rules
- CLAUDE.md rule 1 (honour takedowns within 24 hours): still broken through finding 1.
- No personal data in fixtures, no secrets, no hard-coded host paths, no change to main, no workflow change, no AI vendor named in code or commit text. The fix commits carry the part token and the Jenga Labs author.
- Not verified by anyone yet: the real Nairobi load. Overpass is blocked in cloud sessions; it needs a run on jenga-cloud.
- Decision 144: this is a normal build's round 2 and it still finds a blocker, so Nilay is told. Round 2 is the last round for a normal build. The blocker and the major each get one fix and one targeted check (`.review/plb43-c1.md`).
