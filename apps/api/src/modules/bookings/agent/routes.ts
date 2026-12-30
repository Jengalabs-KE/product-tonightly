/**
 * Tilly books (pb5; F9, F14, F24), on demo venues only.
 *
 * - Tilly recommends places it can book and prepares a request (`tillyBookingSuggest`). It books nothing.
 * - The organiser drafts the request (`draftTillyBooking`), sees every detail, taps: the app records the
 *   tap with `POST /approvals` using the `approvalDetails.booking_send` this API returned, then calls
 *   `sendTillyBooking` with that approval's id. Only then does the agent message the (demo) venue.
 * - The venue's statuses and answers arrive through the worker (`jobs.ts`); every member of the plan
 *   sees the live status (`getTillyBooking`); only the organiser gets the buttons.
 * - A new tap (send, the other time, cancel) is checked by the booking machine and spent with
 *   `useApproval`, in the same transaction as the send it allowed.
 */
import { refuseAdultBooking, saidUnder18 } from "../../../lib/age";
import { anyPause, bookingOffLine, OFF, pausesOn } from "../../../lib/agent-pause";
import { ApiError, bad, notFound } from "../../../lib/errors";
import { useApproval as spendApproval, type ApprovalAction } from "../../approvals/gate";
import { lockPlanRow } from "../../plans/engine";
import { requireMember, requireOrganiser } from "../../plans/read";
import { headCountOf } from "../../plans/card";
import { tillyBooking as TB } from "../../ask/agents";
import { enforceMayBook } from "../self/trust";
import { agentHandler, type AgentHandlers } from "./binder";
import {
  approvalDetailsFor, AGENT_FREE_FOR_DRAFT, contextFor, deskHasOne, insertDraft, latestAgentBooking, loadAgentBooking, presentBooking, runAgentEvent,
  type AgentRow, type bookingOut,
} from "./store";
import { tableWantedAgain } from "./jobs";
import { holdOf } from "../handoff";
import type { Tx } from "../../../lib/db";
import { venueWord } from "./venue-word";
import type { Deps } from "../../../deps";
import { requireMadeUp, venueGuardOn, venueVerdicts } from "../../../lib/venue-guard";

const HOUR = 3600_000;
const WINDOW_MS = 30 * 60_000;
const CLOSED = ["cancelled", "expired", "happened"];

interface DemoPlace {
  placeId: string;
  name: string;
  kind: string;
  area: string | null;
  pricePerHeadMinor: number | null;
  currency: string | null;
  tags: string[];
}

/** The places Tilly may book now: the demo venues still listed, without the 18+ ones for someone who said they are under 18.
 *  With testers on, only those the guard lets it contact. */
async function demoPlaces(deps: Deps, tx: Tx, userId: string): Promise<DemoPlace[]> {
  const young = await saidUnder18(tx, userId);
  const rows = await tx<DemoPlace[]>`
    select p.id as place_id, p.name, coalesce(p.subcategory, p.category) as kind, a.name as area,
           p.price_per_head_minor, p.currency,
           coalesce((select array_agg(replace(t.slug, '-', '_') order by t.slug) from public.place_tags pt
                       join public.tags t on t.id = pt.tag_id where pt.place_id = p.id), '{}') as tags
      from public.demo_venues d join public.places p on p.id = d.place_id
      left join public.areas a on a.id = p.area_id
     where p.listing_status <> 'removed' ${young ? tx`and coalesce(p.age_limit, 0) < 18` : tx``}
     order by p.name`;
  if (!venueGuardOn(deps)) return rows;
  const ok = await venueVerdicts(tx, rows.map((r) => r.placeId));
  return rows.filter((r) => ok.get(r.placeId) === true);
}

/** The approval record the machine checks, read from the database. Never trusted from the app. */
async function approvalRecord(tx: Tx, id: string, userId: string, bookingId: string): Promise<TB.ApprovalRecord | null> {
  const [a] = await tx<{ id: string; userId: string; action: TB.ApprovalAction; targetTable: "bookings"; targetId: string; details: TB.ApprovalDetails; expiresAt: Date; usedAt: Date | null }[]>`
    select id, user_id, action, target_table, target_id, details, expires_at, used_at from public.user_approvals
     where id = ${id} and user_id = ${userId} and target_table = 'bookings' and target_id = ${bookingId}`;
  if (!a) return null;
  return { ...a, expiresAt: a.expiresAt.toISOString(), usedAt: a.usedAt ? a.usedAt.toISOString() : null };
}

const DESK_HAS_ONE = "Our desk is still working on your last request for this plan. Withdraw it first, or wait for their answer.";

