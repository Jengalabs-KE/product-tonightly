/**
 * A guest's pitch (plan/19 1.1): the member's rules of `addLoopPitch`, for a `plan_guests` row. The
 * caller (guests routes) has checked the link and the token and holds the plan and guest rows.
 */
import { checkPlace, inMemberIds, v2 } from "@tonightly/huddle-engine";
import type { GuestSuggest } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, conflict, forbidden } from "../../lib/errors";
import { flagsOf, loadPlanState, lockPlanRow, pitchGone, type PlanRow } from "../plans/engine";
import { loadCards } from "../plans/from-request";
import { askLimitChecks } from "../plans/list";
import { queueLockCheck } from "../plans/routes";
import { suggestionsCloseAt } from "../plans/timers";
import { canMakeRoom, makeRoomOnList } from "./room";

export interface PitchingGuest {
  id: string;
  state: "invited" | "in" | "out";
  joinApproved: boolean;
}

const OPEN = ["gathering", "voting"];
const oneShape = (row: PlanRow) => row.shape === "rsvp" || row.shape === "pick_time";
const maxPlaces = (row: PlanRow) =>
  oneShape(row) ? 1 : row.mode === "simple" ? v2.LIMITS.simpleOptionsMax : v2.LIMITS.openListMax;
/** Only the open vote swaps a place out when its list is full (plan/12 1.5). */
const swaps = (row: PlanRow) => row.mode === "open" && maxPlaces(row) === v2.LIMITS.openListMax;
const organiserOnly = (row: PlanRow) => oneShape(row) || (row.mode === "simple" && row.settings.suggest_another !== true);
const suggestionsClosed = (row: PlanRow, now: number) => {
  const at = suggestionsCloseAt(row);
  return at !== undefined && now >= at;
};

/** What the guest card says about suggesting, for a guest or a visitor who has not joined. */
export async function guestSuggestState(tx: Tx, planId: string, guest: PitchingGuest | null): Promise<GuestSuggest> {
  const row = await lockPlanRow(tx, planId, false);
  if (!OPEN.includes(row.status)) return "closed";
  if (organiserOnly(row)) return "organiser";
  // As the add call: a removed or hidden option takes no room on the list, but a guest's own still
  // counts as their one suggestion.
  const [n] = await tx<{ now: number; listed: number; mine: number }[]>`
    select (extract(epoch from now()) * 1000)::float8 as now,
           count(*) filter (where not ${pitchGone(tx, "pitches")})::int as listed,
           count(*) filter (where guest_id = ${guest?.id ?? null})::int as mine
      from public.pitches where plan_id = ${planId} and status = 'active'`;
  if (suggestionsClosed(row, n!.now)) return "closed";
  if (guest?.state === "out") return "out";
  if (n!.mine > 0) return "used";
  if (n!.listed >= maxPlaces(row) && !(swaps(row) && (await canMakeRoom(tx, planId, guest?.id ?? null)))) return "full";
  return "open";
}

export async function addGuestPitch(
  tx: Tx,
  planId: string,
  guest: PitchingGuest,
  body: { placeId?: string; eventId?: string },
): Promise<{ id: string }> {
  const target = body.placeId ?? body.eventId!;
  const [live] = body.placeId
    ? await tx<{ ok: boolean }[]>`select private.place_is_live(${target}::uuid) as ok`
    : await tx<{ ok: boolean }[]>`select private.event_is_live(${target}::uuid) as ok`;
  if (!live?.ok) throw new ApiError(404, "not_listed", "That place or event isn't listed.");
  // As the member's path: an ended or cancelled event, or a closed place, is not added.
  await loadCards(tx, [body.placeId ? { placeId: body.placeId } : { eventId: body.eventId! }], Date.now(), true);
  const state = await loadPlanState(tx, planId, { forUpdate: true, withProfiles: true, placesFor: [target] });
  const row = state.row;
  if (!OPEN.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is decided or closed. Changes are off.");
  if (!guest.joinApproved) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
  if (guest.state === "out") throw new ApiError(409, "plan_closed", "You said you can't make it. Say you're in to suggest a place.");
  if (oneShape(row)) throw conflict("conflict", "This plan's place is set by the organiser.");
  if (row.mode === "simple" && row.settings.suggest_another !== true)
    throw forbidden("In Simple mode the organiser offers the places. Pick one of them.");
  if (suggestionsClosed(row, state.now))
    throw new ApiError(409, "plan_closed", "Suggestions are closed. The organiser can still add a place.");
  const [mine] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.pitches where plan_id = ${planId} and guest_id = ${guest.id} and status = 'active'`;
  if (mine!.n >= 1) throw new ApiError(409, "pitch_limit", "You can suggest one place.");
  if (state.poolRows.some((p) => p.targetId === target))
    throw new ApiError(409, "already_pitched", "Someone already pitched that. Vote for it instead.");
  const max = maxPlaces(row);
  if (state.poolRows.length >= max) {
    if (!swaps(row)) throw new ApiError(409, "pool_full", `The list is full (${max} places).`);
    const room = await makeRoomOnList(tx, planId, { guestId: guest.id });
    if (room.how === "ask_organiser")
      throw new ApiError(409, "pool_full", "The list is full. Ask the organiser to make room for your place.");
  }
  const place = state.places!.find((p) => p.id === target);
  const ins = new Set(inMemberIds(state.plan));
  const members = state.profiles!.filter((p) => ins.has(p.id));
  const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
  // Group-level words only, read by members. Nothing of this goes back to the guest.
  const filter = place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [], unknowns: [] };
  const [created] = await tx<{ id: string }[]>`
    insert into public.pitches (plan_id, place_id, event_id, guest_id, by_tilly, source, hard_limit_flags)
    values (${planId}, ${body.placeId ?? null}, ${body.eventId ?? null}, ${guest.id}, false, 'search',
            ${tx.json({ flags: flagsOf(filter.failures, filter.unknowns) })})
    returning id`;
  if (row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${planId}`;
  if (row.mode === "open") await askLimitChecks(tx, planId);
  await queueLockCheck(tx, planId);
  return { id: created!.id };
}
