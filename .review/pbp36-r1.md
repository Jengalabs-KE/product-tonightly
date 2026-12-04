# Review pbp36, round 1

Branch reviewed: `oracle/pbp36` at 943c1245, against `origin/main`. The brief named main 72f60f05; main has since moved to 2892e54. The diff is the same: `git diff origin/main...origin/oracle/pbp36`, 7 files.
Reviewer: opus (Opus 5.5), effort high. A fresh session; I did not write this code.

Round: 1
Findings: 9
Blockers: 0
Majors: 1

1. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:24-25,124-132 Normal use gets round the floor of 2, so the viewer learns one named friend's private save or Plan. I ran these on a real database (attacks 1 to 3 below). (a) Unfollow or block one friend, then ask again. A row that read `0/2` disappears after the viewer unfollows A, so A saved it. A row that read `2/0` disappears after the viewer blocks A, so A is going. The branch's own test shows the same thing: `0/3` becomes `0/2` when the viewer unfollows A (sql-tests/pbp36_001 lines 136-137). (b) A second account the viewer controls (a "sock", `visits` = everyone) saves 500 places. The viewer follows only A and the sock. Then every `saved 2` row is exactly one of A's saves: I recovered all 4 of A's saves out of 500 in one call. (c) If a viewer's only sharing friends are A and B, one `0/2` row says that both of them saved it. Nowhere else does the viewer see these facts. Saves are visible only to their owner (`saves_own` policy, 20261130100600 line 321). No other function reads the `plans` setting, so a friend's Plans are seen only by that Plan's members. By default (`friends`), every save of every mutual friend is counted, though no one chose to share a save. The plan row says "never a name unless that friend allows it", and doc 20 line 311 asks for a separate permission before naming anyone. Fix: Nilay or the advocate must decide. Either (i) write down that a friend who shares `plans` or `visits` with the viewer accepts that the viewer can identify them; then the floor only stops a casual glance, and the code comments and docs 20 and 21 must say so. Or (ii) make it harder: show no count until the viewer has at least k (for example 5) friends who share that setting; show bands ("2+", "5+") rather than exact numbers; count only follow pairs older than N days; and keep a per-viewer snapshot of the counts for a day, so that unfollowing or blocking and then asking again shows nothing new. Either way, add a pgTAP case for the chosen rule.
2. [minor] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:46,53,113-114 and packages/ranking/src/friendCounts.ts:85 The function trusts `as_of` as given. A past `as_of` brings back friends' finished nights for as long as the Plan is still `locked`, `booking` or `booked`. Attack 4: a Plan dated 1 Dec shows `none` now and `2/0` at `as_of` 1 Dec 20:00; `-infinity` counts every such Plan. Stepping `as_of` across Plan end times also splits a count into smaller groups. Only the service key can call the function, but `readFriendCounts` lets any route pass `at`. Fix: in the function, clamp `as_of` to `now()` plus or minus a small slack (for example 15 minutes). Or take `at` out of the exported call and use `new Date()` inside.
3. [minor] packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql Gaps against the rules. No case for a guest viewer, or for a viewer with `deleted_at` set (the code checks both at lines 63-64; I checked them by hand and both give nothing). No case showing that a past `as_of` cannot bring back a finished night. The SQL cap of 500 items is not tested: "a long list answers" uses 40 items and checks `<= 40`. No case for an event that is still on when the Plan's own window has ended. No case for the floor against unfollow, block or a second account (finding 1). Fix: add these cases.
4. [minor] supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql:52-55 (not this branch's file; reported as asked, not blamed here). The builder's note is right. The `rsvp` branch of `ranking.trending_inputs` counts every `plan_results` row. It does not check `plans.status` or `plans.decided_pitch_id`. It also does not drop party Plans (`kind = 'party'`) or members whose join is not approved (`join_approved`). So a result left behind by a reopen or a swap still counts. Trending's floor of 15 people limits the privacy harm. Fix, in a new migration: join `public.plans p on p.id = r.plan_id and p.decided_pitch_id = r.winning_pitch_id and p.status in ('locked','booking','booked','happened') and p.kind = 'plan'`, and add `pm.join_approved`.
5. [low] packages/ranking/src/friendCounts.ts:87 The code never checks that `viewerId` is a UUID. A bad string goes to the database and fails with 22P02 instead of a clear error. Fix: test it with the same `UUID` pattern, then throw a clear message or return `[]`.
6. [low] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:71 `order by n limit 500` expands and sorts a huge array in full before it cuts. Fix: use `where n <= 500` instead (ordinality is already in order), and cap the request body size in the API.
7. [low] packages/ranking/sql-tests/b25_001_rights_test.sql:32 Merging with `oracle/pex32` gives a textual conflict here. Both branches add a line after `'trending_queue',` (`git merge-tree`: conflict in this file only; `src/index.ts` merges cleanly; pex32's migration 20261207121000 sorts before 20261208122000). Fix: keep both lines when the second branch merges.
8. [low] The message of merge commit 943c1245, and `.handover/pbp36-build2.md` line 27, name branches that contain an AI vendor's name (rule 8, decision 146). The names come from the session harness and the orchestrator, not from the builder's code. Fix: the orchestrator writes merge messages without the source branch name, or renames the branch before merging.
9. [low] (process) The build brief's "Done when" was not pasted into this review brief and is not in `briefs/`, so I could not check it directly. The build hand-over maps every rule in the plan row and the "Further build rules" to a pgTAP case. Fix: keep the build brief in the repo, or paste it into the review brief.

Look-for answers (evidence):
- 1 Goal: done, and nothing extra. Counts only, `TABLE(kind, id, going, saved)`, and no new table. The privacy gap is finding 1.
- 2 Bugs: repeats count once (attack 5). Bad JSON gives nothing (attacks 7 to 10). A null viewer gives nothing (pgTAP). A null `as_of` raises 22023. The past boundaries at 03:00 and 07:00 city time are right (pgTAP). Errors in `friendCounts.ts` propagate, and a bad `at` throws. `as_of` is finding 2, the viewer check is finding 5, and huge JSON is finding 6.
- 3 Privacy: no answer, a no, or a withdrawal gives nothing. `plans` governs going and `visits` governs saved, for everyone, friends both ways, only_me and no profile row. Blocks in both directions, suspended, deletion-pending, deleted, guest and the viewer themself are never counted. No id or name leaves. The function is `security definer` with `search_path = ''`, and only `service_role` may execute it (anon and authenticated get 42501, attacks 16 and 17). Deleting an account removes its part. All checked and fine, except finding 1 (the floor can be got round).
- 4 Deviations: "going" also needs the Plan locked, booking or booked, with `decided_pitch_id` equal to the pitch. That is right and counts less. Saves following `visits` matches doc 21 open point 2, but saves have no per-row `shared` flag (visits do), which feeds finding 1. The trending_inputs note is confirmed: finding 4.
- 5 Migration: version 20261208122000 is unique on main (main's newest is 20261207120600, and main has no duplicate versions). It applies after all 58 of main's migrations: my scratch database applied 59, with no errors. The pex32 clash is finding 7.
- 6 Tests: listed below; gaps are finding 3.
- 7 Rules: no secrets, hard-coded paths, phone numbers or real people. I read both new test files line by line: they use made-up "Test A" names, `@example.test` addresses and the id range `...-9360-...`. Nothing on `main` changed. No GitHub Actions. Vendor names: finding 8.

Tests (my run, scratch PostgreSQL 16 with PostGIS 3, pgTAP and pgvector 0.8.7, plus stand-in auth, realtime and vault schemas and the roles anon, authenticated and service_role (inherit); main's 58 migrations plus this branch's 1 applied in order):
- `npx vitest run test/friend-counts.test.ts` (packages/ranking): 1 file, 10 tests passed.
- `pbp36_001_friend_counts_test.sql`: 115 ok, 0 not ok.
- `b25_001_rights_test.sql`: 14 ok, 0 not ok. The first try stopped at line 51 because of my setup: I had revoked default execute before creating pgTAP. Fixed in the setup, not the repo.
- `supabase/tests/001_coverage_test.sql`: 1480 ok, 0 not ok.
- `supabase/tests/012_deletion_test.sql`: 47 ok, 0 not ok.

Attacks: 20
Attacks that worked: 4 (1 unfollow, 2 block, 3 second account, 4 past `as_of`; the `-infinity` probe is the same flaw as 4)
1. Unfollow friend A and ask again: `0/2` becomes `none`. Worked (finding 1).
2. Block friend A and ask again: `2/0` becomes `none`. Worked (finding 1).
3. A second account saves 500 places, and the viewer follows only A and it: all 4 of A's saves are recovered. Worked (finding 1).
4. `as_of` set to a past evening: a finished night shows `2/0`. Worked (finding 2). `-infinity` does the same.
5. The same item 300 times in the list: 1 row, counted once. Held.
6. The 501st item in the list: not read. Held.
7. An object instead of an array: nothing. Held.
8. Nested arrays: nothing. Held.
9. A `kind` given as an array: nothing. Held.
10. An upper-case id: read as the same item, counted correctly. Held.
11. A guest viewer: nothing. Held.
12. A viewer with a deletion date set: nothing. Held.
13. The latest consent answer is no: nothing. Held.
14. A friend who follows the viewer one way only, with `plans` = friends: not counted. Held.
15. A party Plan, locked: not counted. Held.
16. A call as `authenticated`: 42501. Held.
17. A call as `anon`: 42501. Held.
18. `as_of` = infinity: nothing. Held.
19. A stale `plan_results` row after a reopen or swap (pgTAP section 9, re-run): not counted. Held.
20. A friend's account deleted (pgTAP section 13, re-run): removed from both counts. Held.

Tests: pass
Verdict: fix needed