/** Why the machine refused, in words the organiser can act on. */
function refusalMessage(reason: string | undefined): string {
  const r = reason ?? "";
  if (r === "desk_has_one") return DESK_HAS_ONE;
  if (r === "plan_moved:over") return "This plan is called off or over, so there is no table to ask for.";
  if (r === "plan_moved:booked") return "This plan already has a table. Cancel it first.";
  if (r === "plan_moved:voting") return "The group is choosing again. Pick the place first, then ask for the table.";
  if (r === "plan_moved:changed") return "Your plan's place or time changed since we asked this venue. Withdraw this request, then ask again.";
  // Before "used" below, which "paused" ends with.
  if (/agent_paused/.test(r)) return OFF.booking;
  // By staff, or because the venue wrote something nobody has read yet.
  if (/venue_paused/.test(r)) return OFF.bookingVenue;
  if (r === "venue_reading") return OFF.bookingReading;
  if (/city_paused/.test(r)) return OFF.bookingCity;
  if (/expired/.test(r)) return "That tap has expired. Check the details and tap again.";
  if (/used/.test(r)) return "That tap was already used. Tap again.";
  if (/details_mismatch|wrong_/.test(r) || /no_approval/.test(r)) return "The details changed since you tapped. Check them and tap again.";
  if (/too_close/.test(r)) return "It's less than 2 hours to the table, too close to ask the venue. Call them, or walk in.";
  if (/counter_hold_ended/.test(r)) return "The venue's hold on that time has ended.";
  if (/another_attempt_active|another_hold_active/.test(r)) return "There is already a booking on the go for this plan.";
  if (/attempt_limit/.test(r)) return "Tilly has asked three places for this plan. Book the next one yourself, or ask our desk.";
  if (/no_opt_in|venue/.test(r)) return "Tilly can't message this venue now.";
  return "That can't be done now.";
}

/** Another group's reply is with the reader for these seconds: the same tap works in a minute. */
async function orReading(tx: Tx, placeId: string, ctx: TB.SendContext, reason: string): Promise<string> {
  return /venue_paused/.test(reason) && !anyPause(ctx.pauses) && (await venueWord(tx, placeId)).reading ? "venue_reading" : reason;
}

/** Runs one organiser event on a booking; spends a fresh tap only when the machine used it. */
async function organiserEvent(
  tx: Tx, planId: string, bookingId: string, userId: string,
  build: (row: AgentRow, ctx: TB.SendContext) => Promise<{ event: TB.BookingEvent; tap?: { id: string; action: ApprovalAction; details: TB.ApprovalDetails } }>,
  { withdrawing = false }: { withdrawing?: boolean } = {},
) {
  const plan = await lockPlanRow(tx, planId, true);
  await requireOrganiser(tx, plan, userId);
  const row = await loadAgentBooking(tx, planId, bookingId, true);
  // pf25: two people never act on one booking. While the desk has it, the organiser can only call it off.
  if ((await holdOf(tx, row.id)).withDesk && !withdrawing)
    throw new ApiError(409, "conflict", "Our desk is handling this booking. We'll tell you what the venue says.");
  const ctx = await contextFor(tx, row);
  const { event, tap } = await build(row, ctx);
  const r = await runAgentEvent(tx, row, event, { cause: "user", by: userId, freshApprovalId: tap?.id });
  // Refused: answered after the commit, so the refusal stays in the log (approvals/gate.ts).
  if (r.first.outcome === "refused") return { refused: await orReading(tx, row.placeId, ctx, r.first.reason ?? "") };
  if (tap) {
    // Spent once, in this transaction, with exactly the details the machine checked. A step that
    // logged a refusal for this tap (its message was blocked) leaves it unspent.
    const blocked = r.steps.some((s) => s.result.actions.some((a) => a.type === "log_refusal" && a.approvalId === tap.id));
    if (!blocked) {
      const gate = await spendApproval(tx, { approvalId: tap.id, userId, action: tap.action, targetTable: "bookings", targetId: row.id, details: tap.details });
      if (!gate.ok) throw new ApiError(409, "conflict", refusalMessage("details_mismatch"));
    }
  }
  return { booking: await presentBooking(tx, r.row, true) };
}

/** The route's answer once the transaction has committed: the booking, or the refusal as a 409. */
function afterCommit(r: { booking: ReturnType<typeof bookingOut> } | { refused: string }) {
  if ("refused" in r) throw new ApiError(409, "conflict", refusalMessage(r.refused));
  return r;
}

