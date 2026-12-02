Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the blocker (takedown undone by next OSM run) and both majors (type-word merge, chain contact merge), each with tests that fail before and pass after.
Left the minors and lows (4 to 9) alone: none sits on a line the three fixes had to change.
Files changed: services/ingest/tonightly_ingest/osm.py, services/ingest/tonightly_ingest/match.py, services/ingest/tests/test_match.py, services/ingest/tests/test_osm_load.py, .handover/plb43-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 blocker: takedown undone | `load_osm` finds earlier links in `place_external_ids` (system 'osm'), not `place_sources`. A place that is `removed` or has an open/removed takedown hold (`private.admin_takedown_hold`) counts as `skipped_removed`; nothing is inserted or refreshed. | test_osm_load.py::test_takedown_stays_removed_after_next_osm_run (joined + OSM-only place removed, rerun: new=0, matched=0, skipped_removed=2, external IDs still on the removed rows, no place_sources rows, place count unchanged); ::test_open_takedown_hold_blocks_osm_refresh |
| 2 major: "Sky Bar" = "Sky Restaurant" | `type_words`/`type_clash` in match.py: when both names carry type words and share none, score capped at 0.85 and the pair is never an automatic match unless it shares a (unique) contact. One-sided type word ("Que Pasa" / "Que Pasa Bar") keeps 0.97. | test_match.py::test_different_type_word_is_review_not_merge (40 m: unsure), ::test_type_word_in_one_name_only_still_matches |
| 3 major: chain contact = same branch | A phone/website counts as proof only if exactly one place in the other source within 500 m carries it and no other OSM venue in 500 m does. Also the contact route (up to 250 m) now applies only when names differ (0.6 <= score < 0.92); identical names keep the 150 m rule. Two-branch guard is kept. | test_match.py::test_chain_website_is_not_proof_of_same_branch (220 m, same site: unsure), ::test_chain_website_on_two_other_branches_is_ignored, ::test_chain_website_on_two_osm_branches_is_ignored, ::test_unique_contact_still_proves_the_same_venue |

Tests run and result:
- `pytest services/ingest/tests` (with DATABASE_URL on local Postgres 16 + PostGIS + pgvector, all migrations applied; DB tests ran, none skipped): `57 passed in 0.92s` (49 before, 8 new).
- Before the fix (source stashed, new tests kept): `6 failed, 51 passed`.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: repo-wide pnpm turbo (change is Python in services/ingest only).
- Test database note: built from a scratch copy of supabase/migrations with a Supabase shim (auth, storage, realtime, vault) and `sparsevec` changed to `text`; b25 search migrations did not apply. They do not touch places/sources/takedowns. No repo file changed for this.

Self-check against the brief:
- Each blocker and major has a fix and a test: yes, table above; the six new tests fail before and pass after.
- No file outside the list changed: `git diff --stat` shows only the files listed above (all inside the allowed list).
- Hand-over says Status: finished and is pushed: yes.
- Founder decisions / no network / no CI / no personal data: tests use fictional fixtures; nothing run against the network.

Known limits:
- Minors/lows 4 to 9 not fixed (OSM-vs-OSM dedupe, grid cell at high latitude, venues gone from OSM, demolished: tags, country code, Instagram URL). Review stops on no blocker/major, so they are left for a later part.
- Takedown hold only checks the place's own ID, not merge-family members.
- Finding 3: a single OSM branch and a single Overture branch of a chain with different names, both on the brand website and within 250 m, can still match on the contact. Identical names no longer do.

What is left or risky: the real Nairobi load is still unverified (Overpass blocked here; needs jenga-cloud).

## Founder said
nothing
