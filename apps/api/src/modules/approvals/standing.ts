/**
 * Standing approvals with limits (G4; plan/12 section 2.4, the brief's "standing approvals").
 *
 * The organiser sets three limits for a plan's booking: group size, spend a head and a time window
 * for the table. A booking inside every limit goes through without another tap; outside any limit
 * the organiser is asked (`approvalNeeded` on the booking, then POST .../approve). With no live
 * standing approval, the organiser's own tap on the booking sheet is the approval.
 *
 * Every check runs here on the server with the service key. Only the organiser may set, stop or
 * approve: web guests are refused by the route binder, members who are not the organiser get 403,
 * people outside the plan (and its crew) get 404 and learn nothing. The database repeats the
 * organiser rule (supabase/migrations/*_g4_01_self_booking.sql), so a bug here cannot get round it.
 */
import type { Tx } from "../../lib/db";
import { isoReq } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import type { SelfHandlers } from "../bookings/self/binder";
import { selfHandler } from "../bookings/self/binder";
import { organiserPlan, memberPlan } from "../bookings/self/access";
import type { LimitReason } from "../bookings/self/contract";

export interface StandingRow {
  id: string;
  planId: string;
  maxPartySize: number;
  maxSpendPerHeadMinor: number;
  currency: string;
  earliest: Date;
  latest: Date;
  createdAt: Date;
}

/** The plan's live standing approval: not stopped, and its window has not passed. */
export async function liveStandingApproval(tx: Tx, planId: string): Promise<StandingRow | null> {
  const [row] = await tx<StandingRow[]>`
    select id, plan_id, max_party_size, max_spend_per_head_minor, currency, earliest, latest, created_at
      from public.booking_standing_approvals
     where plan_id = ${planId} and stopped_at is null and latest > now()`;
  return row ?? null;
}

export interface BookingAsk {
  partySize: number;
  /** The spend a head to check, or null when nobody knows it. */
  spendPerHeadMinor: number | null;
  /** The currency of that spend. */
  currency: string | null;
  slot: Date;
}

/** Which limits a booking is outside of. Empty: inside every limit. */
export function outsideLimits(sa: StandingRow, ask: BookingAsk): LimitReason[] {
  const reasons: LimitReason[] = [];
  if (ask.partySize > sa.maxPartySize) reasons.push("party_size");
  if (ask.spendPerHeadMinor === null || ask.currency === null || ask.currency !== sa.currency) reasons.push("spend_unknown");
  else if (ask.spendPerHeadMinor > sa.maxSpendPerHeadMinor) reasons.push("spend_per_head");
  const t = ask.slot.getTime();
  if (t < sa.earliest.getTime() || t > sa.latest.getTime()) reasons.push("time_window");
  return reasons;
}

/**
 * The gate the booking routes call. `through`: the booking goes ahead now (inside a standing approval,
 * or none is set and the organiser tapped it themselves). `ask`: the organiser must say yes first.
 */
export async function checkStanding(
  tx: Tx,
  planId: string,
  ask: BookingAsk,
): Promise<{ through: true; standingApprovalId: string | null } | { through: false; reasons: LimitReason[] }> {
  const sa = await liveStandingApproval(tx, planId);
  if (!sa) return { through: true, standingApprovalId: null };
  const reasons = outsideLimits(sa, ask);
  if (reasons.length === 0) return { through: true, standingApprovalId: sa.id };
  return { through: false, reasons };
}

function out(sa: StandingRow) {
  return {
    id: sa.id,
    planId: sa.planId,
    maxPartySize: sa.maxPartySize,
    maxSpendPerHeadMinor: sa.maxSpendPerHeadMinor,
    currency: sa.currency,
    earliest: isoReq(sa.earliest),
    latest: isoReq(sa.latest),
    createdAt: isoReq(sa.createdAt),
  };
}

const CLOSED = ["cancelled", "expired", "happened"];

export const standingApprovalHandlers: SelfHandlers = {
  getStandingApproval: selfHandler("getStandingApproval", async ({ deps, user, params }) => {
    const sa = await deps.db.service(user.userId, async (tx) => {
      await memberPlan(tx, params.planId, user.userId);
      return liveStandingApproval(tx, params.planId);
    });
    return { standingApproval: sa ? out(sa) : null };
  }),

  setStandingApproval: selfHandler("setStandingApproval", async ({ deps, user, params, body }) => {
    const sa = await deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      if (CLOSED.includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      if (Date.parse(body.latest) <= Date.now()) throw new ApiError(400, "bad_request", "The window has already passed.");
      // A new tap replaces the live one: stop it first (one live per plan).
      await tx`update public.booking_standing_approvals set stopped_at = now()
                where plan_id = ${plan.id} and stopped_at is null`;
      const [row] = await tx<{ id: string }[]>`
        insert into public.booking_standing_approvals (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
        values (${plan.id}, ${user.userId}, ${body.maxPartySize}, ${body.maxSpendPerHeadMinor}, ${body.currency},
                ${body.earliest}::timestamptz, ${body.latest}::timestamptz)
        returning id`;
      await tx`select private.log('standing_approval.set', 'booking_standing_approvals', ${row!.id}, ${tx.json({ planId: plan.id })})`;
      return (await liveStandingApproval(tx, plan.id))!;
    });
    return { standingApproval: out(sa) };
  }),

  stopStandingApproval: selfHandler("stopStandingApproval", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const rows = await tx<{ id: string }[]>`
        update public.booking_standing_approvals set stopped_at = now()
         where plan_id = ${plan.id} and stopped_at is null returning id`;
      for (const r of rows)
        await tx`select private.log('standing_approval.stopped', 'booking_standing_approvals', ${r.id}, ${tx.json({ planId: plan.id })})`;
    });
    return { ok: true as const };
  }),
};
