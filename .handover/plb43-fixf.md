Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Fixed the two open majors of check c1 (finding 2 chain-site merges; new finding A unsure twin of a removed/held place pinned). Minor B left (missing enrichment only, not on a line I changed).
Files changed: services/ingest/tonightly_ingest/match.py, services/ingest/tonightly_ingest/osm.py, services/ingest/tests/test_match.py, services/ingest/tests/test_osm_load.py, .handover/plb43-fixf.md

| Finding | Change | Test |
|---|---|---|
| c1 #2 (a): no names-match rule for contact merges | A shared phone/site now merges only when the name score is at least 0.85 (`NAME_CONTACT`, was 0.6); prefix names like "KFC" / "KFC Sarit Centre" (0.80) go to review | test_match.py::test_shared_site_does_not_merge_a_branch_suffix_name |
| c1 #2 (b): uniqueness only over unjoined places | `match()` takes `all_osm` / `all_others`; `load_osm` passes every OSM venue in the extract and every place in the box (`all_place_venues`, `ALL_PLACES_SQL`) | test_match.py::test_contacts_are_counted_over_joined_places_too |
| c1 A: unsure twin of removed/held place skipped and OSM ID pinned | Only a "match" grade pair to a blocked place is skipped and pinned. An unsure one goes to review (reason `weak_match_blocked`), `match_id` null, evidence `possible_place.removed_or_held = true`; no ID written | test_match.py::test_unsure_twin_of_removed_place_is_not_pinned, ::test_twin_of_a_removed_place_is_skipped_not_new (updated); test_osm_load.py::test_unsure_twin_of_removed_place_goes_to_review_and_is_not_pinned |

Existing contact tests changed: test_shared_phone_confirms_a_spelling_variant and test_unique_contact_still_proves_the_same_venue now use spelling variants (0.85 to 0.92), since prefix names no longer merge on contact.

Tests run and result:
- `heavy -- bash services/ingest/bin/run.sh --pytest` (throwaway DB built from all 48 migrations by apps/api/scripts/test-db.sh, dropped after): pass. `70 passed in 4.07s`
- `bash services/ingest/bin/run.sh --lint` (ruff): `All checks passed!`
- Typecheck: not applicable (Python package; no TypeScript changed).

Self-check against the brief:
- Each blocker and major has a fix and a test: the table above; blocker (finding 1) was already fixed and its tests still pass.
- No file outside the list changed: `git diff --stat origin/main` shows only the files listed above plus the hand-over (all on the allowed list).
- Hand-over says Status: finished; committed (not pushed, per the headless brief).

Known limits:
- The DB-level wiring of `all_place_venues` has no database test of its own; the counting rule is tested in the pure matcher. The existing fixture-based load tests (7 loaded, 3 matched, 2 new, 2 unsure) still pass through it.
- Probe 1 outcome: "KFC" and "KFC Sarit Centre" 220 m apart now go to review, not merge. An OSM pair at 0.6 to 0.85 that used to join on a shared phone now loads as a separate place or review item (safe side; staff can merge later).
- Minor B (a removed duplicate can take an OSM twin from a live place) is not fixed.
What is left or risky: nothing blocking. A targeted check should re-run probes p_swallow_*, p_major_single_run and p_major_rerun.

## Founder said
nothing
