# bookings (owned by B29)

B29 (booking agent) puts the booking routes here, on top of `services/agents/src/booking`.
Part 1 (rules and design) is done: the state machine and the 8.1 rules are pure code in
`services/agents/src/booking/` (`state-machine.ts`, `rules.ts`). Parts 2 and 3, and the file list for
this folder, are in `services/agents/src/booking/DESIGN.md`. `bookings/self/` belongs to G4 and
`bookings/hold/` to G8; B29 owns the rest.

- The tap: the app calls `POST /approvals` (`modules/approvals`) when the organiser taps Send request. The tool that sends must call `useApproval` from `modules/approvals/gate.ts` with exactly the details it is about to send, in the same transaction as the send record. For a request queued until 09:00 (plan/03 8.1), the approval is spent at the tap, with the queued `booking_messages` row.
- Every state change goes through `next()` in `services/agents/src/booking/state-machine.ts`. Routes and timer handlers build one event and perform the actions it returns, in one transaction with the `state_version` check.
- Timers: insert `job_timers` rows (`booking_followup`, `booking_noreply`, `booking_hardstop`, `counter_expiry`, and the seven new kinds listed in DESIGN.md, which need a migration) and add their kinds to `TIMER_JOBS` in `worker/handlers.ts` with a handler. The sweep only fires kinds it has a handler for. A cancelled timer gets `fired_at` and `result = 'cancelled'`.
- Write order for audit chains: `booking_events`, then `payment_events`, then `agent_actions`, then `audit_log` (supabase/README). `booking_messages` rows are written with the send, before `agent_actions`.
