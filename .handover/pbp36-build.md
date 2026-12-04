Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Added `ranking.friend_counts(viewer, items, as_of)`: friends going and saved per item, counts only, behind the viewer's consent and each friend's own sharing setting, service key only.
Added `readFriendCounts` (thin typed call, no query when signed out or the list is empty), exported from the package index.
Proved every rule with pgTAP on a real local Postgres 16 (115 new checks, invented people only).

Files changed:
- supabase/migrations/20261208122000_pbp_03_friend_counts.sql (new)
- packages/ranking/src/friendCounts.ts (new)
- packages/ranking/src/index.ts (export block added)
- packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql (new, 115 checks)
- packages/ranking/sql-tests/b25_001_rights_test.sql (one line: `friend_counts` added to the list of functions the service key may call; that test checks the list exactly)
- packages/ranking/test/friend-counts.test.ts (new, 10 tests of the thin call with a fake database; they do not prove the rules, the pgTAP does)
- .handover/pbp36-build.md

Wiring files touched:
- supabase/migrations/20261208122000_pbp_03_friend_counts.sql (new file, as the brief tags it)
- packages/ranking/src/index.ts (only the export of friendCounts.ts)

Tests run and result:
- `pnpm --filter @tonightly/ranking test`: pass. `Test Files  11 passed (11)` / `Tests  202 passed (202)`
- `pnpm --filter @tonightly/ranking typecheck`: pass (no output, exit 0)
- `pnpm --filter @tonightly/ranking lint`: pass (no output, exit 0)
- pgTAP on my local database (how it was built is below):
  ```
  pass 001_coverage_test.sql: 1480 checks
  pass 012_deletion_test.sql: 47 checks
  pass b25_001_rights_test.sql: 14 checks
  pass b25_002_privacy_test.sql: 9 checks
  pass b25_003_docs_test.sql: 36 checks
  pass b25_004_purge_lock_test.sql: 2 checks
  pass b46_001_buzz_test.sql: 42 checks
  pass b46_002_buzz_hourly_test.sql: 27 checks
  pass pbp36_001_friend_counts_test.sql: 115 checks
  pass pltrend_001_trending_test.sql: 56 checks
  pass pltrend_002_schedule_test.sql: 8 checks
  pass pltrend_003_people_rsvp_test.sql: 19 checks
  total 1855 checks, 0 failed, 0 files with problems
  ```
- How the database was built (nothing in the repo changed for it): `service postgresql start` (Postgres 16 from Ubuntu); `apt-get install postgresql-16-postgis-3 postgresql-16-pgvector postgresql-16-pgtap`. Ubuntu's pgvector 0.6.0 has no `sparsevec` and no `hnsw.iterative_scan`, which migration b25 needs, and GitHub is outside this session's scope, so I unpacked the free pgvector 0.8.7 package for PG 16 from apt.postgresql.org and copied its `vector.so` and extension files over (not installed with dpkg, which refuses). Stand-in auth, realtime and vault schemas, and the three roles, as in `packages/ranking/scripts/db-create.sh`, except a small vault stand-in because `supabase_vault` is not installed. Then `alter default privileges revoke execute on functions from public` so new functions are not callable by everyone, as on Supabase. All 58 existing migrations were applied from a scratch copy outside the repo, then mine from the repo. The tests ran from a scratch folder with the shared fixtures copied in, a local stand-in for `run-sql-tests.sh` (which needs Docker).
- Honest note: my first scratch database lacked that default-privileges line. There, three checks were red on the unchanged base (before my migration): `001_coverage_test.sql` test 13 and `b25_001_rights_test.sql` tests 6 and 14 ("the app roles can call ..."), because plain Postgres lets PUBLIC execute new functions. Rebuilt with the line, the same two files were green on the unchanged base (1480 and 14 checks), and stay green with my migration. They are an artefact of my first setup, not of the repo.
- `@tonightly/geo` and `@tonightly/fixtures` had no `dist`, so vitest and tsc could not resolve them; I ran `pnpm --filter ... build` for both (output is git-ignored; `git status` shows only my files).

