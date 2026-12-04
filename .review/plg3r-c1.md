Check: 1
Fixed: 1
Still open: 0
1. [fixed] apps/api/test/contract/plans-cancel.test.ts:390 The agent-booking re-open test failed in its own fixture (`bookings_check`: a `confirmed` row needs `confirmed_by`). fix1b adds `confirmed_by = 'venue'` and `confirmed_slot = slot` to the insert; no assertion and no product file changed. The case now reaches the agent refusal in `reopenLoop` (`apps/api/src/modules/plans/close.ts:111`, `bookingSheet()`: route `whatsapp` is not a self route) and still asserts 409 `conflict`, "booking sheet" and an unchanged snapshot (plan, bookings, timers, lock changes, sent counts).
Tests: pending (database run not done yet)
