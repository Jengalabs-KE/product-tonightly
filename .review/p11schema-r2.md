Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261203140200_g2_03_swap_cancel_gate.sql:42 The swap-cancel approval is not tied to one replacement attempt. plan/12 2.4 says it expires "when the replacement attempt ends". As built, the gate returns false while that attempt is declined, but the approval stays alive. If a later replacement for the same old table is confirmed, the same approval passes (attack A5: attempt 2 declined, attempt 3 confirmed, so the old approval returns true). A replacement the organiser confirmed on the self route (`confirmed_by = 'user_reported'`) also passes (A14). Under 2.5, on the self route the organiser gets the cancel text and the agent does not send it. Only a G8 bug could reach this, so it is not a major. Suggested fix: store the replacement booking's id in the approval's `details` when the swap sheet creates it, and require `r.id` to match in the gate. Or stop the approval once that replacement reaches an ended state. Add a test for "attempt declined, a later attempt confirmed: false".
2. [minor] supabase/migrations/20261203140200_g2_03_swap_cancel_gate.sql:43 The gate accepts a confirmed replacement from any plan. It does not check that `r.plan_id` equals the old booking's plan. A booking in another plan, even a cancelled one, that sets `replaces_booking_id` to the old table opens the gate (A1, A21). Only the service key writes bookings, so this needs a forged or buggy API write. Suggested fix: add `and r.plan_id = b.plan_id` to the `not exists` subquery, with a test.
3. [minor] supabase/migrations/20261203140200_g2_03_swap_cancel_gate.sql:43 The gate reads the replacement's state without locking it. In a two-session test (A27), a venue cancel of the replacement was in flight but not committed, and the gate returned true. That cancel then committed, which would leave the group with no table. The window is narrow, and a cancel that lands a moment after the agent's own cancel has the same effect, so this is an edge case. Suggested fix: `select ... for share` the replacement row inside the gate, so the gate waits for the venue update and checks again. Or have G8 check the replacement's state again just before it sends the cancel.
Tests: pass
Verdict: minors only
Attacks: 25
Attacks that worked: 0

## Notes

Round 2 earned (decision 144 (6)): yes.
- The brief has a Done-when line with a test for each case.
- The fix builder ran all 43 migrations from scratch and the whole SQL folder (22 files), and pasted the counts. Its only failures were harness stand-ins in 015, which G2 does not touch.
- No lint was needed: no TypeScript changed, and no `.ts` file calls `use_standing_approval` or `booking_cancel_on_swap`. The API vitest suite was not run, because there is no Docker stack. The G2 builder's earlier run of it is in `.handover/p11schema-g2.md`.
- The self-check against the brief and the known limits are in `.handover/p11schema-fix1.md`.

Round 1 major (finding 1): **fixed, with a test.**
- New migration `20261203140200_g2_03_swap_cancel_gate.sql` replaces `private.use_standing_approval`. I compared the function body with the 140100 version, and the only change is the 7-line `not exists` check for a confirmed replacement.
- Grants survive `create or replace`: execute for postgres and service_role only, not anon or authenticated. It is still `security definer` with `search_path=""` and has one overload (A18, A19).
- New checks 63 to 69 in `g2_holds_approvals_test.sql` cover four cases: no replacement, waiting, declined and no reply. Each returns false, refused tries do not use up the approval, and a confirmed replacement returns true and is used once.
- I applied the new tests to the migrations as they stood before the fix (a4553ad, 42 migrations). Checks 63 to 67 and 69 fail there ("have: true, want: false"). On the branch, all 88 pass. So the tests do test the fix.
- The fix broke nothing I could find. All other G2 checks pass, and the hold_confirm, hold_release and hold_extend paths behave as before.

