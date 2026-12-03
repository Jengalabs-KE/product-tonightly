# G2 group loop schema (B51): independent check of fix round 1

Date: 4 Dec 2026
Kind: independent check
Verdict: **CLEAN**
Blockers: 0 open
Majors: 0 open
New minors: 5

Checked on `oracle/g2schema-mac` at b5630fce (cut from main 7eff3f8a). Answers `.review/g2-schema-r1.md` (1 blocker, 2 majors, 12 minors).

Read: `supabase/migrations/20261205150000_g2_04_review_fixes.sql`, `supabase/tests/g2_review_fixes_test.sql`, `.handover/g2schema-mac.md`, the README edits (`git diff origin/main...HEAD`), the functions it replaces (`g2_02` and `g2_03`), `private.delete_account` and `private.retention_sweep` (`b08_19`), `apps/api/src/modules/plans/routes.ts:355-380` and `approvals/gate.ts:100-110`.

## How it was checked

- Local database: the Mac's `supabase_db_tonightly` container, migrations up to `20261205130000` (48 applied).
- Each test file ran in one transaction, then rolled back: `begin; create extension if not exists pgtap; <migration>; <test without its begin/rollback>; rollback;`. The file and `_fixtures.psql` were copied into the container and run with `psql -U postgres -d postgres -X -f`.
- Every `supabase/tests/*_test.sql` (24 files) ran twice: with the new migration and without it.
- My own reproductions (42 checks, `c1_repro`) ran the same way, with and without the migration.
- Rights, triggers and constraints were read from the catalogue inside a rolled-back transaction, with and without the migration.
- Afterwards: extensions, schemas, function count, constraint, row counts and the migration list were identical to a snapshot taken before (pgTAP absent, `bookings_hold_has_plan` still present on the live DB, 0 `g2_04` functions, rows unchanged). The container's temp files were removed.

## Test results

| File | Without migration | With migration |
|---|---|---|
| `g2_review_fixes_test` | 6 ok, 13 not ok | **19 of 19** |
| `g2_group_loop_test` | 132 of 132 | 132 of 132 |
| `g2_holds_approvals_test` | 88 of 88 | 88 of 88 |
| `g4_self_booking_test` | 42 of 42 | 42 of 42 |
| `001_coverage_test` | 1460 ok, 12 not ok | 1460 ok, 12 not ok |
| `002_people_places_test` | 66 ok, 5 not ok | same |
| `004_takes_audit_test` | 14 ok, 7 not ok, aborted | same |
| `005_purge_drill_test` | 69 ok, 3 not ok | same |
| `007_site_forms_test` | 14 ok, aborted | same |
| `012_deletion_test` | 46 ok, 1 not ok | same |
| `014_small_guards_test` | 17 ok, 1 not ok | same |
| `b32_warehouse_test` | 86 ok, 1 not ok | same |
| 12 other files | all pass | all pass |
| `c1_repro` (mine) | 18 ok, 24 not ok | **42 of 42** |

- The failure sets are identical. I compared every test name and every `ERROR` line, sorted, with test numbers and file paths taken out. No difference in any file.
- Same failing files as the builder reported: 001, 002, 004, 005, 007, 012, 014, b32. They come from the local setup. In 001, pgTAP's own objects (`tap_funky`, `pg_all_foreign_keys`, `_rexists` and others) land in `public` inside the transaction. 004 and 007 stop on "more than one row returned by a subquery".
- 001's function rules: "every security-definer function pins its search_path" passes. In "the app roles can call only ...", all 345 extra names are the same with and without the migration, and none is a G2 function.

## Finding by finding

### 1. Blocker: a plan that had a hold could not be deleted. **Fixed.**

