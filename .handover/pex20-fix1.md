Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 3 majors of review round 1 in the pex_01 migration (edited in place, no new migration): purge and pause now hide a card that lost its title, kind, area or point; a domain removal is recorded in `source_optouts`, pauses the domain's sources and refuses new links; `admin_takedown_act` and `admin_takedown_targets` now take thing-to-do targets and call `activity_remove_by_domain`.
Files changed: supabase/migrations/20261206121300_pex_01_activities.sql, supabase/tests/pex_activities_test.sql, .handover/pex20-fix1.md
Wiring files touched: none
Tests run and result: local PostgreSQL 16 + PostGIS 3.4 + pgvector 0.8.0 (built from source, the apt one is 0.6 and has no sparsevec) + pgTAP, hand-made stand-ins for anon, authenticated, service_role, auth, vault, realtime, storage; all 49 migrations applied in name order.
- `pg_prove pex_activities_test.sql 001_coverage_test.sql 005_purge_drill_test.sql 010_purge_guard_test.sql`: pass. "All tests successful. Files=4, Tests=1770, Result: PASS" (pex_activities_test.sql alone: 180 tests, was 111).
- New tests against the OLD migration (fix removed): `pex_activities_test.sql` Tests=180, Failed: 39. With the fix: 0 failed.
- All 24 files in supabase/tests: 23 pass; 015_b09_api_test.sql fails 2 tests (auth.users has no `instance_id` and `realtime.messages` no `inserted_at` in my stand-ins). Not related to this change; not run against the Docker stack.
- Only 005_purge_drill_test.sql and pex_activities_test.sql call `admin_takedown_act` or `optout_violations` (git grep); 005 passes unchanged.
Findings:
1. fixed. A purge or a pause of the source that gave title, kind, area or point hides the card (`review_reason` `source_purged`; a pause alone gives a new value `source_paused`, added to the check, and unpausing shows the card again). Tests: section 13 (title and point, kind only, area only, pause, unpause, and a control where a second source keeps the title).
2. fixed. `activity_remove_by_domain` writes the domain to `source_optouts` (through B21's `admin_add_optout`, so `discovery_optouts` too), pauses the sources on it, and a new trigger refuses `activity_sources` links on that domain or a subdomain in any letter case (55000). `optout_violations()` now counts live activity links. Tests: section 14.
3. fixed. `admin_takedown_targets` and `admin_takedown_act` redefined in the pex_01 migration (same signatures and grants): activities can be a target, hidden (`takedown`), removed (`admin_remove_activity`), shown again on reject or correct; a domain request (string targets, remove) and a domain opt-out call `activity_remove_by_domain`. Tests: section 15, through `admin_takedown_act` (curator hides and removes, moderator refused, curator refused on a domain request, founder allowed, place path unchanged, other table still refused).
Self-check against the brief:
- Purge of the source that gave title and point: hidden, `source_purged`, anon reads nothing, no document holds the words: tests 116-120.
- Kind only or area only: hidden, no document: tests 122-128.
- Pause of the title source stops the title being served: tests 129-135.
- After a domain removal a link on the domain or subdomain in any case is refused, sources paused, unrelated domain accepted: section 14 tests.
- `optout_violations()` counts an activity link: section 14 (1 before, 0 after removal).
- Through `admin_takedown_act`: section 15.
- Coverage and purge tests pass: pg_prove output above.
Known limits:
- Hide on a domain request (action `hide`) only hides the object targets; links on the domain are removed on `remove` or on a domain opt-out.
- A domain opt-out with a public suffix (finding 8, minor, not this part) still removes broadly; a trailing dot in a host still passes the new link check (minor 8).
- Unpausing shows a card again that was hidden by a pause even if a second paused source also gave its title (the title column then holds the older value until that source is back). Rare.
- A purge report's `activities_hidden` now counts cards hidden with the purge's reason, which includes ones hidden earlier by the same reason.
- The migrations were applied in name order only; I did not run the "applied last" case or the Docker `supabase test db`.
What is left or risky:
- Checked with `git grep` on `origin/main` and this branch: only B21 (20261202170000) defines `admin_takedown_act` and `admin_takedown_targets`; only B08 (20261130100800) defined `optout_violations`. No later migration redefines them. This migration sorts before newer ones; if any later one redefines these, it would overwrite this fix.
- API route / admin console: no file change needed for staff; the console must send `{table: "activities", id}` targets and may now show them. Name for the console owner: allow `activities` in the target picker.
- DB tests on the Docker stack (PostgreSQL 17) pending on the server: `supabase test db`.

## Founder said
nothing