Round 1 minors 2 to 17 were not part of this fix. Their files are unchanged since round 1, apart from the README section above. They stay open for OPEN-ITEMS.md as written in `.review/p11schema-r1.md`. Finding 8 (migration timestamps sort before `main`'s newest) now covers the new `…140200` file too.

Done-when check (branch 08f917c):
- All migrations apply from scratch: `Built r2branch from 43 migrations.` The branch merged with today's `main` (3b27c12) also builds: `Built r2merged from 46 migrations.`
- A second active hold on the same plan is refused: g2_holds_approvals passes ("a second active attempt on H1 is refused", plus the per-crew and per-organiser night indexes).
- A vote other than In, Maybe or Pass is refused: passes, except `love` on a member's open vote. That is round 1 minor 2, left for Nilay or the orchestrator to decide.
- A guest without a valid token sees nothing, and a non-organiser cannot approve: g2_group_loop passes. The insert route around the organiser-only rule is round 1 minor 9, still open.
- No existing migration file changed:
  ```
  $ git diff --name-status --diff-filter=MDR 1788b1b94 origin/oracle/p11schema
  M	supabase/README.md
  $ git diff --stat 1788b1b94...origin/oracle/p11schema
   .handover/p11schema-fix1.md                        |  31 ++
   .handover/p11schema-g2.md                          |  77 +++
   .handover/p11schema-rev1.md                        |  33 ++
   .review/p11schema-r1.md                            |  56 +++
   supabase/README.md                                 |  53 +++
   .../migrations/20261203140000_g2_01_group_loop.sql | 526 +++++++++++++++++++++
   .../20261203140100_g2_02_holds_approvals.sql       | 303 ++++++++++++
   .../20261203140200_g2_03_swap_cancel_gate.sql      |  70 +++
   supabase/tests/g2_group_loop_test.sql              | 290 ++++++++++++
   supabase/tests/g2_holds_approvals_test.sql         | 284 +++++++++++
   10 files changed, 1723 insertions(+)
  ```
- Rule lines: nothing changed on `main`. No real people (fixtures are "Test ..."), no secrets and no hard-coded paths. No AI name appears in the migration, tests or README. No CI was run.

How I tested (cloud container: no Docker and no Supabase stack):
- Local PostgreSQL 16 with PostGIS 3, pgTAP and pgvector 0.6. auth, realtime, storage and vault are small stand-ins.
- pgvector 0.6 has no `sparsevec`. So in a scratch copy of the B25 search migrations only, `sparsevec` became `text` and `hnsw.iterative_scan` was removed. G2 does not touch these.
- The branch as it is, with the full SQL folder (`pg_prove supabase/tests/*.sql`): `Files=22, Tests=2593`. Every file passes except 015 #29 "it carries the totals". That check fails the same way on `main` at 1788b1b in this harness (my Realtime stand-in), so G2 did not cause it.
  ```
  g2_group_loop_test.sql ................ ok
  g2_holds_approvals_test.sql ........... ok
  015_b09_api_test.sql   Failed test: 29   (same on main 1788b1b)
  ```
- The branch merged with today's `main`: 46 migrations, `Files=22, Tests=2609`. The G2 files pass (220 checks). Besides 015 #29, 001 #11 fails, and it fails the same way on `origin/main` alone (B42), so that is not G2's either.
- Not run: the API vitest suite and lint. Both need the Docker stack, and no TypeScript changed.

Attacks on the fixed gate (25). Each result is the gate's answer:
- No real replacement: A2 confirmed then cancelled by the venue: false. A11 replacement is a hold still held: false. A12 replacement completed: false. A13 only a grandchild in a chain is confirmed: false. A20 replacement deleted: false. A10 approval aimed at the replacement itself: false.
- Life of the approval: A3 used twice: true, then false. A6 expired: false. A7 after Stop: false. A8 old table already cancelled: false. A9 plan cancelled: false.
- Wrong caller or details: A16 the new place's details sent: false. A17 another user: false. A17b another action: false. A26 empty details: false.
- Allowed cases: A22 old table is a held hold, replacement confirmed: true (as spec). A25 co-organiser's approval with a confirmed replacement: true (T20 allows it).
- Rights: A18 grants unchanged. A19 still `security definer`, `search_path=""`, one overload.
- Concurrency: A28 two uses of one approval at once: one true, one false.
- Weaknesses, all minor (findings above): A1 and A21 cross-plan replacement: true (finding 2). A5 and A14 stale approval reused by a later or self-route replacement: true (finding 1). A27 replacement being cancelled at the same moment: true (finding 3).
- None of these is a blocker or a major.
