Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Copied the finished pbp36 build (`ranking.friend_counts` migration, `readFriendCounts`, pgTAP and unit tests) from the earlier branch with `git checkout <ref> -- <paths>`, with this part's own trailer. No code changed.
Re-ran all tests, including the database tests on a local Postgres 16: 1855 checks, 0 failed.
Read the migration once more against the rules ("when in doubt, count less"); nothing needed a fix.

Files changed:
- supabase/migrations/20261208122000_pbp_03_friend_counts.sql (new)
- packages/ranking/src/friendCounts.ts (new)
- packages/ranking/src/index.ts (export block)
- packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql (new, 115 checks)
- packages/ranking/sql-tests/b25_001_rights_test.sql (one line: `friend_counts` in the list of functions the service key may call)
- packages/ranking/test/friend-counts.test.ts (new, 10 tests)
- .handover/pbp36-build2.md

Wiring files touched:
- supabase/migrations/20261208122000_pbp_03_friend_counts.sql (new file, as the brief tags it)
- packages/ranking/src/index.ts (only the export of friendCounts.ts)

Migration version check (current main 16c15746, fetched today): newest on main is `supabase/migrations/20261207120600_pex31_for_you_consent.sql` (`git ls-tree --name-only origin/main supabase/migrations/`, last two lines: `20261207120500_pex_07_consent_switch.sql`, `20261207120600_pex31_for_you_consent.sql`). `20261208122000` is free. No rename.
Source of the copy: `origin/claude/pbp36-build-a1-8n0o56` at 87891e01. Files changed on my branch since the base 3e2236e0 before the copy: none of the six paths, so a plain copy was right.

Tests run and result:
- `pnpm --filter @tonightly/ranking test`: pass. `Test Files  11 passed (11)` / `Tests  202 passed (202)` (first run failed only because `@tonightly/geo` and `@tonightly/fixtures` had no `dist`; after `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/fixtures build` it passed; output is git-ignored)
- `pnpm --filter @tonightly/ranking typecheck`: pass (no output, exit 0)
- `pnpm --filter @tonightly/ranking lint`: pass (no output, exit 0)
- pgTAP on a local Postgres 16 (ran here, not skipped):
  ```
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
  total 328 checks, 0 failed, 0 files with problems
  pass 001_coverage_test.sql: 1480 checks
  pass 012_deletion_test.sql: 47 checks
  total 1527 checks, 0 failed, 0 files with problems
  ```
  Together 328 + 1527 = 1855 checks, 0 failed.
