# bookings (owned by B29)

Empty on purpose. B29 (booking agent, Fable) puts the booking routes here, on top of `services/agents/src/booking`.

- The tap: the app calls `POST /approvals` (`modules/approvals`) when the organiser taps Send request. The tool that sends must call `useApproval` from `modules/approvals/gate.ts` with exactly the details it is about to send, in the same transaction as the send record.
- Timers: insert `job_timers` rows (`booking_followup`, `booking_noreply`, `booking_hardstop`, `counter_expiry`) and add their kinds to `TIMER_JOBS` in `worker/handlers.ts` with a handler. The sweep only fires kinds it has a handler for.
- Write order for audit chains: `booking_events`, then `payment_events`, then `agent_actions`, then `audit_log` (supabase/README).
