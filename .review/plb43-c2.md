Check: 2
Fixed: 2
Still open: 0
Tests: pass

Targeted check of fixz (`git diff 96e04804 81fbee9c -- services/ingest`, merged at 81fbee9c on oracle/plb43) against the two majors `.review/plb43-c1.md` left open. Reviewer: a fresh session, Opus 5.5, effort high. Report only; nothing was fixed. Verdicts come from my own probes on a real database (the shared Supabase image, own database `tonightly_plb43_chk4`), not from the fixer's hand-over.

Major 2 (chain branches merge on a shared website without matching names): **Fixed.** `match.py:232` now needs a spelling-variant name (`NAME_CONTACT 0.85 <= score < 0.92`) before a contact may join two records, and `osm.py:515-516` counts contacts over every place in the box and every OSM venue in the extract. `p_major_single_run`: run 1 `{'unsure': 1}` (KFC / KFC Sarit Centre, 220 m, score 0.8, contact True, `weak_match`), no OSM traces on Sarit, no link; run 2 `{'waiting': 1}`, one entry. `p_major_rerun`: run 1 `{'matched': 1}` (KFC to KFC), run 2 `{'new': 1, 'refreshed': 1}`, nothing on Sarit. Control (one first run) `{'matched': 1, 'new': 1}`. Over three runs with a spelling-variant name and the phone written four ways (`p_rerun_three_runs_variant_name`): run 3 `{'unsure': 1, 'refreshed': 1}`, contact False, nothing on the second branch. Hidden (merged) places still count (`p_hidden_place_counts`: `{'unsure': 1}`). Gaps that remain are edge cases, listed below as minors 2 to 6.

Major A (unsure match to a removed or held place is pinned for good): **Fixed in the loader.** `match.py:312-316` never puts an unsure pair in `skipped`; `osm.py:544-556` writes a review entry with `match_id` null and `possible_place.removed_or_held: true`, and pins nothing. `p_swallow_same_name_branch`: run 1 `{'unsure': 1}` (421 m, score 1.0, `weak_match_blocked`), link None; runs 2 and 3 `{'waiting': 1}`, link None, one entry only. `p_swallow_suffix_branch_then_hold_lifted`: held run `{'unsure': 1}`, link None; after the takedown is rejected `{'waiting': 1}`, link None, OSM traces on "Chicken Inn" `(0, 0)`, one entry. `p_unsure_to_removed`: `{'unsure': 1}` (165 m), link None. All five expected results in the brief match. But the review entry this fix creates is unsafe on the review screen: see new finding 1 (major).

## The blocker stays fixed

A "match" grade twin of a removed or held place is never new. `p_blocker_match_grade_twins`: a removed "Probe Rooftop Bar" and a held "Probe Dance Club", OSM twins 10 m off: run 1 `{'skipped_removed': 2}`; run 2 with a third OSM ID 40 m off `{'skipped_removed': 3}`; all three IDs pinned to their blocked rows; no new row; OSM traces `(0, 0)` on both. The three tests pass: `test_osm_load.py::test_removed_overture_place_is_not_resurrected_by_first_osm_run` PASSED, `::test_removed_osm_place_is_not_resurrected_under_a_new_osm_id` PASSED, `::test_osm_twin_of_a_held_place_adds_nothing` PASSED (and `test_match.py::test_twin_of_a_removed_place_is_skipped_not_new` PASSED).

## The two renamed tests (look-for 5)

No real coverage was lost. `test_shared_phone_confirms_a_looser_name` and `test_unique_contact_still_proves_the_same_venue` used branch-suffix names ("Fixture Rooftop Lounge Westlands" / "Fixture Rooftop", "Fixture Roof" / "Fixture Roof Terrace"), which the founder's rule now forbids. They now use spelling variants at the same distances (120 m, 200 m) and the same phone written two ways, so they still prove that a unique contact joins a looser name. The first one also gained a check that the name alone goes to review. The old behaviour (suffix names refused) is covered by the new `test_shared_site_does_not_merge_a_branch_suffix_name` (0.80 at 220 m and 111 m).

## Other checks

