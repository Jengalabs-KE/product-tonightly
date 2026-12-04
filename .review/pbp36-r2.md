# Review pbp36, round 2

Reviewed: the fix diff only, `git diff d9e3b7a2 5dc64804` (fix commit 2b9bd300, merged on `oracle/pbp36` at 5dc6480). Five files. Round 1's findings: `.review/pbp36-r1.md`. The fix's claims: `.handover/pbp36-fix1.md`.
Reviewer: opus, effort high. A fresh session; I did not write this code.

Round: 2
Findings: 6
Blockers: 0
Majors: 3

1. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:67-68,169-176 The top band equals the pool floor (both 5). A viewer with exactly 5 sharing friends who sees a `5` row knows that every one of those five saved it, or is going. That is round-1 attack (c) moved from 2 to 5. It needs no action at all, only a normal friend list of five. Attacks A1 (saved `0/5`) and A2 (going `5/0`) below. Suggested fix: show the top band only when the pool is well above it (for example a `5` only when the pool is 10 or more; otherwise cap the row at `2`), and add a pgTAP case "pool of exactly 5, all five saved: shows 2, not 5".
2. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:109-131 With 6 or more sharing friends, a change of one friend in the pool still shows that friend's private save or Plan (known limit 1, and two more forms the hand-over does not list). (a) Unfollow or block R1: a row with exactly 2 real savers or goers disappears (A4, A5, A6 going). (b) The band edge at 5 does the same: a row with exactly 5 savers drops from `5` to `2` (A3). (c) Passive, with no unfollow, no block and no second account: the viewer makes a new friend N and asks just before and just after the follow (and follow-back) turns 7 days old. Every row that appears at that moment is one N saved or is going to (A7). The 7-day rule makes that moment exact. Unfollowing, blocking and adding a friend are normal use, and the plan row promises "never a name unless that friend allows it". Suggested fix: this cannot be closed inside the current rules. It needs Nilay's decision: a per-friend permission to be counted (with wording that says friends may sometimes tell it was you), as doc 20 line 311 already asks before naming. A per-viewer snapshot (forbidden to the fix) would slow (a) and (b) but not stop (c). Until he decides, write the open risk into docs 20 and 21 and the plan row.
3. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:109-131 Accounts the viewer controls still recover a person's whole save list (known limit 2). With four own accounts followed for 7 days and sharing `visits` with everyone, plus one real friend R7, and one own account that saves 60 places, every `saved 2` row is exactly one of R7's 6 saves (A10). It also works against a stranger T whose `visits` setting is `everyone` and who never follows back (A11): their saves are otherwise private (`saves_own`) and have no sharing setting of their own. Only ordinary app actions are used (sign up, follow, save); the week of waiting is a delay, not a barrier. Suggested fix: the same per-friend permission as finding 2 (Nilay's decision). Hardening that helps now: for `saved`, count only mutual follows of 7 days or more, even under `everyone` (stops the stranger case); and pad the pool only with friends who also have activity of their own.
4. [minor] docs/product/20-explore-and-things-to-do.md:311-312 and packages/ranking/src/friendCounts.ts:31-35 The copy still reads "{n} friends are going" ("at least 1 friend") and "{n} friends saved this". The function now returns bands (2 means 2 to 4, 5 means 5 or more). A screen that prints the number will tell the person "2 friends saved this" when 4 did. Suggested fix: change docs 20 and 21 to "2+ friends" and "5+ friends", and say on `FriendCount.going` and `saved` that the value is a band.
5. [low] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:199-201 The comment calls "a friend who shares `plans` or `visits` accepts that this person can sometimes tell it was them" the product rule. Nilay has not decided that. Suggested fix: call it a proposal waiting for his decision.
6. [low] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:110-121 The sharing rule is now a copy of `ranking.can_see` written inline (to add the follow age). Today it matches (everyone, friends needing both follows, only_me and unknown values refused, blocks in the where clause). But `b25_002` proves only that `can_see` matches `private.audience_allows`; nothing proves the copy still matches if either changes. Suggested fix: a pgTAP case that compares the two over a small grid of settings and follows, or a `can_see` variant that takes the follow age.

R1 finding 1: not fixed; tested (the hardening is tested, and the bypass still works). The round-1 attacks as written now fail: pbp36_001 part 17 (unfollow, block and one second account with a pool under 5 give `none`) and my A8 and A9 (exactly 5 friends, unfollow or block: the pool drops to 4 and every row goes). But the same attacks still work above the thresholds: pbp36_001 part 18 `KNOWN LIMIT 1`, `1b` and `2` pass because the bypass works, and my A1 to A7, A10 and A11 reproduce it (findings 1 to 3).
R1 finding 2 (minor, the `as_of` part of the bypass): fixed; tested. pbp36_001 part 16 and my A17 and A18: 16 minutes back, `infinity` and `-infinity` read as now(); 14 minutes forward is used as given; null raises 22023. `readFriendCounts` has 3 parameters and sends the current time (vitest).

## Known limits from the fix hand-over, graded

- Known limit 1 (6 or more sharing friends, unfollow or block one): reproduced. Steps (A4 to A6): W has six mutual friends R1 to R6, 10 days old. Place 3 saved by R1 and R2, place 4 by R3 and R4: both show `0/2`. W unfollows R1: place 3 shows `none`, place 4 still `0/2`. The same with a block. The same for going (`2/0` becomes `none`). Also at the band edge 5 (A3): `0/5` becomes `0/2` only for the item R1 saved. Grade: major (finding 2). Unfollowing and blocking are normal use. The cost (a 7-day wait to count R1 again) does not stop it. And the passive form (A7) costs nothing at all.
- Known limit 2 (own accounts fill the pool): reproduced. Steps (A10): W follows R7 (mutual) and own accounts S1 to S4 (7 days, `visits` everyone). S1 saves places 60 to 119. R7 saved 61, 70, 77, 90, 101 and 118. The rows that show `0/2` are exactly 61, 70, 77, 90, 101 and 118. Against a stranger T with `visits` everyone and no follow back (A11): exactly T's two saves. Grade: major (finding 3). It reads a whole save list, not one fact, and it reaches strangers. Accounts under 7 days give nothing (A12).
- Known limit 3 (inside the 15-minute window `as_of` is used as given): confirmed. It names no one: no finding.
- Closing limits 1 and 2 fully needs Nilay's decision (a per-friend permission to be counted). Bands, a pool floor and a follow age only make them slower.

## Look-for answers

1. Finding 1: not fixed, tested (above). Threshold attacks: exactly 5 sharing friends: unfollow or block reads nothing (A8, A9 hold), but a `5` row names all five (A1, A2 work). Exactly 2 real savers or goers with 6 friends: works (A4 to A6). Several own accounts aged 7 days or more: works (A10, A11).
2. Known limits 1 and 2: both still work in normal use, so both are majors (findings 2 and 3), not minors.
3. Other rules: unchanged. Consent, the viewer checks (guest, deletion date, suspended), blocks, account states, deletion, the 500 cap, `security definer`, `search_path = ''` and the grants (only `service_role`) are untouched by the diff. Checked by running: A13 to A16, A19 to A23, pbp36_001 parts 1 to 13, b25_001 and 012_deletion (counts below).
4. `as_of`: as claimed (above). The rewritten pgTAP kept every earlier case. The 13 descriptions that changed are only renamed for bands (for example "three friends going" is now a band case), and the 03:00 and 07:00 past-night boundaries became cities whose local time is 03:xx and 07:xx now (lines 88-92, 352-356). It does not depend on the hour it runs: `zone_for` picks a whole-hour `Etc/GMT` zone from the UTC hour, the offsets stay between -9 and +14, and every check is on the hour, not the minute. I ran it once, at about 10:xx UTC.
5. Pool, band and follow-age logic: each side is judged on its own (pgTAP part 14). The 7-day rule applies to the viewer's follow and, for `friends`, to the follow back (A16 and control). `ranking.can_see` is unchanged, and no table was added. The bugs are findings 1 (band equals pool) and 6 (inline copy).
6. Rules: no secrets, no hard-coded paths, made-up "Test" people with `@example.test` addresses, and `main` is unchanged. No GitHub Actions were run or changed.

## Tests

Scratch PostgreSQL 16 with PostGIS 3, pgTAP and pgvector 0.8.7, plus stand-in auth, realtime and vault schemas and the roles anon, authenticated and service_role (inherit). Default execute revoked from public, and `extensions` in the search path. All 59 migrations of 5dc6480 applied in order, from a scratch copy outside the repo. No repo file changed.
- `pbp36_001_friend_counts_test.sql`: 175 ok, 0 not ok (1..175).
- `b25_001_rights_test.sql` (with a scratch copy of `supabase/tests/_fixtures.psql` as `_b08_fixtures.psql`): 14 ok, 0 not ok.
- `supabase/tests/012_deletion_test.sql`: 47 ok, 0 not ok.
- `npx vitest run test/friend-counts.test.ts` (packages/ranking): 1 file, 11 tests passed.
- My attack script (scratch, not in the repo): 30 ok, 0 not ok, once my own setup was fixed. The first run failed A22 because the consent clock trigger gave my "no" the same time as the "yes"; with the trigger off, as pbp36_001 does it, the withdrawal gives nothing.

Tests: pass

## Attacks

Attacks: 23
Attacks that worked: 9 (A1, A2, A3, A4, A5, A6, A7, A10, A11)
- A1. Pool of exactly 5, all five saved: `0/5` names all five. Worked (finding 1).
- A2. Pool of exactly 5, all five going: `5/0`. Worked (finding 1).
- A3. Pool of 6, exactly 5 savers, unfollow R1: `0/5` becomes `0/2` only for R1's item. Worked (finding 2).
- A4. Pool of 6, exactly 2 savers, unfollow R1 (known limit 1). Worked (finding 2).
- A5. The same with a block (known limit 1b). Worked (finding 2).
- A6. Pool of 6, exactly 2 going, unfollow R1: `2/0` becomes `none`. Worked (finding 2).
- A7. A new friend N crosses the 7-day mark: the row N saved appears. Worked (finding 2).
- A8. Exactly 5 friends, unfollow R1: every row goes. Held.
- A9. Exactly 5 friends, block R1: every row goes. Held.
- A10. Four own accounts (7 days) and one real friend: all 6 of the friend's saves recovered (known limit 2). Worked (finding 3).
- A11. The same against a stranger with `visits` everyone: both saves recovered. Worked (finding 3).
- A12. Own accounts followed under 7 days: nothing. Held.
- A13. A suspended account does not pad the pool. Held.
- A14. A blocked pair does not pad the pool. Held.
- A15. `only_me` does not pad the pool. Held.
- A16. `friends` with a 6-day follow back: not counted (at 7 days it is). Held.
- A17. `as_of` 16 minutes back, `infinity` and `-infinity` read as now; 14 minutes ahead is used. Held.
- A18. Null `as_of`: 22023. Held.
- A19. One item 300 times: one row, banded. Held.
- A20. A call as `authenticated`: 42501. Held.
- A21. A call as `anon`: 42501. Held.
- A22. Consent withdrawn: nothing. Held.
- A23. `security definer`, `search_path=""`, execute for `service_role` only. Held.

Verdict: fix needed