Self-check against the brief:
- Consent off, never answered, after a withdrawal: no row. pgTAP checks 1 to 5 (no answer: none; no: none; yes: `0/2`; later no: none; later yes: `0/2`). Also signed out, null or non-array list, suspended or deletion-pending viewer, a viewer with no friends. The consent order is the existing `private.personalisation_on` (latest answer, none is no); to give each answer its own time in one transaction the test switches off the `consents_times` trigger inside its own rolled-back transaction.
- Going follows `plans`, saved follows `visits`: pgTAP for everyone, friends mutual, friends one way (both directions), only_me, no profile row, each for going and for saved; and each setting does not leak into the other. A setting value we do not know cannot be stored (`user_profiles_privacy_shape` check, tested), so the function's "not sharing" branch for it cannot be reached by data.
- Blocked pair (either direction), suspended, deletion-pending, deleted_at set, guest account, the viewer themself: never counted. pgTAP section 4 (the viewer saved and is in the Plan with one friend: still under the floor; with a second friend it is 2, not 3).
- Under 2 gives nothing, going and saved separately: pgTAP section 5 (one friend: no row; `0/2`; `2/0`; `2/2`).
- One friend once per item: two decided Plans for the same place, one friend in both: counts once (`2/0`, not 3).
- A save inside a collection is not an item save: two friends saved a list that holds the place: no row; saving the place itself (in a folder) counts. A past event or past Plan is not going: events by `ends_at` or 6 h after the start; Plans by agreed window or the date until 06:00 next morning in the Plan's city time (boundary tests at 03:00 and 07:00); cancelled events, a Plan with no date and no window, and a hidden item are not counted.
- Counts only: the result is `TABLE(kind text, id uuid, going integer, saved integer)` (checked with `pg_get_function_result`), a row has exactly four keys, no returned id is a person id, no new table. The TypeScript rebuilds each row field by field, drops rows not asked about, and re-applies the floor.
- Deleting a friend's account removes their part: `delete from public.users` for two friends: `3/3`, `2/2`, then none; their saves and plan memberships are gone with them (cascade). The nightly deletion path (`status = deletion_pending`, `deleted_at` set) also stops counting at once.
- anon and authenticated cannot execute it: `has_function_privilege` false for anon, authenticated and PUBLIC, true for service_role; a real call as each role gives 42501 for anon and authenticated, and works as service_role. It is `security definer` with `search_path=""`.
- Fixtures hold no real people: ids are `00000000-0000-4000-9360-...`, names `Test A` ... , emails `...@example.test`, a made-up city. Check in review.
- Hand-over says `Status: finished` and is pushed.

Known limits:
- The floor is 2. Doc 20 shows `friends.going` from 1; the plan row says fewer than 2 gives nothing. I used the stricter, 2, as the brief says. It is a constant in the function, not an app_config setting, so a setting cannot weaken it.
- Sensitive venues are handled where the reason sentence is built (pex34), not here.
- Saves have no sharing setting of their own; as doc 21 open point 2 says, a friend's saves count when their `visits` setting allows the viewer.
- Deviation from "as in trending_inputs" for going, on purpose: I join `plan_results.winning_pitch_id` to `pitches` as the brief says, but also require the Plan to be locked, booking or booked and `plans.decided_pitch_id` to be that same active pitch. The API reopens a Plan (`votes/routes.ts` reopenPlan sets voting and clears `decided_pitch_id`) and swaps the pick (`picked_other`) and leaves the old `plan_results` row behind, so a result alone can name a place the group no longer chose. A fixture with only a `plan_results` row (no `decided_pitch_id`) does not count.
- Also not counted (count less): party plans (`kind = 'party'`), guest accounts, members not `in` or not approved, pitches that are not active, places and events that are not live, events other than scheduled or sold out.
- A Plan with a place pitch and neither an agreed window nor a date does not count (nothing says it is not past). With no city on the Plan, its event or its place, the date rule uses UTC.
- A friend's trust score is not used (the viewer chose to follow them); a friend's own personalisation consent is not used (their sharing setting governs them).
- The vitest database suite (`test:db`) was not run; the brief did not ask for it.

What is left or risky:
- Nothing calls `readFriendCounts` yet. The API or Explore route needs to call it with the service key and the signed-in person's id (an `apps/` change, off limits here), then pex34 builds `friends.going` / `friends.saved` words from it.
- `STATUS.md` is not updated (off limits for this part).
- Found, not changed (not my files): `ranking.trending_inputs` (20261206160100_pltrend_03) counts RSVPs from any `plan_results` row, including one left behind by a reopen or swap. Exact fix, in a new migration: in the `rsvp` branch also `join public.plans p on p.id = r.plan_id and p.decided_pitch_id = r.winning_pitch_id and p.status in ('locked','booking','booked')`.
- High risk (privacy): a review round is worth it. The migration has not touched any real database, only my scratch copy.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
