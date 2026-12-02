Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Copied attempt 1's work (claude/plself2-checkin-a1-33pxbv) into this branch in one commit (no merge), then added the three one-line fixes to the older tests in `bookings-self.test.ts` (no assertion changed).
Check-in now needs: the person is In, the table time is inside the window (60 min before to 4 h after, named constants `CHECK_IN_OPENS_BEFORE_MS` / `CHECK_IN_CLOSES_AFTER_MS` in `routes.ts`), and the plan is not cancelled, expired or happened.
Ran on the server's real Supabase image (own database, G2 migrations from oracle/p11schema in a scratch folder only): full API suite is green.
Files changed:
- Brought in from attempt 1 (which had brought most from oracle/plself): apps/api/src/modules/approvals/{gate,standing}.ts; apps/api/src/modules/bookings/self/** (README, access, binder, contract, desk, index, routes); apps/api/test/contract/{approvals-standing,bookings-self-checkin,bookings-self-helpers,bookings-self}.test|ts; packages/contracts/src/bookings.ts; supabase/migrations/20261205120000_g4_01_self_booking.sql; supabase/tests/g4_self_booking_test.sql
- Edited here (Step 3): apps/api/test/contract/bookings-self.test.ts (3 lines added)
- .handover/plself2-checkin2.md
Wiring files touched: none
Tests run and result (own database tonightly_plself2_ck on the supabase_db_tonightly container, TEST_DB_REUSE=1, via the heavy gate):
- pnpm install --frozen-lockfile: ok (ERR_PNPM_IGNORED_BUILDS message only).
- Built @tonightly/huddle-engine and @tonightly/geo (tsc, ok). @tonightly/contracts has no build script in this repo (source only), so nothing to build.
- pnpm --filter @tonightly/api typecheck: pass (`tsc --noEmit`, no output).
- pnpm --filter @tonightly/api lint: pass (`eslint .`, no output).
- Full API suite (`vitest run` in apps/api): `Test Files  22 passed (22)` / `Tests  255 passed (255)`. Attempt 1 saw 2 other failures (wiring2 storage.buckets, privacy guest list) on its hand-made database; on the real Supabase image they pass, so none are red.
- SQL tests (supabase/tests/*.sql): not run (no SQL changed here).
Self-check against the brief:
- Person not In is refused: true. bookings-self-checkin.test.ts has "a member whose answer is maybe / out / invited is refused (403)", "a person not In is refused on an unanswered booking too", and the 404 case for strangers. Suite green.
- Before and after the window, each edge: true. Same file: 121 min / 61 min / 5 days early refused; 59 min early works; 4 h 1 min and 1 day late refused; 3 h 59 min late works; window follows the confirmed time.
- Closed or called-off plan refused: true. Same file: cancelled / expired / happened plans give 409 plan_closed, including a confirmed table and a plan cancelled through the real route.
- Normal check-in still works: true. "a member who is In checks in", "the organiser is In and checks in too", plus 10 and 59 minutes ahead.
- Older self-booking tests pass: true. bookings-self.test.ts passes in the full run (the three Step 3 lines move the table time to now).
- Hand-over says Status: finished: yes, committed on this branch. Not pushed (server rule: the orchestrator reads the folder).
Known limits:
- Window uses the server clock at the tap; edges tested at 59/61 and 239/241 minutes, not to the second.
- Not-In means state is not 'in' (invited, maybe, out are refused). Web guests are refused by the binder (403 guest_not_allowed), as before.
- Error codes are the contract's existing ones (forbidden, plan_closed, conflict); the app tells "too early" from "too late" only by message. A new code needs packages/contracts/src/common.ts, which is not on this part's list.
- Docs not updated (not on this part's list or left on purpose): apps/api/src/modules/bookings/self/README.md line 13 (check-in row) and the header comment in packages/contracts/src/bookings.ts ("Check in: any approved member") still describe the old rule. They should say "a member who is In, from 60 minutes before the table to 4 hours after, and not on a closed plan".
What is left or risky:
- G2 migrations (20261203140000_g2_01, 20261203140100_g2_02) are not on main; the G4 migration and its tests need them, so oracle/p11schema must merge first or together.
- Not done, from review round 2 for G3: end the live booking when a plan is cancelled (cancelPlan leaves a self booking handed_off). This part only stops check-in from completing it.
- Review round 1 minors other than the two closed here were not touched.
Blocked on (only if blocked): not blocked.

## Founder said
nothing
