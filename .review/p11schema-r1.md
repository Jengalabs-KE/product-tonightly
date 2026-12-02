Round: 1
Findings: 17
Blockers: 0
Majors: 1
1. [major] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:233 `private.use_standing_approval` returns true for `booking_cancel_on_swap` after the replacement attempt has ended (declined), and also when no replacement booking exists at all (attacks A23, A24). plan/12 2.4 says this approval covers "cancelling the old table once the replacement confirms" and expires "when the replacement attempt ends". As built, the gate lets the agent cancel the group's confirmed table with no new one, for up to 2 hours before the table. Suggested fix: for this action, return true only when a booking with `replaces_booking_id = for_target` is in state `confirmed`; return false (or stop the approval) once that attempt is in an ended state. Add tests for declined, no_reply and no-replacement.
2. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:164 `love` is still accepted on a member's open vote, so the brief's Done-when line "a vote other than In, Maybe or Pass is refused" is not met as written. plan/12 1.5 (decision 17) says the database keeps room for Love, and the builder says so in the hand-over. Suggested fix: Nilay or the orchestrator decides which text wins. If it is the brief, drop `love` from the check once G3 stops writing it. If it is the spec, change the Done-when line.
3. [minor] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:43 `bookings.crew_id`, `organiser_id` and `night` are copied only when `plan_id` or `requested_slot` changes. A plan moved to another day, or attached to a crew after its hold, keeps the old copy. A19: after a move, a second hold by the same crew on the new night was taken. A22: once the plan joined a crew, a second crew hold on the same night was allowed. These columns can also be rewritten directly. Suggested fix: a trigger on `plans` (update of `crew_id`, `organiser_id`, `plan_date`) that refreshes the copy on live bookings, and a guard so the copied columns cannot be changed by hand.
4. [minor] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:57 The crew-per-night index leaves out `confirmed`. Once plan A's hold is confirmed, plan B of the same crew can take a hold that night (A20). plan/12 2.3 says "no other plan of the same crew holds a table that night", and section 4 row 36 says "only one of the plans may hold a table". Suggested fix: have the spec owner say whether a confirmed table counts. If it does, this is a major and `confirmed` should stay in the index predicate for holds.
5. [minor] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:233 The standing gate compares what is sent only with the approval's own `details`, not with the booking as it is now. A `hold_confirm` still returns true after the hold's `requested_slot` has changed (A26). Suggested fix: also require the booking's current place and slot to equal the approval's range, so the approval dies when the hold changes.
6. [minor] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:129 A `hold_confirm` sheet with a fractional head count (6.5) is accepted on insert. Using it then raises 22P02 instead of returning false (A25). Suggested fix: require a whole number of at least 1 on insert, for example `(details->>'head_count') ~ '^[1-9][0-9]*$'`.
7. [minor] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:8 Running the file a second time outside a single transaction (for example `psql -f`, as `apps/api/scripts/test-db.sh` does) drops `bookings_state_check` and `bookings_confirmed_by_check` before it fails. After that, `state = 'bogus'` is accepted (A37). Suggested fix: use `drop constraint if exists` plus a guard, or put the drop and re-add in one `alter table`, so a failed re-run leaves the checks in place.
8. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:1 Both G2 timestamps (20261203140000, …140100) now sort before `main`'s newer `20261204120000_b42_01_night_squareup_storage.sql`. If `main` has already been pushed to a database, `supabase db push` treats G2 as out of order. Suggested fix: before the merge, rename both files to a timestamp after `main`'s newest. The merged set builds and the G2 tests pass either way (A41).
9. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:116 `plan_guests.join_approved` defaults to true, and "only the organiser approves" is guarded on update only. A guest inserted on an "approval needed" plan without the flag is admitted with no approval (A01). Deleting and re-inserting as approved also gets round the guard (A03), and anyone may un-approve (A04). Suggested fix: default `join_approved` from the plan's `approval_needed` setting in a trigger, and guard inserts the same way as updates.
10. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:74 `is_plan_host` now counts `co_organiser` on every plan. A co-organiser who has said "Can't make it" (state out) keeps host reads (A18). A co-organiser set on a party plan reads every `party_rsvps` row, including answers (A17). Suggested fix: count the co-organiser only while approved and in, and refuse `co_organiser_id` on `kind = 'party'`, or leave the party policies out.
11. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:415 The migration header says "tokens die with the plan", but `guest_plan_card` still returns the card and friends' first names after the plan is cancelled, expired or happened (A13). Suggested fix: return null (or the card without names) for ended plans, or correct the comment.
12. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:236 Some rules plan/12 states are not held, although the header says "the rules a database can hold are here". Pass votes and Can't are taken on a Simple mode plan (A10). Votes are taken on a shape D plan (A09). Re-pick asks are taken from a member who is out, on a plan still voting, and after "Deposit paid" (A30). Slots stay when the shape changes to `pick_place` (A32). A Can't can be moved by update onto a shape D pitch (A12). Suggested fix: add these guards, or list them under "left for G3" in the README.
13. [minor] supabase/migrations/20261203140000_g2_01_group_loop.sql:110 `token_hash` is unique across all plans. If the API uses one browser token per browser, as "a browser token" reads, the same light guest cannot join a second plan. Suggested fix: make it unique per `(plan_id, token_hash)`, or state in the README that the token is minted per plan.
14. [low] supabase/migrations/20261203140000_g2_01_group_loop.sql:105 The six new tables have `updated_at` but no `*_touch` trigger, unlike `bookings` and `votes`, so `updated_at` never changes. Suggested fix: add the touch trigger used elsewhere.
15. [low] supabase/migrations/20261203140100_g2_02_holds_approvals.sql:45 The back-fill `update bookings set plan_id = plan_id` bumps `updated_at` on every existing booking, including ended ones. Checked on a database with data: counts unchanged, `updated_at` touched. Suggested fix: update only the new columns, with the touch trigger off, or accept it and say so.
16. [low] supabase/migrations/20261203140000_g2_01_group_loop.sql:152 `votes` loses its primary key and keeps only a unique key with a nullable column. There is no rollback note, and once guest votes exist the old primary key cannot come back. Suggested fix: add a surrogate `id` primary key, and add a short rollback note to the README.
17. [low] .handover/p11schema-g2.md:23 The hand-over gives 133 and 82 checks (215 in all). The TAP plans say 1..132 and 1..81 (213 in all). The suite total of 2586 matches. Suggested fix: correct the counts.
Tests: pass
Verdict: fix needed
Attacks: 40
Attacks that worked: 2