export const tillyBookingHandlers: AgentHandlers = {
  tillyBookablePlaces: agentHandler("tillyBookablePlaces", async ({ deps, user }) => {
    const places = await deps.db.service(user.userId, (tx) => demoPlaces(deps, tx, user.userId));
    return { places: places.map((p) => ({ placeId: p.placeId, name: p.name, kind: p.kind, area: p.area, pricePerHeadMinor: p.pricePerHeadMinor, currency: p.currency ?? "KES", demo: true as const })) };
  }),

  tillyBookingSuggest: agentHandler("tillyBookingSuggest", async ({ deps, user, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      let defaults: { partySize?: number; slot?: string } | undefined;
      let city = "nairobi";
      if (body.planId) {
        await requireMember(tx, body.planId, user.userId);
        const plan = await lockPlanRow(tx, body.planId, false);
        city = plan.citySlug ?? city;
        // Members and guests who are in, as on every booking screen.
        defaults = { partySize: Math.min(Math.max((await headCountOf(tx, plan)).total, 1), 40), ...(plan.wStart ? { slot: plan.wStart.toISOString() } : {}) };
      }
      const paused = await pausesOn(tx, "booking", { city });
      if (anyPause(paused)) return { reply: bookingOffLine(paused), picks: [], draft: null, missing: [], needsTap: true as const };
      const venues = (await demoPlaces(deps, tx, user.userId)).map((v) => ({ ...v, currency: v.currency ?? "KES" }));
      const s = TB.suggestBooking({ text: body.text, venues, now: new Date(), defaults });
      return {
        reply: s.reply,
        picks: s.picks.map((p) => ({ placeId: p.placeId, name: p.name, why: p.why })),
        draft: s.draft,
        missing: s.missing,
        needsTap: true as const,
      };
    });
  }),

  getTillyBooking: agentHandler("getTillyBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const plan = await lockPlanRow(tx, params.planId, false);
      const row = await latestAgentBooking(tx, params.planId);
      return { booking: row ? await presentBooking(tx, row, plan.organiserId === user.userId) : null };
    });
  }),

  draftTillyBooking: agentHandler("draftTillyBooking", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, plan, user.userId);
      if (CLOSED.includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      if (plan.status === "booked") throw new ApiError(409, "conflict", "This Plan already has a table. Cancel it first.");
      // Like G4: a table is asked for once the plan has its pick.
      if (plan.status !== "locked" && plan.status !== "booking") throw new ApiError(409, "conflict", "Pick the place first, then Tilly can ask for a table.");
      const [demo] = await tx<{ placeId: string }[]>`select d.place_id from public.demo_venues d join public.places p on p.id = d.place_id
        where d.place_id = ${body.placeId} and p.listing_status <> 'removed'`;
      if (!demo) throw notFound("Tilly can't book that place yet. Book it yourself.");
      await requireMadeUp(deps, tx, body.placeId); // pt4: a listed venue with a contact outside the reserved range
      await refuseAdultBooking(tx, plan.id, user.userId, demo.placeId);
      const paused = await pausesOn(tx, "booking", { placeId: body.placeId });
      if (anyPause(paused)) throw new ApiError(409, "conflict", bookingOffLine(paused));
      const slot = new Date(body.slot);
      if (slot.getTime() < Date.now() + 2 * HOUR) throw bad("The table must be at least 2 hours away for Tilly to ask the venue.");
      if (slot.getTime() > Date.now() + 90 * 24 * HOUR) throw bad("The table must be within 90 days.");
      const windowFrom = body.windowFrom ? new Date(body.windowFrom) : new Date(slot.getTime() - WINDOW_MS);
      const windowTo = body.windowTo ? new Date(body.windowTo) : new Date(slot.getTime() + WINDOW_MS);
      if (!(windowFrom.getTime() <= slot.getTime() && slot.getTime() <= windowTo.getTime()) || windowTo.getTime() - windowFrom.getTime() > 4 * HOUR)
        throw bad("The window must hold the table time and be at most 4 hours long.");

      await enforceMayBook(tx, user.userId, plan.id, false);
      // A failed request the desk has taken on is still being worked on: they may already have a yes by phone.
      if (await deskHasOne(tx, plan.id)) throw new ApiError(409, "conflict", DESK_HAS_ONE);
      // One live attempt per plan: an open one must be withdrawn first (the machine's own rule, 8.1 row 5).
      const [live] = await tx<{ id: string; state: string; agent: boolean }[]>`select id, state, agent_memory is not null as agent from public.bookings
        where plan_id = ${plan.id} and state not in ${tx(AGENT_FREE_FOR_DRAFT as unknown as string[])} for update`;
      if (live && live.agent && live.state === "draft") {
        // A draft never sent is replaced by the new one: nothing was at the venue.
        const old = await loadAgentBooking(tx, plan.id, live.id, true);
        await runAgentEvent(tx, old, { type: "withdraw", reason: "organiser" }, { cause: "user", by: user.userId });
      } else if (live) {
        throw new ApiError(409, "conflict", "There is already a booking on the go for this plan. Withdraw it first.");
      }
      // Attempts count the requests that went out (a replaced draft does not).
      const [count] = await tx<{ n: number }[]>`select count(*)::int as n from public.bookings where plan_id = ${plan.id}
        and agent_memory is not null and (agent_memory ->> 'messagesSent')::int > 0`;
      const attempt = (count?.n ?? 0) + 1;
      if (attempt > TB.MAX_ATTEMPTS_PER_PLAN)
        throw new ApiError(409, "conflict", refusalMessage("attempt_limit"));

      const row = await insertDraft(tx, {
        planId: plan.id, placeId: body.placeId, userId: user.userId, attempt,
        details: {
          placeId: body.placeId, slot: slot.toISOString(), windowFrom: windowFrom.toISOString(), windowTo: windowTo.toISOString(),
          partySize: body.partySize, tableName: body.tableName, notes: body.notes?.length ? body.notes : null,
        },
      });
      return { booking: await presentBooking(tx, row, true) };
    });
  }),

  sendTillyBooking: agentHandler("sendTillyBooking", async ({ deps, user, params, body }) => {
    return afterCommit(await deps.db.service(user.userId, (tx) =>
      organiserEvent(tx, params.planId, params.bookingId, user.userId, async (row, ctx) => {
        if (row.state !== "draft") throw new ApiError(409, "conflict", "This request was already sent.");
        const approval = await approvalRecord(tx, body.approvalId, user.userId, row.id);
        // Someone may have said it since the draft was made.
        await refuseAdultBooking(tx, params.planId, user.userId, row.placeId);
        if (!approval || approval.action !== "booking_send") throw new ApiError(409, "conflict", refusalMessage("no_approval"));
        return { event: { type: "approve", approval, ctx }, tap: { id: approval.id, action: "booking_send", details: approvalDetailsFor(row.agentMemory).booking_send! } };
      })));
  }),

  answerTillyCounter: agentHandler("answerTillyCounter", async ({ deps, user, params, body }) => {
    return afterCommit(await deps.db.service(user.userId, (tx) =>
      organiserEvent(tx, params.planId, params.bookingId, user.userId, async (row, ctx) => {
        if (!body.accept) return { event: { type: "decline_counter" } };
        // Paused: the yes could not reach the venue, so it is not taken. Declining and withdrawing still work.
        if (anyPause(ctx.pauses)) throw new ApiError(409, "conflict", bookingOffLine(ctx.pauses));
        // The same when the venue said stop to another group, or wrote something nobody has read yet.
        const open = TB.checkVenueOptIn(ctx.venue);
        if (!open.ok) throw new ApiError(409, "conflict", refusalMessage(await orReading(tx, row.placeId, ctx, open.reason)));
        const details = approvalDetailsFor(row.agentMemory).counter_accept;
        if (!details) throw new ApiError(409, "conflict", "There's no other time to take.");
        const approval = await approvalRecord(tx, body.approvalId, user.userId, row.id);
        if (!approval || approval.action !== "counter_accept") throw new ApiError(409, "conflict", refusalMessage("no_approval"));
        return { event: { type: "accept_counter", approval }, tap: { id: approval.id, action: "counter_accept", details } };
      })));
  }),

  keepWaitingTillyBooking: agentHandler("keepWaitingTillyBooking", async ({ deps, user, params }) => {
    return afterCommit(await deps.db.service(user.userId, (tx) =>
      organiserEvent(tx, params.planId, params.bookingId, user.userId, async () => ({ event: { type: "keep_waiting" } }))));
  }),

  withdrawTillyBooking: agentHandler("withdrawTillyBooking", async ({ deps, user, params }) => {
    return afterCommit(await deps.db.service(user.userId, (tx) =>
      organiserEvent(tx, params.planId, params.bookingId, user.userId, async (row) => {
        // "No longer needed" is not true when the plan has, or asks for, a table there that night by another way.
        const wanted = await tableWantedAgain(tx, row);
        return { event: { type: "withdraw", reason: "organiser", ...(wanted ? { tellVenue: false as const } : {}) } };
      },
        { withdrawing: true })));
  }),

  cancelTillyBooking: agentHandler("cancelTillyBooking", async ({ deps, user, params, body }) => {
    return afterCommit(await deps.db.service(user.userId, (tx) =>
      organiserEvent(tx, params.planId, params.bookingId, user.userId, async (row) => {
        const details = approvalDetailsFor(row.agentMemory).booking_cancel;
        if (!details) throw new ApiError(409, "conflict", "Only a confirmed table can be cancelled.");
        const approval = await approvalRecord(tx, body.approvalId, user.userId, row.id);
        if (!approval || approval.action !== "booking_cancel") throw new ApiError(409, "conflict", refusalMessage("no_approval"));
        return { event: { type: "cancel", approval }, tap: { id: approval.id, action: "booking_cancel", details } };
      })));
  }),
};
