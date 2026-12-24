/**
 * The desk route for holds and changes (G4; plan/12 K24 and section 2.3 "Who watches").
 *
 * The organiser asks; a person on the desk handles it. This route only records the ask, with the
 * time it was asked and its alarm 15 minutes later (both from the database clock). It sends nothing
 * to a venue or a person, writes no notification, timer or message, and no agent acts. The hold
 * agent and the desk console are G8's; they read this queue.
 */
import { refuseAdultBooking } from "../../../lib/age";
import { isoReq } from "../../../lib/db";
import { ApiError, bad, notFound } from "../../../lib/errors";
import { mayContact, requireMadeUp } from "../../../lib/venue-guard";
import { organiserPlan } from "./access";
import { selfHandler, type SelfHandlers } from "./binder";
import { FINAL_STATES } from "./routes";

interface DeskRow {
  id: string;
  planId: string;
  bookingId: string | null;
  kind: "hold" | "change";
  placeId: string;
  requestedSlot: Date;
  partySize: number;
  note: string | null;
  askedAt: Date;
  alarmAt: Date;
  status: "open" | "handled" | "dropped";
}

const deskOut = (d: DeskRow) => ({
  id: d.id,
  planId: d.planId,
  bookingId: d.bookingId,
  kind: d.kind,
  placeId: d.placeId,
  slot: isoReq(d.requestedSlot),
  partySize: d.partySize,
  note: d.note,
  askedAt: isoReq(d.askedAt),
  alarmAt: isoReq(d.alarmAt),
  status: d.status,
});

export const deskHandlers: SelfHandlers = {
  askDesk: selfHandler("askDesk", async ({ deps, user, params, body }) => {
    const row = await deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      if (["cancelled", "expired", "happened"].includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      if (new Date(body.slot).getTime() <= Date.now()) throw bad("The table time has passed.");
      if (body.kind === "hold") {
        if (body.bookingId) throw bad("A hold request does not name a booking.");
        if (plan.status === "booked") throw new ApiError(409, "conflict", "This Plan already has a table.");
      } else {
        if (!body.bookingId) throw bad("A change request names the booking it changes.");
        const [b] = await tx<{ state: string }[]>`select state from public.bookings where id = ${body.bookingId} and plan_id = ${plan.id}`;
        if (!b) throw notFound("No such booking.");
        if (b.state !== "confirmed" && (FINAL_STATES as readonly string[]).includes(b.state))
          throw new ApiError(409, "conflict", "This booking has ended. Nothing to change.");
      }
      const [place] = await tx<{ id: string }[]>`select id from public.places where id = ${body.placeId} and listing_status <> 'removed' and private.place_open_to_plan(id, ${plan.id})`;
      if (!place) throw notFound("No such place.");
      await requireMadeUp(deps, tx, place.id); // pt4
      if (body.kind === "hold") await refuseAdultBooking(tx, plan.id, user.userId, place.id);
      const [open] = await tx<{ id: string }[]>`select id from public.booking_desk_requests
        where plan_id = ${plan.id} and kind = ${body.kind} and status = 'open'`;
      if (open) throw new ApiError(409, "conflict", "The desk already has this request. They will be in touch.");
      const [d] = await tx<DeskRow[]>`
        insert into public.booking_desk_requests (plan_id, booking_id, kind, place_id, requested_slot, party_size, note, asked_by, alarm_at)
        values (${plan.id}, ${body.bookingId ?? null}, ${body.kind}, ${place.id}, ${body.slot}::timestamptz, ${body.partySize},
                ${body.note ?? null}, ${user.userId}, now() + interval '15 minutes')
        returning id, plan_id, booking_id, kind, place_id, requested_slot, party_size, note, asked_at, alarm_at, status`;
      await tx`select private.log('desk_request.created', 'booking_desk_requests', ${d!.id}, ${tx.json({ planId: plan.id, kind: body.kind })})`;
      return d!;
    });
    return { deskRequest: deskOut(row), nothingSent: true as const };
  }),

  deskQueue: selfHandler("deskQueue", async ({ deps, user, query }) => {
    const rows = await deps.db.service(user.userId, async (tx) => {
      const all = await tx<DeskRow[]>`
      select id, plan_id, booking_id, kind, place_id, requested_slot, party_size, note, asked_at, alarm_at, status
        from public.booking_desk_requests where status = ${query.status}
       order by alarm_at, id limit 200`;
      // pt4: a person at the desk is not handed a real venue to ring while testers are on.
      const out: DeskRow[] = [];
      for (const d of all) if (await mayContact(deps, tx, d.placeId)) out.push(d);
      return out;
    });
    return { requests: rows.map(deskOut) };
  }),
};
