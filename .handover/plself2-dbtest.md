Status: finished
Model and effort I ran as: fable (Fable 5.2), medium

READ THIS FIRST: the check-in follow-up passes every test when it sits on `origin/main` (7cf1cff): API suite 330 of 330, pgTAP 2667 of 2667. It does NOT pass on this branch as it stands (26 API tests fail), and that is not a fault in the work: this branch's base (12413b1) is older than `main` and lacks the three G2 migrations that self booking needs (`20261204130000_g2_01`, `..130100_g2_02`, `..130200_g2_03`; they give the `handed_off` booking state and the `booking_selfcheck` timer). I may not add them here (outside my file list, and no merging). So merge this work into `main`; do not test or ship this branch on its own base.

What I did: copied the 16 files from `origin/oracle/plself2-checkin2-mac` (05c85b1) with `git checkout`, unchanged (no merge). Ran pgTAP and the API suite on my own database (`tonightly_plself2_dbtest`, dropped afterwards). When the branch-base run failed, I ran the same tests on a throwaway copy of `origin/main` with the 3 files that differ from main laid over it (scratchpad, removed afterwards).

Files changed (all copied unchanged from 05c85b1):
- apps/api/src/modules/approvals/gate.ts, standing.ts
- apps/api/src/modules/bookings/self/README.md, access.ts, binder.ts, contract.ts, desk.ts, index.ts, routes.ts
- apps/api/test/contract/approvals-standing.test.ts, bookings-self-checkin.test.ts, bookings-self-helpers.ts, bookings-self.test.ts
- packages/contracts/src/bookings.ts
- supabase/migrations/20261205120000_g4_01_self_booking.sql
- supabase/tests/g4_self_booking_test.sql
- .handover/plself2-dbtest.md
Against `origin/main` only 3 of them differ: `bookings/self/routes.ts` (+22/-1), `bookings-self-checkin.test.ts` (new, +177), `bookings-self.test.ts` (+3). The other 13 are identical to main.
Wiring files touched: none

Tests run and result:

A. On `origin/main` (7cf1cff) plus the 3 differing files, own database built from main's 48 migrations. This is the result that counts.
- `supabase test db --db-url .../tonightly_plself2_dbtest` (whole pgTAP suite, includes `g4_self_booking_test.sql`): pass.
  `Files=23, Tests=2667 ... Result: PASS`
- `heavy -- pnpm turbo run lint typecheck test --filter=@tonightly/api --filter=@tonightly/contracts --env-mode=loose --continue`: pass.
  `Tasks: 8 successful, 8 total`
  api: `Test Files 29 passed (29)`, `Tests 330 passed (330)`; lint and typecheck with no output.
  contracts: `Test Files 2 passed (2)`, `Tests 11 passed (11)`.
- Lean, `heavy -- pnpm turbo run lint typecheck test --filter='...[origin/main]' --env-mode=loose --continue`: pass. Scope was `@tonightly/api` only. `Tasks: 5 successful, 5 total` (same api run as above, from cache: 330 passed).

B. On this branch as it stands (base 12413b1, 44 migrations). Not a usable result, kept for the record.
- pgTAP: `g4_self_booking_test.sql` ok. `001_coverage_test.sql` fails 1 of 1408 (test 11, "service-only tables are not granted to anyone": `plan_night`, `upload_links`). Those two tables come from the older `b42_01` migration, not from this work; on main the same test passes. `Files=21, Tests=2391 ... Result: FAIL`.
- API suite: 26 tests fail in the three self-booking files (`bookings-self.test.ts` 13 of 22, `approvals-standing.test.ts` 3 of 15, `bookings-self-checkin.test.ts` 10 of 20). Each is `POST /plans/:id/bookings/self: expected 201, got 400 "That value is not allowed"`: the database refuses the `handed_off` state and the `booking_selfcheck` timer because the G2 migrations are missing. contracts: `Tests 8 passed (8)`.
- Lean on this branch: the filter `...[origin/main]` picks 15 packages (the base is far behind main), ran past the 10-minute limit and showed 3 failures in packages this work does not touch: analytics (`missing buzz_label_shown`, base is behind the docs), ui-web and ui-native (one 5-second test timeout each, under load). None is in api or contracts.

Admin `test:db` not run: this work changes nothing in `apps/admin` (that line of the brief looks left over from another brief, as do `pltrend_001` and "the new schedule test").

| Finding | Change | Test |
|---|---|---|
| 1. Suite could not run on the Mac | Ran it here on main plus this work: 330 of 330 | whole `apps/api` suite |
| 2. Check-in rules (In only, 60 min before to 4 h after, not on a closed plan) | none by me (Mac lane's code, unchanged) | `bookings-self-checkin.test.ts`, 20 of 20 |
| 3. Three older check-in tests needed the table time moved to now | none by me (Mac lane's 3 lines) | `bookings-self.test.ts`, 22 of 22 |
| 4. This branch's base lacks the G2 migrations (minor: affects this branch only, not main) | none; noted | run B above |

Self-check against the brief:
- "The full API suite ran here and passes (pasted counts)": true on `origin/main` plus this work (run A: 29 files, 330 tests, all pass). Not true on this branch's own base (run B), for the reason at the top.
- "The lean run passes (pasted counts)": true on `origin/main` plus this work (run A: 5 of 5 tasks). On this branch's own base it does not finish clean (run B).

Known limits:
- Run A used a copy of main with uncommitted files laid over it, not a commit. A merge of this branch into main gives the same tree for those files (13 identical, 3 changed).
- The Mac lane said attempt 1 saw 2 known failures (`wiring2.test.ts`, `privacy.test.ts`). Neither failed here on main.
- The Mac lane's doc notes still stand: `bookings/self/README.md` line 13 and the header of `packages/contracts/src/bookings.ts` still say any approved member may check in.

What is left or risky:
- Merge into `main` (the Mac lane's branch or this one; same 3 changed files). After the merge the suite should show 330 passed.
- My first API run was started without `TEST_DB_NAME`, so the test set-up rebuilt the shared default `tonightly_api_test` once (about 16:14 server time). Every API run rebuilds it anyway, but a session testing on it in that minute may have seen one failed run.
- From the Mac lane, unchanged: a cancelled plan leaves its self booking `handed_off` (noted for G3).

## Founder said
- 2026-12-03 14:08 UTC: "The Fable limit has reset: carry on with your brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: the brief says never push; his words win, so I pushed this branch (`oracle/plself2-dbtest-a2`) and nothing else.