- `g2_04:13` drops `bookings_hold_has_plan`. `g2_04:20-22` refuses a hold with no plan on insert (23514). The builder's test confirms the 23514.
- Review scenario, account deletion (`c1_repro` R1). An organiser's plan has two light guests, one named guest, no other members, a `held` hold and a live `hold_release` approval. `private.delete_account` now succeeds. The plan and its guests are gone. The hold row stays, with `plan_id` null. Without the migration it died with `23514 ... bookings_hold_has_plan`.
- Review scenario, the sweep (R2). The sweep's exact `plans` statement (`b08_19:330`) ran over a plan dated 400 days ago with an `expired` hold. It succeeds: the plan goes, and the booking stays for its 24 months. Without the migration it died with the same 23514.
- Also: a plan with a released hold deleted (builder's test). An organiser with a co-organiser deleted their account (R8; this died without the migration). A plan whose swap pair points at each other was deleted (R8).

### 2. Major: the co-organiser and the membership drifted apart. **Fixed.**

- Review scenario, the API path (R3). As the service role, I ran the exact statements of `routes.ts:356-376`: delete the organiser's member row, pick the first-joined approved member (the co-organiser), set their role to `organiser`, then `update plans set organiser_id`. It now succeeds. Bob ends as organiser, with member role `organiser` and `co_organiser_id` null. `state_version` moved. Without the migration it returned 23514.
- How it works: the role update fires `plan_members_co_organiser_left` (`g2_04:46-57`). That clears `plans.co_organiser_id` and bumps `state_version`. The later `organiser_id` update then meets no conflict. `plans_co_not_organiser` (`g2_04:34-43`) covers a direct update.
- Review scenario, the co-organiser leaves and then approves a swap cancel (R4). The plan no longer names them. A new `booking_cancel_on_swap` approval from them is refused (42501). Without the migration it was accepted.
- Recursion: plans update, then `g2_sync_co_organiser`, then `plan_members` update, then `g2_co_organiser_left`, then plans update. The inner update matches no row, because by then `co_organiser_id` no longer names the old helper. It stops after one round. Checked by running these cases, all clean: name a co-organiser, change them, unset them (R3); the API hand-over; leave; `delete_account` of the co-organiser and of the organiser; deleting a plan whose co-organiser row cascades (R8).

### 3. Major: "Deposit paid" did not stop release, swap cancel or re-pick. **Fixed.**

- `g2_04:123-125`: the gate refuses `hold_release` and `booking_cancel_on_swap` when the booking has `deposit_paid`. Apart from that check and one comment, the function is the same as `g2_03` (checked with `diff`).
- Review scenario: a confirmed hold with Deposit paid and a live `hold_release`. The gate now returns false (builder's test).
- A held hold with Deposit paid and a live `hold_release` also returns false (R6).
- With Deposit paid on the old booking, a live swap approval and a confirmed replacement, the gate returns false (R5). Once Deposit paid is cleared, the same approval passes once (control).
- Re-pick asks with Deposit paid are refused (23514): from a member (builder's test and R6) and from a light guest (R6). Once that booking is `released`, asks are taken again (R6).

### 5. Minor: a retried tap gave the agent two uses. **Fixed.**

- `g2_04:168-178`: after a standing approval is inserted, any older live approval with the same person, action and booking is stopped. `approval_guard` allows a stop.
- Retried `hold_release`: one approval stays live, and it works once (builder's test).
- Same tap, other actions: a `hold_confirm` and a `hold_release` from one tap both stay live, and the retry stops only the older release (R7).
- A used approval keeps its `used_at` and is not marked stopped when a new one comes (R7).

### Findings 4 and 6 to 15

- Not part of this round. They are listed as open in the hand-over.
- Finding 15 in part: `supabase/README.md:200-203` and `bookings/self/README.md:47` now name the real files. The G4 migration's comment is left as it is, so an applied migration does not change. That is right.

## Did the fix break anything

- **Rights.** All eight touched functions are security definer, owned by `postgres`, with `search_path=""`. The four new ones (`g2_co_not_organiser`, `g2_co_organiser_left`, `g2_plan_deposit_paid`, `g2_approval_one_live`) have ACL `{postgres=X/postgres}`: no execute for anon, authenticated or service_role. `use_standing_approval` keeps `service_role` only, as before. Anon and authenticated still have no insert, update or delete on `plans`, `plan_members`, `bookings` or `user_approvals`.
- **Triggers.** Three are new: `plans_co_not_organiser` (BEFORE UPDATE OF organiser_id, co_organiser_id), `plan_members_co_organiser_left` (AFTER DELETE OR UPDATE OF role) and `user_approvals_one_live` (AFTER INSERT WHEN standing). The `bookings_scope`, `plans_sync_co_organiser` and `plans_broadcast` definitions are unchanged.
- **`state_version`.** It is bumped only when the co-organiser is cleared. `plans_broadcast` fires on it without error (R3). Cascade deletes match no plans row, so they send no broadcast.
- **Cascades.** Plan deletion and user deletion with G2 rows all succeed (R1, R2, R8). The RI `set null` on `bookings.plan_id` re-runs `g2_booking_scope`, which now accepts it.
- **Migration order.** `20261205150000` sorts after main's newest (`20261205130000`). No branch on GitHub uses that timestamp (all 533 refs checked with `git ls-remote` / `git ls-tree`). No open branch redefines `g2_booking_scope`, `use_standing_approval`, `g2_repick_ask_guard` or the co-organiser logic.

## New minors (not blocking)

1. **Approvals given before a person leaves stay usable.**
   - Where: `g2_04:46-57`, and the gate at `g2_04:107-111`.
   - Reproduced (R4): a co-organiser approves a swap cancel, then leaves. The approval they gave earlier still returns true once the replacement confirms.
   - The same holds, by reading, for an organiser who leaves after a hold tap: their `hold_release` and `hold_confirm` stay live.
   - Fix: in `g2_co_organiser_left`, and when a member row with role `organiser` is deleted, run `update public.user_approvals set stopped_at = now() where user_id = old.user_id and standing and used_at is null and stopped_at is null and target_table = 'bookings' and target_id in (select id from public.bookings where plan_id = old.plan_id)`. The trigger must then fire for every deleted member row, not only for co-organisers.
2. **A direct `update plans set organiser_id = <co-organiser>` leaves the member role behind.**
   - Where: `g2_04:34-43`.
   - Reproduced (R9): the update clears `co_organiser_id`, but that person's `plan_members.role` stays `co_organiser`. `plans_sync_co_organiser` fires only when `co_organiser_id` is in the SET list.
   - Effect: a later co-organiser cannot be named, because `plan_members_one_co_organiser` would clash.
   - The API's path sets the role first, so it is not affected.
   - Fix: in `g2_co_not_organiser`, when it clears the column, also `update public.plan_members set role = 'organiser' where plan_id = new.id and user_id = new.organiser_id and role = 'co_organiser'`.
3. **The API hands the plan to the first-joined member, not to the co-organiser first.**
   - Where: `apps/api/src/modules/plans/routes.ts:369-371`.
   - Spec 1.4 says the co-organiser comes first. The database now allows that path, but the API takes the co-organiser only when they joined first.
   - Fix: order by `(role = 'co_organiser') desc, (state = 'out'), created_at, user_id`.
4. **Finding 5 still has a gap under concurrency (by reading).**
   - Where: `g2_04:168-176`.
   - Two inserts in parallel each miss the other's uncommitted row, so both stay live.
   - Fix: take `pg_advisory_xact_lock(hashtextextended(new.user_id::text || new.action || new.target_id::text, 0))` at the start of `g2_approval_one_live`. A unique partial index cannot be used, because a stop is an update.
5. **Migration order on other branches (information).**
   - `oracle/b44v` and `oracle/pllomount` both add `20261205140000_*`. If this branch merges first, theirs land before an already-applied version, and `supabase db push` then needs `--include-all`.
   - `oracle/pltrend` has `20261204130000_pltrend_01_trending_now.sql`, the same version as main's `g2_01`.
   - Not caused by this fix. Merge owners should rename those files.

## Evidence (commands)

```
git diff --stat origin/main...HEAD                  # 6 files, as the hand-over says
git ls-remote origin | wc -l                        # 533 refs; per-branch git ls-tree for migrations >= 20261205140000
docker exec supabase_db_tonightly psql -U postgres -d postgres -X -f /tmp/g2c1/<with|without>/<test>.sql
# combined file: begin; create extension if not exists pgtap; [migration]; <test minus begin/rollback>; rollback;
# compare: grep -E '^ (not ok|ok) [0-9]+|ERROR:' | strip numbers and paths | sort | diff   -> no difference in 23 files
# cleanup: snapshot of extensions, schemas, functions, constraint, row counts, migrations before = after
```