- `match_id` null: every reader in `services/ingest` handles `pair.other` None or a null `match_id` (`osm.py:545-555`, `cli.py:64`); nothing in `services/ingest` reads `candidates.match_id`.
- A hold that starts between runs (`p_hold_starts_between_runs`): the entry from run 1 keeps `match_id` set to the now-held place; `admin_merge_candidate` refuses a held target, so that is safe.
- Fixture counts unchanged: `test_osm_joins_overture_one_record_per_venue` passes (7 loaded, 3 matched, 2 new, 2 unsure).
- No personal data or secrets in the diff (made-up names and phone numbers only). The diff touches only `services/ingest` and `.handover/plb43-fixz.md`; `main` is not changed.

## New findings

1. [major] apps/admin/src/components/QueueBench.tsx:296 and supabase/migrations/20261202170000_b21_01_admin_actions.sql:349 — a review entry for an unsure twin of a removed or held place looks like a plain new venue, and one "publish" brings the place back. The screen shows "Possible duplicate" only when `match_id` is set; fixz sets it null for these entries, and nothing outside `services/ingest` reads `possible_place` or `removed_or_held` (no allowed queue reason code fits either). `admin_publish_candidate` checks only `fields.place_id`, so it inserts a new live place. Probe `p_publish_blocked_entry` (publishing as a reviewer would): a new live "Java House" 164 m from the removed "Java House"; a live "Chicken Inn Yaya Centre" while "Chicken Inn" is under an open takedown. When the entry is the true twin (the 165 m case the blocker fix used to skip), the founder's rule "a removed venue must never come back as a new live place" is got round in normal use, with no warning to the reviewer. Suggested fix: show `possible_place` on the queue screen with "removed or under a takedown" in plain words, and make `admin_publish_candidate` refuse a place candidate whose `evidence.possible_place.removed_or_held` is true unless the reviewer confirms it is a different venue (a reason they type). Both are outside `services/ingest`, so this needs its own small part. **This is a major left open: it goes to Nilay (decision 144).**
2. [minor] services/ingest/tonightly_ingest/match.py:184-191 — the website key keeps the path, so one chain site written two ways counts as two unique sites. Probe `p_site_in_two_forms`: Overture branches with `https://probechicken.co.ke/westlands` and `http://www.probechicken.co.ke/`, OSM "Probe Fryd Chikn" with `probechicken.co.ke` 200 m away: `{'matched': 1}`, contact True. Needs a spelling-variant name within 250 m. Suggested fix: key a website on its host only.
3. [minor] services/ingest/tonightly_ingest/osm.py:350-361 — the place side is counted from the shown phone and website only. A chain number held by another branch only as a stored, non-shown source value is not counted, so the contact looks unique. Probe `p_non_shown_source_value`: `{'matched': 1}`, contact True. The fixer's hand-over says this "errs on the safe side"; it errs the other way (fewer holders counted, more joins). Suggested fix: count the phone and website values of every source in `place_field_values`, not only the shown ones.
4. [minor] services/ingest/tonightly_ingest/match.py:33 — a numbered branch still counts as a spelling variant: "Java House" / "Java House 2" scores 0.909, and with a phone held once on each side 240 m apart it is `{'matched': 1}` (probe `p_numbered_branch_unique_phone`). The fixer names it as a known limit. A unique shared phone is strong proof, so this needs sparse data to go wrong. Suggested fix: when two names differ only by a number or a single short word, cap the score below `NAME_CONTACT`; or Nilay accepts it.
5. [minor] services/ingest/tonightly_ingest/match.py:229 (not new; the round 1 rule) — a near name within 60 m joins with no contact: "Probe Caffe" / "Probe Caffe Market" 40 m apart, score 0.80, `{'matched': 1}` (probe `p_two_concepts_one_mall`); the same for "KFC" / "KFC Sarit Centre" at 50 m. The founder's rule as written covers merges on a shared contact, so this is outside it; but two concepts of one brand in one mall (a café and its market or express outlet) become one record. Suggested fix: Nilay decides; if "names match" should hold for every merge, require `NAME_CONTACT` here too.
6. [minor] services/ingest/tonightly_ingest/osm.py:361 — contacts are counted inside the area box only. A branch 2 km outside the Nairobi box is not counted, so a spelling-variant twin inside joins on the chain phone (probe `p_branch_far_outside_box`: `{'matched': 1}`; 100 m outside is still counted because the geography box is a little wider). Known limit in the hand-over. Suggested fix: count over a box widened by a few km.
7. [minor] services/ingest/tonightly_ingest/match.py:312-316 — only the best unsure target is kept. A removed "Probe Nyama" 300 m away outranks a live "Probe Nyama" 400 m away, so the entry names only the removed place and has `match_id` null; the live place is never offered (probe `p_blocked_unsure_outranks_live_unsure`). Suggested fix: when the best unsure target is blocked, put the best live unsure target in `match_id` and name both.
8. [minor] services/ingest/tonightly_ingest/osm.py:487-492 — an entry made while a place was held is never refreshed. After the takedown on "Chicken Inn" is rejected, the "Chicken Inn Yaya Centre" entry stays `waiting` with `match_id` null and `removed_or_held: true`, so the reviewer sees no duplicate and cannot merge from the screen; publishing makes a second place. Suggested fix: on a rerun, set `match_id` on waiting entries whose blocked place is no longer blocked.

