/**
 * The desk hand-off (B29 part 3; plan/03 section 8, "human_review"; DESIGN.md "Part 3").
 *
 * When the machine asks for the desk (`hand_to_desk`: an unclear reply, a deposit marked paid at the
 * hard stop, a seventh message, a confirm that did not reach the venue...), the store adds a desk item
 * to the booking (`agent_memory.desk`) and writes `booking.desk_handoff` to the audit log. The desk
 * reads the open items here and answers through the machine:
 *
 * - Confirm: a person heard the venue's yes (`desk_confirm`): `confirmed`, `confirmed_by = 'human'`.
 * - Decline: the venue said no (`desk_decline`): `declined`, re-plan.
 * - Resume: hand it back to wait for the venue (`desk_resume`).
 * - Close: nothing to change (an alarm on a table that stands); the items are closed.
 *
 * Each answer closes the booking's open items when the machine accepts it. A refused answer (the
 * booking moved on) is 409 and closes nothing.
 *
 * B21's desk screen still calls its own SQL function `private.admin_booking_resolve`, which moves the
 * state without the machine. Until B21 moves the screen to these routes, the store's loader rebuilds
 * a `confirmed` booking from `confirmed_slot` (store.ts, `reconcile`).
 */
import type { Deps } from "../../deps";
import { notFound } from "../../lib/errors";
import type { AuthInfo } from "../../lib/http";
import { agentHandler, type AgentHandlers } from "./binder";
import { bookingResponse, refusedError } from "./routes";
import { readRow, runBooking, WakeRefused } from "./store";
import { ApiError } from "../../lib/errors";
import type { BookingEvent } from "../../../../../services/agents/src/booking/state-machine";
import type { StepReport } from "../../../../../services/agents/src/booking/executor";

async function deskStep(deps: Deps, user: AuthInfo, bookingId: string, event: BookingEvent | null, outcome: string) {
  let reports: StepReport[] = [];
  try {
    reports = await runBooking(deps, user.userId, async (x) => {
      const row = await readRow(x.tx, bookingId);
      if (!row?.agentMemory) throw notFound("No such booking.");
      const now = x.rt.now();
      const r = event ? await x.executor.dispatch(bookingId, event, now) : [];
      if (!r[0] || r[0].outcome !== "refused") await x.closeDesk(bookingId, user.userId, outcome, now);
      return r;
    });
  } catch (e) {
    if (e instanceof WakeRefused) throw new ApiError(409, "conflict", "A newer attempt for this Plan is open.");
    throw e;
  }
  const first = reports[0] ?? null;
  if (first?.outcome === "refused") throw refusedError(first.reason);
  return bookingResponse(deps, bookingId, first);
}

export const agentDeskHandlers: AgentHandlers = {
  agentDeskList: agentHandler("agentDeskList", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<{
      id: string; bookingId: string; planId: string | null; placeId: string; code: string; state: string; version: number;
      slot: Date; partySize: number; reason: string; since: string;
    }[]>`
      select d.item ->> 'id' as id, b.id as booking_id, b.plan_id, b.place_id, b.code, b.state, b.state_version as version,
             b.requested_slot as slot, b.party_size, d.item ->> 'reason' as reason, d.item ->> 'at' as since
        from public.bookings b, jsonb_array_elements(b.agent_memory -> 'desk') as d(item)
       where b.agent_memory is not null and d.item ->> 'closedAt' is null
       order by d.item ->> 'at', b.id
       limit 200`);
    return {
      items: rows.map((r) => ({
        id: r.id, bookingId: r.bookingId, planId: r.planId, placeId: r.placeId, code: r.code,
        state: r.state as never, version: r.version, slot: new Date(r.slot).toISOString(), partySize: r.partySize,
        reason: r.reason, since: new Date(r.since).toISOString(),
      })),
    };
  }),
  agentDeskConfirm: agentHandler("agentDeskConfirm", ({ deps, user, params }) => deskStep(deps, user, params.bookingId, { type: "desk_confirm" }, "confirmed")),
  agentDeskDecline: agentHandler("agentDeskDecline", ({ deps, user, params }) => deskStep(deps, user, params.bookingId, { type: "desk_decline" }, "declined")),
  agentDeskResume: agentHandler("agentDeskResume", ({ deps, user, params }) => deskStep(deps, user, params.bookingId, { type: "desk_resume" }, "resumed")),
  agentDeskClose: agentHandler("agentDeskClose", ({ deps, user, params }) => deskStep(deps, user, params.bookingId, null, "closed")),
};