## Notes

Round 1 earned (decision 144 (6)): yes. The brief has a Done-when with a test for each case. The builder ran the full SQL suite (22 files, 2586 checks) and the API tests, and pasted the output. No lint was run; no TypeScript changed. The self-check and known limits are in `.handover/p11schema-g2.md`.

Done-when check:
- All migrations apply from scratch: yes. I built all 42 here, then the 45 of the branch merged with today's `main`, and also applied G2 onto a `main` database that already held data.
- A second active hold on the same plan is refused: yes. Also refused under concurrency (A38).
- A vote other than In, Maybe or Pass is refused: not for `love` (finding 2). veto, yes, pick=pass, both or no voter and a cross-plan guest vote are all refused.
- A guest without a valid token sees nothing: yes. No link, wrong link and another plan's token all return null. anon and signed-in users cannot call the card function or read `plan_guests`, and a host cannot read `token_hash`.
- A non-organiser cannot approve: yes on update (A02, A11, A34), and a standing approval cannot be inserted by the co-organiser. Inserts get round it (finding 9).
- No existing migration file changed: yes. `git diff --name-status --diff-filter=MDR 1788b1b94 origin/oracle/p11schema -- supabase/` shows only `M supabase/README.md`; the migration diff is two added files.

How I tested (cloud container: no Docker, no Supabase stack):
- Local PostgreSQL 16 with PostGIS and pgTAP. auth, realtime, storage and vault are small stand-ins, not Supabase's own.
- pgvector here is 0.6, which has no `sparsevec`. In a scratch copy of the two B25 search migrations only, `sparsevec` became `text` and `set hnsw.iterative_scan` was removed. G2 does not touch these.
- Branch as is: all 22 SQL test files pass, 2586 checks (g2_group_loop 132, g2_holds_approvals 81), except 015 #29 "it carries the totals". That check fails the same way on `main` (1788b1b94) in this harness: it orders Realtime rows by a timestamp that ties inside one transaction in my stand-in. So it is not caused by G2.
- Branch merged with today's `main` (3b27c12): G2 tests pass. 001 #11 fails on `main` alone too (`plan_night`, `upload_links` from B42), so that is not G2's either.
- Not run: the API vitest suite (it needs the Supabase Docker stack). The builder's run of it is in its hand-over.

Attacks (40):
- RLS and grants: anon and authenticated card calls, `token_hash` reads, write-through on `plan_guest_names`, reads by an out member and by a stranger.
- Approvals: insert, update and delete by the co-organiser; forged `overridden_by`.
- Votes: value, voter and cross-plan checks.
- Can't and re-pick: limits, shape D, update moves.
- Holds: per plan, per crew night and per organiser night; stale scope; direct rewrite.
- Standing gate: range, expiry, null expiry, single-tap gate, tampering and delete (refused, 42501), swap cancel, slot change, fractional count.
- Concurrency: two holds at once, two uses of one approval at once, a third re-pick ask at once (all refused).
- Migration: applied over existing data, re-run, merged order with `main`.

The 2 attacks that worked are A23 and A24, both covered by finding 1.