## Tests run

Database: `TEST_DB_NAME=tonightly_plb43_chk4 bash apps/api/scripts/test-db.sh`
```
Built tonightly_plb43_chk4 from 43 migrations.
```

`INGEST_DATABASE_URL=postgresql://postgres:postgres@supabase_db_tonightly:5432/tonightly_plb43_chk4 timeout 900 bash services/ingest/bin/run.sh --pytest -rs`: pass, none skipped
```
........................................................................ [ 93%]
.....                                                                    [100%]
77 passed in 4.33s
```
The same with `-vv` on `tests/test_osm_load.py tests/test_match.py`: 40 passed, every test named PASSED, none skipped.

`timeout 900 bash services/ingest/bin/run.sh --lint`: pass
```
All checks passed!
```

No CI and no GitHub Actions were run. My database was dropped at the end.

## Probe output

A scratch script (not committed) in the `tonightly-ingest:dev` image against my own database, one rolled-back transaction per probe, made-up places only, no network.
```
=== p_major_single_run
run 1: {'unsure': 1} | unsure: [('node/8001', 'KFC Sarit Centre', 220, 0.8, True, 'weak_match')] | matched: []
traces on Sarit: (0, 0) | link: None
run 2: {'waiting': 1} | entries: [(True, 'KFC Sarit Centre', 'false', 'weak_match', 'open')]

=== p_major_rerun
run 1: {'matched': 1} | matched: [('node/8002', 'KFC', 'KFC', 0, False)]
run 2: {'new': 1, 'refreshed': 1} | matched: [] | new: ['node/8003']
traces on Sarit: (0, 0)

=== p_major_rerun_control
one run: {'matched': 1, 'new': 1} | matched: [('node/8002', 'KFC', 'KFC', 0, False)]

=== p_rerun_three_runs_variant_name
runs: {'matched': 1} {'refreshed': 1} {'unsure': 1, 'refreshed': 1} | matched: [] | unsure: [('node/8102', 'Probe Fried Chicken', 200, 0.857, False, 'weak_match')]
traces on f2: (0, 0)

=== p_rerun_first_osm_dropped_from_extract
runs: {'matched': 1} {'unsure': 1} | matched: [] | unsure: [('node/8102', 'Probe Fried Chicken', 200, 0.857, False, 'weak_match')]

=== p_branch_outside_box
both in Overture, one outside box: {'unsure': 1} | matched: [] | unsure: [('node/8102', 'Probe Fried Chicken', 200, 0.857, False, 'weak_match')]

=== p_branch_far_outside_box
other branch 2 km outside box: {'matched': 1} | matched: [('node/8102', 'Probe Fryd Chikn', 'Probe Fried Chicken', 200, True)] | unsure: []

=== p_site_in_two_forms
site in two forms: {'matched': 1} | matched: [('node/8102', 'Probe Fryd Chikn', 'Probe Fried Chicken', 200, True)]

=== p_numbered_branch_unique_phone
score Java House / Java House 2: 0.909
score Java House Westlands / Java House Westgate: 0.821
Java House 2 at 240 m, phone unique: {'matched': 1} | matched: [('node/8201', 'Java House 2', 'Java House', 240, True)]

=== p_westlands_westgate
Westlands/Westgate 230 m, site unique: {'unsure': 1} | matched: [] | unsure: [('node/8202', 'Java House Westgate', 230, 0.821, True, 'weak_match')]

=== p_near_name_60m_no_contact
KFC / KFC Sarit Centre 50 m, no contact: {'matched': 1} | matched: [('node/8004', 'KFC', 'KFC Sarit Centre', 50, False)]

=== p_two_concepts_one_mall
score: 0.8
Probe Caffe / Probe Caffe Market 40 m: {'matched': 1} | matched: [('node/8301', 'Probe Caffe', 'Probe Caffe Market', 40, False)]

=== p_hidden_place_counts
other branch hidden: {'unsure': 1} | matched: []

=== p_non_shown_source_value
f1 shown phone: +254 799 999 999 | f1 stored phone values: ['+254 700 111 222']
phone held only by a non-shown value on f1: {'matched': 1} | matched: [('node/8102', 'Probe Fryd Chikn', 'Probe Fried Chicken', 200, True)]

=== p_swallow_same_name_branch
run 1: {'unsure': 1} | unsure: [('node/7002', 'Java House', 421, 1.0, False, 'weak_match_blocked')] | link: None
run 2: {'waiting': 1} | run 3: {'waiting': 1} | link: None | entries: [(False, 'Java House', 'true', 'weak_match_blocked', 'open')]

=== p_swallow_suffix_branch_then_hold_lifted
held run: {'unsure': 1} | unsure: [('node/7003', 'Chicken Inn', 180, 0.8, False, 'weak_match_blocked')] | link: None
after rejection: {'waiting': 1} | link: None | traces on Chicken Inn: (0, 0) | entries: [(False, 'Chicken Inn', 'true', 'weak_match_blocked', 'open')]

=== p_unsure_to_removed
run: {'unsure': 1} | unsure: [('node/7001', 'Probe Grill', 165, 1.0, False, 'weak_match_blocked')] | link: None

=== p_hold_starts_between_runs
run 1 (live): {'unsure': 1} | run 2 (held): {'waiting': 1} | entries: [(True, 'Probe Shisha', 'false', 'weak_match', 'open')]

=== p_blocked_unsure_outranks_live_unsure
run: {'unsure': 1} | unsure: [('node/7005', 'Probe Nyama', 300, 1.0, False, 'weak_match_blocked')] | entries: [(False, 'Probe Nyama', 'true', 'weak_match_blocked', 'open')]

=== p_publish_blocked_entry
node/7002 published: {'id': '1f378d26-68da-46d7-aca5-8ad4d4398fb1', 'table': 'places'}
node/7003 published: {'id': '8da458a6-f65e-4a89-b264-a8f909481de2', 'table': 'places'}
Java House rows (name, status, metres from the removed one): [('Java House', 'live', 164.0), ('Java House', 'removed', 0.0)]
Chicken Inn rows (name, status, held): [('Chicken Inn', 'live', True), ('Chicken Inn Yaya Centre', 'live', False)]

=== p_blocker_match_grade_twins
run 1: {'skipped_removed': 2} | run 2 (+ new ID 40 m): {'skipped_removed': 3}
links: ('Probe Rooftop Bar', 'removed') ('Probe Dance Club', 'live') ('Probe Rooftop Bar', 'removed')
rows: [('Probe Dance Club', 'live'), ('Probe Rooftop Bar', 'removed')] | traces removed/held: (0, 0) (0, 0)
```
(In `p_blocker_match_grade_twins` "Probe Dance Club" shows `live` because it is held by an open takedown, not removed.)

## Verdict

Both majors from check 1 are fixed in `services/ingest`, on a real database. The blocker stays fixed. The fix brings one new major outside `services/ingest`: the review entry it creates for an unsure twin of a removed or held place gives the reviewer no warning, and publishing it brings the place back. That major is open and goes to Nilay (decision 144). Seven minors, none of them a wrong result in the common case.
