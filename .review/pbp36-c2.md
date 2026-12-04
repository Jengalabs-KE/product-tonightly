# Review pbp36, check 2 (targeted check after round 2)

Reviewed: fix2's diff only, `git diff fffa9c75 008d23a4` (commits 07aa0beb and e74d0ce9, merged on `oracle/pbp36` at 008d23a). Round 2's findings: `.review/pbp36-r2.md`. The fix's claims: `.handover/pbp36-fix2.md`.
Reviewer: opus, effort high. A fresh session; I did not write this code.

Check: 2
Fixed: 1
Still open: 2
Tests: pass

1. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:146-205 Round 2 major 2 is still open, as fix2 says. With 6 or more sharing friends, unfollow (A4, A6), block (A5), the band edge at a pool of 11 (A3) and a new friend crossing the 7-day mark (A7) still show one friend's private save or Plan. I re-ran all five: each works. Suggested fix: Nilay's decision on a per-friend permission to be counted (doc 20, part 6), with wording that friends may sometimes tell it was them. No code change inside the current rules closes it.
2. [major] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:126-131 Round 2 major 3 is only partly fixed. Closed: a stranger on `everyone` who never follows back is no longer counted for `saved` (A11 saved holds). Still open: (a) own accounts fill the pool on both sides (A10 saved: the rows are exactly the real friend's 4 saves out of 60 places; A10 going: exactly the friend's 2 Plans out of 20). The activity rule costs each own account one save or one seat in a Plan the viewer makes. (b) `going` still counts a stranger on `plans: everyone` with a one-way follow: with own accounts the stranger's Plans are read exactly (A11 going), and without own accounts, following 6 strangers and unfollowing one works too (A4 against strangers). No other database code reads the `plans` setting today (only the profile guard and this function), so for a stranger this function is the only place their Plans show. Docs 20, 21 and the plan row do not name (b); only the fix2 hand-over does. Suggested fix: (a) needs Nilay's decision (the same per-friend permission). (b) is a small code change: give `sees_plans` the same mutual 7-day follow as `sees_visits` (line 127), or write (b) into doc 20 and the plan row as part of the open risk.
3. [minor] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:130-134 The new activity test is loose, and its edge leaks a little. `has_going` is any seat "in" on any Plan: a party (B1), a cancelled Plan from 400 days ago (B2), a draft the friend started and never sent (the organiser trigger puts them "in", B3), or a Plan the viewer controls (B6). `has_saved` counts a save of a hidden place (B4). At a pool of exactly 4 plus one inactive friend, rows appear the moment that friend joins any Plan, a party included, whose guest list is private (B1), and go when they remove their last save (B4). It says "F is in some Plan", not which one. The header (line 32) says "a Plan of their own they are in", which is not what the code checks. Suggested fix: count as activity only Plans that could themselves be counted (kind `plan`, locked to `happened`, recent) and saves of live items; correct the header.
4. [minor] packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql:702,706 Two of the new part 19c cases cannot fail. "A saved list is not an item save" and "an unapproved join and a maybe do not make friends active" sit at a pool of 5, where a pool of 6 or 7 gives the same `0/2` and `2/0`. Mutation run: with `has_saved` and `has_going` reduced to "any save" and "any seat", all 199 cases still pass. My edge-placed cases (B5, pool 4) fail on the same mutant (3 not ok). Suggested fix: run those three checks at a pool of 4, where one more active friend would change `none` to a row.
5. [minor] docs/product/20-explore-and-things-to-do.md:311-312 Round 2 finding 4 is not fixed. The copy still reads "{n} friends are going" and "{n} friends saved this". The `friends.going` condition still says "At least 1 friend is going", which is now false: it needs a band of 2 and a pool of 5 with activity. `friendCounts.ts` was not touched (its `FriendCount` comment already called each side a band). Suggested fix: "2+ friends" and "5+ friends" in docs 20 and 21, and the condition "at least 2 friends, from a pool of 5".
6. [low] supabase/migrations/20261208122000_pbp_03_friend_counts.sql:126-129 Round 2 finding 6 is not fixed. The sharing rule is still an inline copy of `ranking.can_see`, and it now differs from it on purpose for `saved`. No test compares the going side (which should still match `can_see` plus the follow age) with `can_see`. Suggested fix: as in round 2, a small grid test, or a `can_see` variant that takes the follow age.
7. [low] packages/ranking/sql-tests/pbp36_001_friend_counts_test.sql:14-15 The file header still says F1 to F6 "never save or go anywhere". The new setup (lines 131-132) gives each of them a save of place 90 and a seat for place 89. Suggested fix: update the comment.

## Round 2's findings, one line each

- R2 finding 1 (major, a `5` named all five): fixed; tested. A1 and A2 at pools of 5, 9 and 10, each side on its own, plus pgTAP part 19a.
- R2 finding 2 (major, unfollow, block, band edge, new friend): not fixed (fix2 says so); tested. A3 to A7 all still work. It needs Nilay's decision. The open risk is written into docs 20 and 21 and plan row 135.036, and the decision is shown as his and not yet made.
- R2 finding 3 (major, own accounts and strangers): partly fixed; tested. A11 is closed for `saved`. A10 still works (saved and going), and A11 still works for `going`. (a) needs Nilay's decision; (b) needs a code change or a doc line (finding 2 above).
- R2 finding 4 (minor, a band shown as an exact number): not fixed; checked by reading (finding 5 above).
- R2 finding 5 (low, "product rule" wording): fixed. Lines 225-229 now call it a PROPOSAL waiting for Nilay's decision.
- R2 finding 6 (low, inline copy of `can_see`): not fixed (finding 6 above).

