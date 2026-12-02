Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Merged origin/main, read r2 and the newest check (.review/plb43-c1.md, chk3: 1 major open + 1 new major + 1 minor). Fixed the open chain-contact major and the new "unsure match pinned to a removed/held place" major; r2's blocker (removed venue comes back) was already confirmed fixed by c1 and still passes.
Files changed: services/ingest/tonightly_ingest/match.py, services/ingest/tonightly_ingest/osm.py, services/ingest/tests/test_match.py, services/ingest/tests/test_osm_load.py, .handover/plb43-fixe.md

| Finding | Change | Test |
|---|---|---|
| c1 major 2 (chain site/phone merges branches; rule not holding on later runs) | A shared phone/website no longer makes a match at all (it is evidence: ranks higher, sends near-misses to review). Names must match within the normal distance rules. Contacts are counted as unique over every place in the box (joined ones too, via new `box_venues`) and every OSM venue in the extract (`all_osm`), so a chain site is never "unique" on a later run. | test_match.py::test_branch_suffix_220_m_apart_same_site_goes_to_review_without_brand_tag ("KFC" vs "KFC Sarit Centre", 220 m, same site, no brand tag, plus shared call-centre number), ::test_contact_counts_branches_already_joined, ::test_unique_contact_is_evidence_but_never_a_merge, ::test_shared_phone_does_not_make_a_different_name_match; test_osm_load.py::test_chain_branch_with_brand_site_is_not_merged_on_a_later_run (real database) |
| c1 new major A (unsure-grade twin of a removed/held place pinned for good, then merged after hold lifted) | match() marks it `removed_or_held_unsure`; load_osm skips it this run and writes no external ID. Only a real match (`removed_or_held`) is pinned. | test_osm_load.py::test_unsure_twin_of_a_removed_place_is_skipped_but_not_pinned, ::test_unsure_twin_of_a_held_place_is_not_merged_after_the_hold_is_lifted; test_match.py::test_twin_of_a_removed_place_is_skipped_not_new (reason check) |
| r2 blocker (removed venue returns), r2 minors 3-5 | Already fixed; unchanged, tests still pass (test_removed_overture_place_is_not_resurrected_by_first_osm_run, ::test_removed_osm_place_is_not_resurrected_under_a_new_osm_id, ::test_osm_twin_of_a_held_place_adds_nothing, ::test_paused_osm_source_stops_the_load) | existing |

Tests run and result (raw, own database built with apps/api/scripts/test-db.sh, run in the tonightly-ingest:dev image, DATABASE_URL set, none skipped):
```
collected 71 items
tests/test_categories.py ......................                          [ 30%]
tests/test_load.py .                                                     [ 32%]
tests/test_match.py .......................                              [ 64%]
tests/test_osm.py .....                                                  [ 71%]
tests/test_osm_cli.py ..                                                 [ 74%]
tests/test_osm_load.py ...........                                       [ 90%]
tests/test_overture.py ....                                              [ 95%]
tests/test_rls.py ...                                                    [100%]
============================== 71 passed in 3.40s ==============================
ruff check tonightly_ingest tests: All checks passed!
```
With the old osm.py and match.py put back (new tests kept): `7 failed, 64 passed`. Typecheck: none for this package (Python, ruff only). I did not run these through the `heavy` gate: they are Python pytest in Docker, not npm/vitest/tsc; the throwaway database was dropped afterwards.

Self-check against the brief:
- Each blocker/major has a fix and a test: yes, see table; the 7 new/changed tests fail on the old code and pass now.
- No file outside the list changed: `git status` shows only the four services/ingest files above plus this hand-over. No migration needed.
- Hand-over says Status: finished: yes, committed (not pushed: server rule).
- Brief's root rules: removed venue never returns as new live place whether or not its twin was linked (r2 blocker tests + c1 proof); chain branches never merged on a shared site/phone, only on name and distance rules (tests above).

Known limits:
- A shared unique phone/website no longer merges a pair that is not already close enough by name and distance; such pairs go to review. Safer, but staff see a few more review items (e.g. same name 150-250 m apart).
- c1 minor B (a removed duplicate can take an OSM twin from the live place) not fixed: minor, not on a changed line.
- Real Nairobi load not run (needs jenga-cloud run).

What is left or risky: nothing blocking; a targeted check should read match.py verdict() (contact path removed) and the `all_osm` / `box_venues` counting in osm.py load_osm.

## Founder said
nothing
