# Hand-over: G2 schema review and fix (B51), Mac

Status: finished (fix round 1, independent check CLEAN)
Branch: `oracle/g2schema-mac`, cut from main `7eff3f8a`.
Written: 4 Dec 2026, on the Mac. Review: `.review/g2-schema-r1.md` (fresh review, round 1: 1 blocker, 2 majors, 12 minors). This review replaces the planned deeper review of the merged G2 schema (`25899032`).

## What changed

- New migration `supabase/migrations/20261205150000_g2_04_review_fixes.sql` (sorts after main's newest, `20261205130000`):
  - Finding 1 (blocker): `bookings_hold_has_plan` dropped; "a hold belongs to a plan" is checked on insert in `private.g2_booking_scope`. Deleting a plan with a hold (any state) now works, so `private.delete_account` and the 12-month sweep no longer fail.
  - Finding 2 (major): `plans.co_organiser_id` follows `plan_members`: cleared when the co-organiser leaves or changes role (`plan_members_co_organiser_left`), and when they become the organiser (`plans_co_not_organiser`). The hand-over to the co-organiser in `plans/routes.ts` now succeeds.
  - Finding 3 (major): `use_standing_approval` refuses `hold_release` and `booking_cancel_on_swap` when the booking has "Deposit paid"; `g2_repick_ask_guard` refuses asks when a standing booking of the plan has it (`private.g2_plan_deposit_paid`).
  - Finding 5 (minor): a new standing approval stops the older live one of the same person, action and booking (`user_approvals_one_live`).
- New test `supabase/tests/g2_review_fixes_test.sql` (21 checks): hold without a plan still refused; plan with a released hold deleted; `delete_account` of an organiser with a live hold; hand-over to the co-organiser; a co-organiser who leaves cannot approve a swap cancel; Deposit paid stops the gate and re-pick asks; a retried tap leaves one live approval, usable once.
- Finding 15 (part): `supabase/README.md` and `apps/api/src/modules/bookings/self/README.md` now name the real migration files. The G4 migration's header comment still names the old file names; it is left as is so an applied migration does not change.

## Tests run (local database, Mac, each file in one transaction, rolled back)

- `g2_review_fixes_test` 19 of 19, `g2_group_loop_test` 132 of 132, `g2_holds_approvals_test` 88 of 88, `g4_self_booking_test` 42 of 42 pass with the new migration.
- Every other pgTAP file was run with and without the new migration: the same failures in both (001, 002, 004, 005, 007, 012, 014, b32; they come from the local run setup, e.g. pgTAP's own tables created inside the transaction, and from the local database state). No new failure.
- Not run here: the API suite against a database (server, rule 11). No API test uses standing approvals or the co-organiser.

## Open items (minors, not fixed; for G3, G4 and G8 owners)

4. The standing gate is looser than 2.3 and 2.4: `hold_confirm` should need `state = 'held'`; compare with the booking's current place and slot; read the booking and its replacement `for share`; store and check `replacement_booking_id` on a swap approval; `hold_confirm` capped at the old K7 after an extend.
6. The organiser's "Stop" should stop the co-organiser's swap approval too.
7. No database rule on the new booking states (`released` only for holds; no move out of `released`, `expired`, `no_reply`); the copied crew, organiser and night go stale after a hand-over.
8. Can't reasons kept 12 months (private needs go after 30 days); the data export includes `plan_guests.token_hash`.
9. Re-pick asks accepted before the lock and from people who are out or not yet approved.
10. The guest page does not use `private.guest_plan_card`; it shows and accepts votes on withdrawn pitches, lets unapproved guests vote, and lets a party link add guest rows.
11. Missing indexes (`plan_cants (plan_id)`, `plan_slot_answers (plan_id, slot_id)`, the user foreign keys, `bookings.replaces_booking_id`, `bookings.crew_id`, `plans.repeat_of_plan_id`); `bookings_one_hold_per_plan` is redundant.
12. `votes` and `plan_slot_answers` have no primary key; the vote key blocks quick re-pick votes (G3).
13. Editing slots deletes everyone's slot answers.
14. Guests cannot suggest a place (`pitches` has no guest column).
15. Tests: the coverage test's stranger check has no G2 rows in its fixture.

## Independent check (`.review/g2-schema-c1.md`): CLEAN

Blocker and both majors fixed, reproduced against the review's scenarios (42 own checks). Same pgTAP failure set with and without the migration; nothing left behind. Its new minor 1 is fixed after the check: an organiser or co-organiser who leaves or steps down has their unused standing approvals on the plan's bookings stopped (`g2_co_organiser_left`; 2 more checks in the test, 21 of 21; g2 loop 132, holds 88, g4 42, 003 96 pass; 012 keeps its one failure from main, "a takedown open past 24 hours is reported as late").

Open from the check (minors):
- C2. A direct `update plans set organiser_id = <co-organiser>` leaves their member role `co_organiser` (the API sets the role first, so it is not hit there).
- C3. The API hands the plan to the first joiner, not the co-organiser first (`apps/api/src/modules/plans/routes.ts:372`, spec 1.4): order by `(role = 'co_organiser') desc`. For G3.
- C4. Two identical taps at the same moment may both stay live: take an advisory lock in `g2_approval_one_live`.
- C5. Timestamp clashes on other branches: `oracle/b44v` and `oracle/pllomount` both use `20261205140000`; `oracle/pltrend` reuses `20261204130000` (main's `g2_01`). Rename at their merge.

## Founder said

nothing
