# Review pbp41b, round 3: the main-merge conflict resolution

Reviewer: a fresh session (Opus 5.5, effort high) that did not write this code.
Scope: the resolution of `supabase/tests/001_coverage_test.sql` only (merge 44ae7e3d, parents fc28d986 task side and
69504b0e main; resolution f2786a2a; branch head e6a40084).

Status of this file: draft, pgTAP run still to try. Final lines below are updated at the end.

Round: 3
Findings: 0
Blockers: 0
Majors: 0
Tests: pending
Verdict: clean (pending tests)

## What was checked

1. `git diff 44ae7e3d f2786a2a -- . ':!.handover'`: one file, 1 line in and 5 out. The `<<<<<<< HEAD`, `=======`
   and `>>>>>>>` lines are gone, and the HEAD copy of the list's last line is folded into main's two-line ending.
2. `git diff fc28d986 f2786a2a -- 001_coverage_test.sql` (what the result adds on top of the task side): exactly
   main's additions and nothing else. `activities` in `anon_readable`; `activity_has_source` in the function list;
   the three activity fixture inserts; the three activity tables in the "fixture has rows" list; the five pex20
   checks (activity tables listed, `ranking.activity_docs` RLS on and closed, takedown functions service-only,
   `admin_remove_activity` callable by no role).
3. `git diff 69504b0e f2786a2a -- 001_coverage_test.sql` (what the result adds on top of main): exactly the task
   side's additions and nothing else. `good_for_tags` and `good_for_levels` in `anon_readable`;
   `good_for_evidence` and `good_for_samples` in the service-only list; the `good_for_reports` fixture insert;
   `good_for_reports` in the "fixture has rows" list.
4. Each addition appears once. The `unnest(array[...])` list has balanced brackets and commas, ends `]) as name;`.
   `finish()` and `rollback` stay at the end, after the pex20 checks. The file uses `no_plan()`, so the added checks
   need no count change.
5. Marker grep on the branch head (`git grep -n -E "^(<<<<<<<|=======|>>>>>>>|\|\|\|\|\|\|\|)( |$)" e6a40084`):
   prints nothing.
6. Lists against both sides' migrations:
   - `20261208123000_pbp41b_01_good_for.sql`: `good_for_tags` select to anon and authenticated; `good_for_levels`
     named columns to anon and authenticated (counts as anon-readable); `good_for_reports` select to authenticated
     only (so not anon-readable, not service-only, and its fixture row backs the stranger check);
     `good_for_evidence` and `good_for_samples` service_role only (service-only list). Every good-for function is
     revoked from the app roles, so the authenticated function list needs no good-for entry.
   - `20261207121100_pex_01_activities.sql`: `activities` select to anon and authenticated (anon-readable);
     `activity_field_values` and `activity_sources` select to authenticated with a staff-only policy (neither list,
     stranger check gives 0); `activity_has_source` execute to anon and authenticated (in the function list).
     The other new functions get no app-role grant, and `b08_01` revokes execute from public by default.
   - `pladm2_01_claim_audit_read.sql` adds a policy only; `pex_25_city_pack.sql` grants its function to service_role
     only; `pbp32_trending_feed_tracking.sql` replaces `private.tracking_plan()` and `tracked_screens()` only
     (no grant change; the task side does not touch the tracking plan, so the later task migration does not undo it).
   - Every table in the "fixture has rows" list has an insert above line 211: `good_for_reports` at line 183, the
     activity rows at lines 186 to 193.
7. Rules: no conflict marker, no secrets or real people's data (fixture values are test hashes and example.com
   links), no change to `main`, no vendor name in the resolved file or the resolution commit message.
