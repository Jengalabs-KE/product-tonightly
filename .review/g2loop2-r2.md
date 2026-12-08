Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] supabase/migrations/20261207151000_g2_06_loop_followups.sql:220 (trigger from g2_04, `plan_repick_asks_guard BEFORE INSERT`) The new "this plan is over" check, like every other check in `private.g2_repick_ask_guard`, runs on insert only. An UPDATE that moves an ask to another plan (or another asker) skips all of them: on the local database a service-role `update public.plan_repick_asks set plan_id = <cancelled plan>` succeeded. App roles cannot update asks (no grant, tested) and no API route updates them, so this needs a service-role mistake. Suggested fix: when plg3s2 adds the ask routes, either make `plan_id`, `user_id` and `guest_id` unchangeable after insert (a small before-update trigger), or fire the guard on `insert or update of plan_id, user_id, guest_id`.
Tests: pass
Verdict: minors only
Attacks: 31
Attacks that worked: 0

## Round 1 major (finding 1): fixed

The open-voting branch of `votes_read` now needs the reader's own vote on a loop plan. Re-run of the round 1 attack on the local database: a loop plan with `{"loop":"v2","open_voting":true}`, alice In and bob Pass; dave, an approved member who is in and has not voted, reads 0 rows of `public.votes` (was 2, including bob's Pass) and 0 rows of `plan_vote_totals`. After dave votes he reads all 4 rows; after his vote is deleted he reads 0 again.

Minor 2 (asks on cancelled, expired, happened plans) is fixed for inserts (tests and attacks A31, A34; the update path is finding 1 above). Minor 7 (guard tests for draft, out guest, unapproved guest) is fixed: three new tests, each fails for the reason it names.

Round 1 minors 3, 4, 5 and 6 are left on purpose, as the fix hand-over says. They are unchanged by this diff and not counted again here.

## What was checked (fix diff only: `git diff de546ca9..origin/oracle/g2loop2 -- supabase`, commit 8c039f85)

1. The fix does what the findings ask and nothing extra. It touches g2_06 (policy, helper, one guard check, header comment), the g2_06 test file, `001_coverage_test.sql` and one README line. g2_06 is not on `main` (`git ls-tree origin/main supabase/migrations` lists g2_01 to g2_05 only), so editing it in place is allowed; any database that already ran it needs a reset, as the fix hand-over says.
2. `private.plan_votes_open_to_me`: owner `postgres`, `security definer`, `search_path = ''`, `stable`; execute for `authenticated` only (not `anon`, not PUBLIC); every name schema-qualified. Neither `votes`, `plans` nor `plan_members` has `force row level security`, so the helper's read of `votes` does not recurse (attack A27: a self-join of `votes` plus `plan_vote_totals` runs, no error). Called directly it tells the caller only about their own access (A16: loop `f`, plain `t`, not a member `f`).
3. Plain plans and loop plans without open voting are unchanged: for a plan whose `settings.loop` is not `'v2'` the new expression reduces to the old one (`is_plan_member and plan_setting('open_voting')`). Tests and attacks A13, A20.
4. No other path gives rows or counts to someone who has not voted, at the database: the only objects that read `votes` are `plan_vote_totals` (gated) and `wh_export.votes` (no app-role grant); the only function app roles can call that reads `votes` is the new helper; `votes` is in no publication (no `postgres_changes`); `realtime` is not an exposed REST schema (`PGRST_DB_SCHEMAS=public,graphql_public`); loop-plan Realtime "totals" messages carry only `changed`, `id`, `planId`; `pitches`, `plans`, `plan_members`, `plan_guests` have no count columns (only `plan_results.counts`, round 1 minor 4).
5. `001_coverage_test.sql`: one name added to the exact `set_eq` list of functions the app roles may call, with a comment. No check removed or loosened; the list is still an exact match.
6. Rules: no secrets (guest tokens are made-up `test-token-...`), no real people ("Test ..." names), no hard-coded paths, no workflow change, `main` not touched.

