Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/test/contract/plans-cancel.test.ts:390-392 r1 major 1. The "from booked with an agent booking: refuses and nothing changes" fixture now inserts `confirmed_by = 'venue'` and `confirmed_slot = p.slot`, so `bookings_check` accepts the confirmed booking and the test reaches the code.
   - The refusal it hits is the agent-booking one in `reopenLoop` (apps/api/src/modules/plans/close.ts:111). A booked plan with a live non-self-route booking throws `bookingSheet()` (close.ts:42-43: 409 `conflict`, "...goes through the booking sheet"). The test asserts exactly that code and the words "booking sheet" (:403-404), which no other 409 in `reopenLoop` carries. The other 409s are `plan_closed`, or `conflict` with the rsvp wording.
   - "Nothing changes" is still asserted on the whole snapshot (plan status and version, bookings, timers, lock changes, sent counts; :393-405).
   - The fix diff changes only those two lines of the insert and adds the fix1b hand-over. No assertion or product file changed.
Tests: pass

Checked: oracle/plg3r at 9fd6559b (fix diff 01f349ab..9fd6559b; code change 0d782f36).

Run on this Mac. The worktree of 9fd6559b had a fresh `pnpm install --frozen-lockfile`, and geo and huddle-engine were built. Tests ran with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`, the shared local test database built from main e5260c04:
- `timeout 900 npx vitest run test/contract/plans-cancel.test.ts test/contract/plans.test.ts test/contract/plan-rules.test.ts test/contract/bookings-self.test.ts`: `Test Files 4 passed (4)`, `Tests 75 passed (75)`, the same as fix1b's count.
- `npx vitest run test/contract/plans-cancel.test.ts -t "agent booking"`: `Test Files 1 passed (1)`, `Tests 2 passed | 18 skipped (20)`. The pattern matches the case above and one other agent-booking case in the file.
Note: the test database carries main's migrations (main is 11 migration files ahead of this branch's base). oracle/plg3r adds no migration of its own, so the extra ones only add to the schema.
