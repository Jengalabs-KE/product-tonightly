Round: 4
Findings: 0
Blockers: 0
Majors: 0

Scope: the fix3 diff only (`git diff 9013580d ef461ea2` on `oracle/pex20`: the pex_01 migration, 1 line;
`001_coverage_test.sql`, 4 lines; `.handover/pex20-fix3.md`). Round 3's findings 2 and 3 (minor) and 4 (low) were left
on purpose and are not raised again.

Look-for answers:
- 1 Round 3 major 1 is fixed. I checked effective rights on an applied database, not only the grant text.
  All 49 branch migrations were applied in name order on a fresh database. The function
  `private.admin_remove_activity(uuid, text)` has `proacl = {postgres=X/postgres}`: only its owner may run it.
  `has_function_privilege` is false for service_role, anon, authenticated, authenticator, dashboard_user,
  tonightly_discovery and tonightly_warehouse. No role that is not a superuser can run it, by grant or by role membership.
  PUBLIC has no entry. Default privileges: the only function defaults are `postgres` for every schema (PUBLIC revoked
  by b08) and `postgres` in schema `public` (service_role). Neither covers `private`. service_role is a member only of
  tonightly_discovery, which cannot run it either. service_role can run 25 `private.admin_%` functions, and
  `admin_remove_activity` is not one of them. From a real `authenticator` login (as on the hosted stack), service_role
  gets "permission denied for function admin_remove_activity", and `set role postgres` is refused.
- 2 No caller breaks. Every caller is `security definer`, owned by `postgres` and pinned to `search_path=""`:
  `activity_place_removed` (the place trigger), `activity_takedown` (item and venue),
  `activity_remove_by_domain` (it does not call the function, but it was checked), and the console's
  `admin_takedown_act`. `postgres` may run the function. Each path was run as the service key without the grant:
  remove by item, by venue (the B21 place removal, then the trigger, then the loop), by domain, and the console
  `remove` by a curator and by the founder. Each one removed the cards. Nothing in `apps`, `services` or `packages`
  calls the function.
- 3 The new assert is real. On a copy of the database with `grant execute ... to service_role` put back, it fails
  (test 1494 of 1494, the only failure). With a grant to PUBLIC instead, it fails too, as do the older asserts 13 and 1493.
- 4 fix3's pending database tests were run here and pass (below).
- 5 fix3 did not change `apps/admin/test/db/rights.test.ts`, and its allowed list was not widened. It passes:
  100 of 100. With the grant put back on the copy, it fails on exactly `private.admin_remove_activity(uuid,text)`.
  So it still guards this rule.
- Rules: the fix3 commits are by "Jenga Labs", with no AI credit line. The diff names no AI vendor. The only vendor
  word is the assigned work-branch name in the merge subject, as round 3 noted (decision 146: renamed at merge).
  No personal data is in the diff.
- Note (not a finding, outside the diff): the service key keeps its own table rights. It can update
  `public.activities` directly, as it can `places` and `events` under B21. Round 3 judged this fine, and fix3 does
  not change it.

Attacks: 32
Attacks that worked: 0
These were run on scratch only and not committed. Each attack expected a refusal and got one.
- A1 to A7: a direct call to `admin_remove_activity` by service_role, anon, a member, a curator signed in to the app,
  the founder signed in to the app (default-argument form), authenticator, and tonightly_discovery. All gave 42501.
- A8 to A12: the service key tries to get round the rule. It tries to grant itself execute, take ownership, become
  `postgres` (from a real authenticator login), replace the function, and use B21's `admin_remove_listing` on
  activities. All gave 42501.
- A16, A17, A19, A21, A22: the console door. A moderator removes, a non-staff actor removes, and a curator closes a
  legal notice by removal. A signed-in member calls the console action naming the founder, and anon calls hide. All
  were refused, and the cards stayed live.
- A23 to A34: other doors. A member or a curator in the app calls `activity_takedown`. A member calls
  `activity_remove_by_domain`. anon calls recompute. A member or the service key calls `activity_drop_facts`. A member
  or anon updates or hides a card directly. A curator in the app deletes a card's links, and a member hard-deletes a
  card. authenticator and the discovery role call `activity_takedown`. All were refused.
- A35 and A36: a forged item target. SQL text was refused with 22P02. A place's id given as an item was reported as
  not found, and no place changed.
- A37: anon reads a removed card and gets 0 rows.
Six more checks confirmed that the allowed doors still work without the grant: A13 (item), A14 (venue), A15 (domain),
A18 (a curator's console remove), A20 (the founder's remove on a legal notice), and A38 (removing again does no harm).
Attack file: 51 checks, all held.

Tests run on a scratch database: PostgreSQL 16.16 on 127.0.0.1:5183, data in /var/tmp/pgr4. PostGIS 3 and pgTAP came
from Ubuntu packages, and pgvector 0.8.7 from the PostgreSQL apt repository. Stand-ins were made for anon,
authenticated and service_role (BYPASSRLS, NOINHERIT), authenticator, `auth` (uid, role, jwt), `vault` and `realtime`.
The database had `search_path=public,extensions`, and all 49 migrations were applied in name order. Each run was
wrapped in `timeout 900`, and the 15 minutes in all were not used up.
- `pg_prove` on `pex_activities_test.sql`, `001_coverage_test.sql`, `005_purge_drill_test.sql`,
  `010_purge_guard_test.sql`, `011_field_provenance_test.sql`, `012_deletion_test.sql` and `b27_vendor_import_test.sql`:
  "All tests successful. Files=7, Tests=1937". PASS. Round 3 had 1936; the one more is the new assert.
- `pnpm --filter @tonightly/admin test`: 2 files, 22 tests passed. PASS.
- `ADMIN_TEST_DB_URL=<scratch pexr4> pnpm --filter @tonightly/admin test:db`: 4 files, 100 of 100 passed. PASS.
- On a copy with the grant put back: `001_coverage_test.sql` failed 1 of 1494, and `test:db` failed 1 of 100
  (`rights.test.ts`). Both failed as expected, so both tests guard the rule.
- Not run: the full suite, and the Docker `supabase test db` (PostgreSQL 17).

Tests: pass
Verdict: clean
