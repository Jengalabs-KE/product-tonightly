/**
 * The booking timers (B29 part 3; plan/03 8.3; DESIGN.md "Timers (8.3), as data").
 *
 * Every machine timer is a `job_timers` row: `kind` is the timer's job kind, `target_id` the booking and
 * `expected_version` the timer's own number (`timerSeq` when it was scheduled), never the booking's
 * version. The worker's sweep turns a due row into a `booking.timer` job; this handler finds the
 * machine's timer by that number and runs `timer_fired` (a queued send gets fresh 8.1 facts first).
 * A timer the machine no longer holds (cancelled, or the state moved on) does nothing: the row ends
 * `ignored`. A fired row ends `fired` (or `refused`).
 *
 * The sweep fires a row when the database clock says it is due. The machine is given that due time
 * as "now" if the API's clock is a little behind, so a timer is never lost to clock skew.
 */
import type { Deps } from "../../deps";
import type { JobHandler } from "../../worker/handlers";
import { runBooking } from "./store";
import { TIMERS } from "../../../../../services/agents/src/booking/state-machine";

export const BOOKING_TIMER_JOB = "booking.timer";

/**
 * The job kinds the agent's own requests use. `booking_selfcheck` (G4's self routes) and
 * `hold_confirm_by` (G8's holds) stay with their owners until they run those bookings on the machine.
 */
export const BOOKING_TIMER_KINDS = [
  "booking_queued_send", "booking_send_retry", "booking_followup", "booking_noreply", "booking_hardstop",
  "booking_counter_reminder", "counter_expiry", "booking_clarify", "booking_not_delivered", "booking_ask_window", "booking_complete",
] as const;

export async function fireBookingTimer(deps: Deps, timerRowId: string): Promise<Record<string, unknown>> {
  return runBooking(deps, null, async (x) => {
    const [t] = await x.tx<{ id: string; kind: string; targetId: string; expectedVersion: number | null }[]>`
      select id, kind, target_id, expected_version from public.job_timers where id = ${timerRowId}`;
    if (!t) return { skipped: "no_timer" };
    const end = (result: string) => x.tx`update public.job_timers set result = ${result}, fired_at = coalesce(fired_at, now()), updated_at = now() where id = ${t.id}`;
    const b = await x.store.load(t.targetId);
    if (!b) {
      await end("not_agent");
      return { skipped: "not_agent" };
    }
    const mt = b.timers.find((m) => m.expectedVersion === t.expectedVersion && TIMERS[m.kind].jobKind === t.kind);
    if (!mt) {
      await end("ignored");
      return { bookingId: b.id, outcome: "ignored", state: b.state };
    }
    const real = x.rt.now();
    const due = new Date(mt.dueAt);
    const now = real.getTime() < due.getTime() ? due : real;
    const reports = await x.executor.fireTimer(b.id, mt.id, now);
    const outcome = reports[0]?.outcome ?? "ignored";
    await end(outcome === "moved" || outcome === "stayed" ? "fired" : outcome);
    return { bookingId: b.id, kind: mt.kind, outcome, state: reports.at(-1)?.state ?? b.state };
  });
}

export const bookingJobHandlers: Record<string, JobHandler> = {
  [BOOKING_TIMER_JOB]: (deps, job) => fireBookingTimer(deps, String(job.payload.timerId ?? "")),
};