New blockers or majors brought in by fix2: none.

## Look-for answers

1. Re-run attacks: see the list below.
2. Getting round the new rules: the activity test is cheap to meet (one throwaway save, or a seat in a draft Plan or a Plan the viewer makes), and a "maybe", an unapproved join and a saved list are correctly ignored (B5). A pool of 10 padded with own accounts reads exactly like known limit 2. The mutual follow on `saved` holds against strangers, but own accounts can follow back. The going side lets a stranger's Plans be read: with own accounts (A11 going), or by following 6 strangers on `everyone` and unfollowing one.
3. Earlier rules: none broken. Consent and its withdrawal, `only_me`, blocks either way, suspended and deleted friends, the 500 cap, `-infinity` and null `as_of`, `security definer`, `search_path=""` and execute for `service_role` only all hold (my checks 34 to 49, pbp36_001 parts 1 to 13, b25_001, 012_deletion).
4. Tests: the 3 changed expectations are stricter or follow the new rules (one-way `everyone` no longer counts for `saved`; the `everyone` follow-age case split by side; a pool of 8 is capped at 2). No earlier case was weakened. Two new 19c cases are vacuous (finding 4). The KNOWN LIMIT cases (parts 18, 19d, 19e) pass because the bypass still works: they pin the open risk on purpose and will fail once it is closed.
5. Docs 20 and 21 and the plan row state the open risk truthfully and show the decision as Nilay's, not yet made. They miss the going-side stranger case (finding 2b). Round 2 findings 4 and 6 not addressed, 5 addressed.

## Attacks re-run (scratch script, not in the repo; 49 checks, all as I predicted)

- A1 saved, pools 5, 9 and 10: `0/2`, `0/2`, `0/5`. Holds (fixed).
- A2 going, pools 5, 9 and 10: `2/0`, `2/0`, `5/0`. Holds (fixed).
- A1/A2 each side on its own: going pool 9 with saved pool 10 gives going 2, saved 5. Holds.
- A pool of 10 drops to 9 by unfollow: every `5` drops to `2` together. Names no one.
- A3 band edge, pool 11, exactly 5 savers, unfollow F11: only F11's item drops to `2`. Works.
- A4 pool 11, exactly 2 savers, unfollow: F11's item goes. Works.
- A5 the same with a block. Works.
- A6 going, exactly 2 goers, unfollow: F11's Plan goes. Works.
- A7 a new friend crosses 7 days: the row they saved appears. Works.
- A10 saved, 4 own accounts with one throwaway save each and one real friend: the rows are exactly the friend's 4 saves out of 60. Works.
- A10 going, own accounts in 20 Plans the viewer made: exactly the friend's 2 Plans. Works.
- A11 saved, a stranger on `everyone` without a follow back: nothing. Holds (fixed).
- A11 going, a stranger on `plans: everyone` without a follow back, plus own accounts: exactly the stranger's 2 Plans. Works.
- Going against strangers in normal use: follow 6 strangers on `everyone` one way, unfollow one: their Plan goes. Works.
- B1 an inactive friend joins only a party: the going pool reaches 5 and rows appear. Works (finding 3).
- B2 a cancelled Plan from 400 days ago counts as activity. B3 a draft Plan never sent counts. B4 a save of a hidden place counts, and unsaving it drops the pool. B6 a seat in a Plan the viewer controls counts. (finding 3)
- B5 a "maybe", an unapproved join and a saved list are not activity (checked at a pool of 4). Holds.
- Regression: suspended, `only_me`, block by the friend, consent withdrawn and given back, 600 repeats with `-infinity`, the first 500, null `as_of` (22023), deleted friend, security definer, `search_path`, execute rights (anon and authenticated no, service_role yes, no one else). All hold.

## What is still open and who decides

- Finding 1 (R2 major 2): Nilay's decision (a per-friend permission to be counted).
- Finding 2a (R2 major 3, own accounts): Nilay's decision (the same permission).
- Finding 2b (going side counts strangers on `everyone`): a code change (mutual follow on `going`) or a doc line, no decision needed.
- Findings 3 to 7: code, test or doc changes.

## Tests

Scratch PostgreSQL 16.16 cluster outside the repo, with PostGIS 3.4, pgTAP and pgvector 0.8.7. Stand-in auth, realtime and vault schemas; roles anon, authenticated and service_role (inherit); default execute revoked from public; `extensions` in the search path. All 59 migrations of 008d23a applied in order from a scratch copy. pgTAP's own functions needed `grant execute ... to public` in the scratch database (environment only). No repo file changed apart from this report and the hand-over.
- `pbp36_001_friend_counts_test.sql`: 199 ok, 0 not ok (1..199).
- `b25_001_rights_test.sql` (with a scratch copy of `supabase/tests/_fixtures.psql` as `_b08_fixtures.psql`): 14 ok, 0 not ok.
- `supabase/tests/012_deletion_test.sql`: 47 ok, 0 not ok.
- `pnpm --filter @tonightly/ranking exec vitest run test/friend-counts.test.ts` (after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter @tonightly/geo --filter @tonightly/fixtures build`): 1 file, 11 tests passed.
- My attack script: 49 ok, 0 not ok. Mutation run (activity filter removed): pbp36_001 199 ok (vacuous cases), my script 3 not ok (B5), as expected; the real function was then restored and pbp36_001 re-run: 199 ok.