- How the database was built (no repo file changed): `service postgresql start`; `apt-get update` then `apt-get install postgresql-16-postgis-3 postgresql-16-pgvector postgresql-16-pgtap`; pgvector 0.8.7 (`postgresql-16-pgvector_0.8.7-2.pgdg24.04+1`) taken from apt.postgresql.org, unpacked with `dpkg-deb -x`, and its `vector.so` and extension files copied over Ubuntu's 0.6.0 (which lacks `sparsevec`). Stand-in auth, realtime and vault schemas and the three roles as in `packages/ranking/scripts/db-create.sh` (vault is a small stand-in, as `supabase_vault` is not installed); `alter default privileges revoke execute on functions from public`; database search_path set to include `extensions` (for pgTAP); all 59 migrations on main plus mine applied in order, in one transaction per file, to an empty database. Tests ran from scratch copies of the test folders with the shared fixtures file beside them.
- Honest note: my first attempt made `service_role` with `noinherit`, so `b25_001_rights_test.sql` test 5 was red (`norm`, which service_role gets through the discovery writer role, was not reachable). That was my setup (Supabase's service_role inherits). I set `inherit` and re-granted the membership `with inherit true`; the file then passed with 14 checks. Nothing in the repo is at fault.

Self-check against the brief:
- Consent off, never answered or withdrawn: no row. pgTAP checks 1 to 5 in pbp36_001 (no answer: none; no: none; yes: counts; later no: none; later yes: counts) plus signed out, null or non-array list. Ran, all ok.
- Going follows `plans`, saved follows `visits` (everyone, friends one way both directions, friends both ways, only_me, no profile row): pgTAP cases for each, and each setting does not leak into the other. Ran, all ok.
- Blocked pair (both directions), suspended, deletion-pending, deleted_at set, guest, the viewer: never counted. pgTAP section 4. Ran, all ok.
- Under 2 gives nothing, going and saved separately (one friend: no row; `0/2`; `2/0`; `2/2`): pgTAP section 5. Ran, all ok.
- One friend counts once per item (same friend in two Plans for the same place: `2/0`, not 3): pgTAP. Ran, all ok.
- A save inside a collection is not an item save; past event or past Plan is not going (boundary tests at 03:00 and 07:00 city time): pgTAP. Ran, all ok.
- Counts only: result type is `TABLE(kind text, id uuid, going integer, saved integer)` (checked with `pg_get_function_result` in pgTAP); `friend-counts.test.ts` rebuilds each row field by field and drops extra keys. 202 unit tests ok.
- Deleting a friend's account removes their part (`3/3`, `2/2`, then none): pgTAP. Ran, all ok.
- anon and authenticated cannot execute: pgTAP `has_function_privilege` false for anon, authenticated and PUBLIC, true for service_role; a real call as anon and authenticated gives 42501; `b25_001_rights_test.sql` checks 5 to 7 (14 checks ok).
- Fixtures hold no real people: ids `00000000-0000-4000-9360-...`, names `Test A` and so on, emails `...@example.test`, made-up city. I searched both new test files for email addresses and Kenyan phone patterns: the only hit is the reserved `@example.test` domain (line 57). Not a line-by-line read; a review round should still look.
- Migration version free on current main: shown above.
- This hand-over says `Status: finished` and is pushed.

Known limits (carried from the earlier hand-over):
- The floor is 2. Doc 20 shows `friends.going` from 1; the plan row says under 2 gives nothing. I kept the stricter, 2, as the brief says. It is a constant in the function, not a setting, so a setting cannot weaken it.
- Sensitive venues are handled where the reason sentence is built (pex34), not here.
- Saves have no sharing setting of their own; as doc 21 open point 2 says, a friend's saves count when their `visits` setting allows the viewer.
- Deviation for "going" (on purpose): not only a `plan_results` row. The Plan must be locked, booking or booked, and `plans.decided_pitch_id` must be that same active pitch. The API reopens a Plan and swaps a pick and leaves the old `plan_results` row behind, so a result alone can name a place the group no longer chose. A fixture with only a `plan_results` row does not count.
- Also not counted (count less): party plans, guest accounts, members not `in` or not approved, pitches that are not active, places and events that are not live, events other than scheduled or sold out.
- A Plan with a place pitch and neither an agreed window nor a date does not count. With no city on the Plan, its event or its place, the date rule uses UTC.
- A friend's trust score and their own personalisation consent are not used (their sharing setting governs them).
- The vitest database suite (`test:db`) was not run; the brief did not ask for it. The migration has only touched my local scratch database.

What is left or risky:
- Nothing calls `readFriendCounts` yet. The API or Explore route needs to call it with the service key and the signed-in person's id (an `apps/` change, off limits here); then pex34 builds the `friends.going` / `friends.saved` words from it.
- `STATUS.md` is not updated (off limits for this part).
- Found, not changed (not my files): `ranking.trending_inputs` (20261206160100_pltrend_03) counts RSVPs from any `plan_results` row, including one left behind by a reopen or swap. Fix, in a new migration: in the `rsvp` branch also `join public.plans p on p.id = r.plan_id and p.decided_pitch_id = r.winning_pitch_id and p.status in ('locked','booking','booked')`.
- High risk (privacy): a review round is worth it before this reaches `main`.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