Outside this diff, already handed on (not a finding of this round): the API route `planTotals` (apps/api/src/modules/votes/routes.ts:125) still returns counts to any member of a loop plan. The build hand-over gives this to plg3v1; until then the "after your own vote" rule holds only at the database.

## Attacks (local database, throw-away probe, rolled back, not committed)

Setup: loop plan L `{"loop":"v2","open_voting":true}`, plain plan N `{"open_voting":true}`, locked loop plan R, cancelled loop plan C; alice organises; votes from alice, bob (Pass), and sam (member not approved).

| # | Attack | Result |
|---|---|---|
| A1 | dave (approved, in, no vote) reads `votes` of L | 0 rows: held |
| A2 | dave reads all of `votes` with no filter | only N's row (plain, open voting, as before): held |
| A3 | dave reads `plan_vote_totals` of L | 0: held |
| A4 | dave reads `plan_results` of L | 0: held |
| A5 | dave calls `private.plan_totals_payload` | permission denied: held |
| A6 | dave calls `private.broadcast_plan` | permission denied: held |
| A7 | dave inserts his own vote straight into `votes` | permission denied: held |
| A8 | dave rewrites L's settings to drop the loop | permission denied: held |
| A9 | sam (voted, not approved) reads L | own row only: held |
| A10 | mo (approved, out, no vote) reads L | 0: held |
| A11 | carol (stranger) reads L | 0: held |
| A12 | anon reads `votes` | permission denied: held |
| A13 | dave votes on N only, then reads L | L 0, N 2: held (a vote on another plan does not unlock) |
| A14 | leaky non-leakproof function in WHERE on `votes` | no hidden row reaches it: held |
| A15 | leaky function on `plan_vote_totals` | sees only plans dave may read: held |
| A16 | call the helper directly | answers only about the caller: held |
| A17 | Realtime messages on L after vote changes | 6 "totals" messages, keys `changed,id,planId` only: held |
| A18 | read other topics' messages with the topic setting set | possible only with a direct SQL session; `realtime` is not exposed over REST and the Realtime server sends per topic: held (B09 design, not this diff) |
| A19 | carol reads `realtime.messages` with topic plan:L | 0: held |
| A20 | open voting off then on after votes exist | dave still 0: held |
| A21 | `loop` key removed | plain behaviour; service role only: known (round 1 minor 6) |
| A22 | `loop` = "V2" | plain behaviour; service role only: known (minor 6) |
| A23 | `loop` = JSON true | plain behaviour; service role only: known (minor 6) |
| A24 | organiser who voted reads L | all rows: held (control) |
| A25 | dave votes on L | reads all 4: held (control) |
| A26 | dave's vote deleted | back to 0: held |
| A27 | policy recursion (self-join, join to the view) | no error: held |
| A28 | app role inserts a re-pick ask | permission denied: held |
| A29 | approved, in member asks on locked R | stored: held (control) |
| A30 | member who is "maybe" asks on R | refused: held |
| A31 | ask on cancelled C | refused "this plan is over": held |
| A32 | service role moves a stored ask to cancelled C by UPDATE | stored: finding 1 (low, service role only) |
| A33 | stranger asks on R | refused: held |
| A34 | R cancelled after an ask, then a free ask | refused "this plan is over": held |

31 attacks on privacy and the guard (34 rows less the controls A24, A25 and A29; A21 to A23 are the known minor 6 and need the service role; A32 is the low finding). Attacks that worked (blocker or major): 0.

## Tests run (this session)

Docker started by hand (`dockerd`) and the network `supabase_network_tonightly` created with the localhost bind, as the build hand-over says.
- `timeout 900 pnpm db:start`: up, every migration applied, g2_06 last, all ports on 127.0.0.1.
- `timeout 900 pnpm db:reset`: pass.
- `timeout 900 pnpm exec supabase test db supabase/tests/g2_loop_followups_test.sql supabase/tests/g2_review_fixes_test.sql supabase/tests/g2_group_loop_test.sql supabase/tests/001_coverage_test.sql supabase/tests/009_plan_privacy_test.sql`: `All tests successful. Files=5, Tests=1766, Result: PASS`.
