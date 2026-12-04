Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/test/contract/plans-cancel.test.ts:390 The agent-booking re-open test failed in its own fixture (`bookings_check`: a `confirmed` row needs `confirmed_by`). fix1b adds `confirmed_by = 'venue'` and `confirmed_slot = slot` to the insert; no assertion and no product file changed. The case now reaches the agent refusal in `reopenLoop` (`apps/api/src/modules/plans/close.ts:111`, `bookingSheet()`: route `whatsapp` is not a self route) and still asserts 409 `conflict`, "booking sheet" and an unchanged snapshot (plan, bookings, timers, lock changes, sent counts). Run by name: `Tests 2 passed | 18 skipped (20)`. With `close.ts:111` disabled locally (reverted) the case fails with "expected 409 conflict, but the call succeeded", so it tests that line. Four database files: `Test Files 4 passed (4)`, `Tests 75 passed (75)`.
Tests: pass
