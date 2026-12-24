import { addPitch, checkPlace, inMemberIds, pitchesLeft, v2, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import { eventStatusWord } from "@tonightly/contracts";
import { refuseAdultTarget } from "../../lib/age";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { headCountOf } from "../plans/card";
import { flagsOf, isLoop, isOpen, loadPlanState, lockPlanRow } from "../plans/engine";
import { isIDecide, noVoteHere } from "../plans/i-decide-state";
import { loadCards, readActivities, targetOf } from "../plans/from-request";
import { advisePlanPlaces, hiddenAreas } from "../advisory/apply";
import { askRuntime } from "../ask/runtime";
import { groupChecks, searchOpenFirst } from "../ask/suggest";
import { FIRST_CATEGORIES, planAsksNightlife } from "../../../../../packages/ranking/src/index";
import { pitchIdeasFrom } from "../places/picks";
import { askLimitChecks } from "../plans/list";
import { makeRoomOnList } from "./room";
import { requireMember, requireOpen } from "../plans/read";
import { suggestionsCloseAt } from "../plans/timers";
import { withTableStatus } from "./table-status";
import { queueLateCheck, queueLockCheck } from "../plans/routes";

interface PitchRow {
  id: string;
  placeId: string | null;
  eventId: string | null;
  byTilly: boolean;
  note: string | null;
  source: "search" | "feed" | "saved" | "right_now" | "link_paste" | "tilly";
  reason: string | null;
  hardLimitFlags: { flags?: unknown };
  status: "active" | "replaced" | "withdrawn";
  pitchedBy: string | null;
  guestFirstName: string | null;
  createdAt: Date;
  tName: string | null;
  tCategory: string | null;
  tAreaId: string | null;
  tPriceBand: number | null;
  tPriceMinor: number | null;
  tCurrency: string | null;
  tStartsAt: Date | null;
  tLabel: "verified" | "found" | "unconfirmed" | null;
  tEventStatus: string | null;
  tPlaceStatus: string | null;
  tAgeLimit: number | null;
  tCheckedAt: Date | null;
}

const toPitch = (r: PitchRow, mine: Set<string>) => ({
  id: r.id,
  placeId: r.placeId,
  eventId: r.eventId,
  activityId: null as string | null,
  byTilly: r.byTilly,
  note: r.note,
  source: r.source,
  reason: r.reason,
  flags: Array.isArray(r.hardLimitFlags?.flags) ? (r.hardLimitFlags.flags as unknown[]).filter((x): x is string => typeof x === "string") : [],
  status: r.status,
  target: r.tName
    ? {
        name: r.tName,
        category: r.tCategory ?? "other",
        areaId: r.tAreaId,
        priceBand: r.tPriceBand,
        pricePerHeadMinor: r.tPriceMinor,
        currency: r.tCurrency,
        startsAt: r.tStartsAt ? isoReq(r.tStartsAt) : null,
        label: r.tLabel,
        eventStatus: r.tEventStatus,
        placeStatus: r.tPlaceStatus,
        ageLimit: r.tAgeLimit,
        checkedAt: r.tCheckedAt ? isoReq(r.tCheckedAt) : null,
      }
    : null,
  pitchedBy: r.pitchedBy,
  guestName: r.guestFirstName,
  mine: mine.has(r.id),
  createdAt: isoReq(r.createdAt),
});

/**
 * Pitches as a member sees them: through plan_pitches, which hides who pitched unless allowed, with
 * the place or event read under its own public policy (only live listings come back).
 */
async function readPitches(tx: Tx, planId: string, ids?: string[]) {
  return tx<PitchRow[]>`
    select x.id, x.place_id, x.event_id, x.by_tilly, x.note, x.source, x.reason, x.hard_limit_flags, x.status, x.pitched_by,
           x.guest_first_name, x.created_at, coalesce(p.name, e.title) as t_name, coalesce(p.category, e.category) as t_category,
           p.area_id as t_area_id, p.price_band as t_price_band,
           coalesce(p.price_per_head_minor, e.price_from_minor) as t_price_minor, coalesce(p.currency, e.currency) as t_currency,
           e.starts_at as t_starts_at, e.label as t_label, e.status as t_event_status, p.status as t_place_status,
           greatest(p.age_limit, e.age_limit, vp.age_limit)::int as t_age_limit,
           case when p.id is not null then p.last_verified else e.last_checked end as t_checked_at
      from public.plan_pitches x
      left join public.places p on p.id = x.place_id
      left join public.events e on e.id = x.event_id
      left join public.places vp on vp.id = e.place_id
     where x.plan_id = ${planId} ${ids ? tx`and x.id = any(${ids}::uuid[])` : tx`and x.status = 'active'`}
     order by x.created_at, x.id`;
}

/** The flags that come from someone's own needs. They stay as they were when the place was pitched: worked
 * out again, a change would show the group whose need changed. */
const PERSONAL_FLAGS = new Set(["doesn't fit everyone's needs", "needs not confirmed for everyone"]);

/**
 * U8: hours and group size are worked out now, for the Plan's time and size now. The stored ones are from
 * the day the place was pitched: the hours, the time or the group may have changed since.
 */
async function withFactsNow<P extends ReturnType<typeof toPitch>>(tx: Tx, planId: string, pitches: P[]): Promise<P[]> {
  const said = pitches.map((p) => {
    // U2: a cancelled, postponed or sold-out event says so first, on every screen that shows flags.
    const word = eventStatusWord(p.target?.eventStatus);
    return word ? { ...p, flags: [word, ...p.flags] } : p;
  });
  const targets = said.map((p) => p.placeId ?? p.eventId ?? p.activityId).filter((x): x is string => !!x);
  if (targets.length === 0) return said;
  const state = await loadPlanState(tx, planId, { placesFor: targets });
  const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
  // The number the plan is decided on: a group-loop Plan counts guests and a count set by hand, an older one only members.
  const groupSize = isLoop(state.row) ? (await headCountOf(tx, state.row)).total : inMemberIds(state.plan).length;
  const byId = new Map(state.places!.map((p) => [p.id, p] as const));
  return said.map((p) => {
    const place = byId.get(p.placeId ?? p.eventId ?? p.activityId ?? "");
    if (!place) return p;
    // No members: only facts about the place come out, never anyone's need.
    const f = checkPlace({ ...place, adultsOnly: false }, { members: [], groupSize, window });
    return { ...p, flags: [...p.flags.filter((x) => PERSONAL_FLAGS.has(x) || x === eventStatusWord(p.target?.eventStatus)), ...flagsOf(f.failures, f.unknowns)] };
  });
}

/**
 * Fills in the pitches that hold a thing to do. The app roles cannot read pitches.activity_id, so this
 * runs on the service connection, on pitches the caller has already read through plan_pitches. A hidden
 * or taken-down one keeps a null target.
 */
async function withActivities<P extends ReturnType<typeof toPitch>>(tx: Tx, pitches: P[]): Promise<P[]> {
  const bare = pitches.filter((p) => !p.placeId && !p.eventId).map((p) => p.id);
  if (bare.length === 0) return pitches;
  const rows = await tx<{ id: string; activityId: string; title: string; category: string; areaId: string; priceMinor: number | null; priceMax: number | null; currency: string | null; ageLimit: number | null }[]>`
    select x.id, x.activity_id, a.title, a.kind as category, a.area_id, a.price_min_minor as price_minor, a.price_max_minor as price_max, a.currency, greatest(a.age_limit, pl.age_limit) as age_limit
      from public.pitches x join public.activities a on a.id = x.activity_id left join public.places pl on pl.id = a.place_id
     where x.id = any(${bare}::uuid[])`;
  const listed = new Set((await readActivities(tx, rows.map((r) => r.activityId))).filter((a) => a.listed).map((a) => a.id));
  const byPitch = new Map(rows.map((r) => [r.id, r] as const));
  return pitches.map((p) => {
    const a = byPitch.get(p.id);
    if (!a) return p;
    const target = listed.has(a.activityId)
      ? { name: a.title, category: a.category, areaId: a.areaId, priceBand: null, pricePerHeadMinor: a.priceMinor == null ? null : Number(a.priceMinor), currency: a.currency, startsAt: null, label: null, eventStatus: null, placeStatus: null, ageLimit: a.ageLimit, priceMaxMinor: a.priceMax == null ? null : Number(a.priceMax) }
      : null;
    return { ...p, activityId: a.activityId, target };
  });
}

/** Which of the Plan's pitches are the caller's own (their own data; never other people's). */
async function myPitchIds(tx: Tx, planId: string, userId: string): Promise<Set<string>> {
  const rows = await tx<{ id: string }[]>`select id from public.pitches where plan_id = ${planId} and pitched_by = ${userId}`;
  return new Set(rows.map((r) => r.id));
}

const REJECTIONS: Record<string, ApiError> = {
  not_in_plan: new ApiError(404, "not_found", "No such Plan."),
  cant_make_it: new ApiError(409, "plan_closed", "You said you can't make it. Say you're in to pitch."),
  limit_reached: new ApiError(409, "pitch_limit", "You've used all your pitches for this Plan."),
  duplicate: new ApiError(409, "already_pitched", "Someone already pitched that. Vote for it instead."),
  pool_full: new ApiError(409, "pool_full", "The Plan has 12 pitches already. Vote on those."),
  bad_source: new ApiError(400, "bad_request", "That pitch source is not allowed."),
};

/** Only what is listed can be pitched. Service key only. */
async function requireListed(tx: Tx, body: { placeId?: string; eventId?: string; activityId?: string }): Promise<void> {
  // A thing to do is checked by loadCards alone (live, with a source).
  if (!body.activityId) {
    const [live] = body.placeId
      ? await tx<{ ok: boolean }[]>`select private.place_is_live(${body.placeId}::uuid) as ok`
      : await tx<{ ok: boolean }[]>`select private.event_is_live(${body.eventId!}::uuid) as ok`;
    if (!live?.ok) throw new ApiError(404, "not_listed", "That place or event isn't listed.");
  }
  // Same rule as a plan made from an Ask: an ended or cancelled event or a closed place cannot be pitched (409, no row).
  await loadCards(tx, [body.activityId ? { activityId: body.activityId } : body.placeId ? { placeId: body.placeId } : { eventId: body.eventId! }], Date.now(), true);
}

/**
 * Adds a place, event or thing to do to a group-loop Plan (plan/12 1.0, 04 step 5). Simple mode: the organiser
 * or co-organiser offers 2 or 3 options (members only when "Suggest another" is on, one each). The
 * open vote: up to 6 places; members suggest 1 each, the organiser fills the rest. Shapes B and D
 * have one place. New places join the list and earlier votes stay. Service key only.
 */
export async function addLoopPitch(
  tx: Tx,
  planId: string,
  userId: string,
  body: { placeId?: string; eventId?: string; activityId?: string; source: "search" | "feed" | "saved" | "right_now" | "link_paste"; note?: string },
): Promise<{ id: string; replacedPitchId: string | null; allowance: { limit: number; used: number; left: number } }> {
  const target = targetOf(body);
  await requireListed(tx, body);
  await refuseAdultTarget(tx, userId, body);
  const state = await loadPlanState(tx, planId, { forUpdate: true, withProfiles: true, placesFor: [target] });
  const m = await requireMember(tx, planId, userId);
  const row = state.row;
  // An RSVP plan takes its one place while it is being set up (before the lock at share).
  if (!isOpen(row.status)) throw new ApiError(409, "plan_closed", "This Plan is decided or closed. Changes are off.");
  if (m.state === "out") throw REJECTIONS.cant_make_it!;
  const host = userId === row.organiserId || userId === row.coOrganiserId;
  const max = row.shape === "rsvp" || row.shape === "pick_time" ? 1 : row.mode === "simple" ? v2.LIMITS.simpleOptionsMax : v2.LIMITS.openListMax;
  if (!host) {
    if (row.shape === "rsvp" || row.shape === "pick_time") throw new ApiError(409, "conflict", "This plan's place is set by the organiser.");
    if (row.mode === "simple" && row.settings.suggest_another !== true)
      throw new ApiError(403, "forbidden", "In Simple mode the organiser offers the places. Pick one of them.");
    // K3: friends stop suggesting 30 minutes before the cutoff (at the cutoff when it is under 45 minutes away).
    // The organiser and co-organiser can still add a place.
    const closesAt = suggestionsCloseAt(row);
    if (closesAt !== undefined && state.now >= closesAt)
      throw new ApiError(409, "plan_closed", "Suggestions are closed. The organiser can still add a place.");
    const [mine] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.pitches where plan_id = ${planId} and pitched_by = ${userId} and status = 'active'`;
    if (mine!.n >= 1) throw new ApiError(409, "pitch_limit", "You can suggest one place.");
  }
  const used = Math.min(max, state.poolRows.length + 1);
  if (state.poolRows.some((p) => p.targetId === target)) throw REJECTIONS.duplicate!;
  let replacedPitchId: string | null = null;
  if (state.poolRows.length >= max) {
    const full = new ApiError(409, "pool_full", max === 1 ? "This plan has its one place already." : `The list is full (${max} places).`);
    // Only the open vote swaps (plan/12 1.5): Simple mode and the one-place shapes keep their limit.
    if (row.mode !== "open" || max !== v2.LIMITS.openListMax) throw full;
    // A 7th place takes the room of the lowest concierge pick with no In, else the person's own
    // oldest. With neither the organiser is asked: nothing is withdrawn, and the suggester hears so.
    const room = await makeRoomOnList(tx, planId, { userId });
    if (room.how === "ask_organiser") {
      if (host) throw full;
      // TODO(plg3n2): tell the organiser a place is waiting for room. plg3n1's table has no type for
      // it yet, so none is invented here; until then the organiser sees it when the suggester says so.
      throw new ApiError(409, "pool_full", "The list is full. Ask the organiser to make room for your place.");
    }
    replacedPitchId = room.pitchId;
  }
  const place = state.places!.find((p) => p.id === target);
  const ins = new Set(inMemberIds(state.plan));
  const members = state.profiles!.filter((p) => ins.has(p.id));
  const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
  const filter = place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [], unknowns: [] };
  const [created] = await tx<{ id: string }[]>`
    insert into public.pitches (plan_id, place_id, event_id, activity_id, pitched_by, by_tilly, note, source, hard_limit_flags)
    values (${planId}, ${body.placeId ?? null}, ${body.eventId ?? null}, ${body.activityId ?? null}, ${userId}, false, ${body.note ?? null},
            ${body.source}, ${tx.json({ flags: flagsOf(filter.failures, filter.unknowns) })})
    returning id`;
  if (row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${planId}`;
  // One budget cap hiding most of the open list: that person is asked, privately (plan/12 1.5).
  if (row.mode === "open") await askLimitChecks(tx, planId);
  await queueLateCheck(tx, planId);
  // What is left to add: the list's room for a host, the one suggestion for anyone else.
  const allowance = host ? { limit: max, used, left: Math.max(0, max - used) } : { limit: 1, used: 1, left: 0 };
  return { id: created!.id, replacedPitchId, allowance };
}

export const pitchHandlers: Handlers = {
  createPitch: handler("createPitch", async ({ deps, user, params, body }) => {
    const loopRow = await deps.db.service(user.userId, (tx) => tx<{ settings: Record<string, unknown> }[]>`
      select settings from public.plans where id = ${params.planId}`);
    if (loopRow[0] && isLoop(loopRow[0])) {
      if (isIDecide(loopRow[0])) {
        await deps.db.service(user.userId, (tx) => requireMember(tx, params.planId, user.userId));
        noVoteHere(loopRow[0]);
      }
      const added = await deps.db.service(user.userId, (tx) => addLoopPitch(tx, params.planId, user.userId, body));
      const [p] = await deps.db.asUser(user.userId, (tx) => readPitches(tx, params.planId, [added.id]));
      const [pitch] = await deps.db.service(user.userId, async (tx) => withTableStatus(tx, params.planId, user.userId, await withFactsNow(tx, params.planId, await withActivities(tx, [toPitch(p!, new Set([added.id]))]))));
      return { pitch: pitch!, warning: null, replacedPitchId: added.replacedPitchId, allowance: added.allowance };
    }
    const out = await deps.db.service(user.userId, async (tx) => {
      const target = targetOf(body);
      await requireListed(tx, body);
      await refuseAdultTarget(tx, user.userId, body);

      const state = await loadPlanState(tx, params.planId, { forUpdate: true, withProfiles: true, placesFor: [target] });
      await requireMember(tx, params.planId, user.userId);
      requireOpen(state.row);

      const place = state.places!.find((p) => p.id === target);
      const ins = new Set(inMemberIds(state.plan));
      const members = state.profiles!.filter((m) => ins.has(m.id));
      const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
      const pitch: EnginePitch = {
        id: "new",
        placeId: target,
        by: user.userId,
        source: body.source === "saved" ? "favourites" : body.source === "link_paste" ? "link" : body.source,
        at: state.now,
      };
      const r = addPitch(state.pool, pitch, {
        plan: state.plan,
        check: () => (place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [] }),
      });
      if (!r.ok) throw REJECTIONS[r.reason] ?? new ApiError(409, "conflict", "That pitch can't be added.");

      // A pitch of this place by someone who said "can't make it" no longer counts; it gives way.
      await tx`update public.pitches set status = 'replaced', updated_at = now()
                where plan_id = ${params.planId} and status = 'active' and coalesce(place_id, event_id, activity_id) = ${target}`;
      if (r.replaced) {
        await tx`update public.pitches set status = 'replaced', updated_at = now() where id = ${r.replaced.id}`;
      }
      const filter = place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [], unknowns: [] };
      const [row] = await tx<{ id: string }[]>`
        insert into public.pitches (plan_id, place_id, event_id, activity_id, pitched_by, by_tilly, note, source, hard_limit_flags)
        values (${params.planId}, ${body.placeId ?? null}, ${body.eventId ?? null}, ${body.activityId ?? null}, ${user.userId}, false, ${body.note ?? null},
                ${body.source}, ${tx.json({ flags: flagsOf(filter.failures, "unknowns" in filter ? filter.unknowns : []) })})
        returning id`;
      if (state.row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${params.planId}`;
      const after = await loadPlanState(tx, params.planId);
      return { id: row!.id, warning: r.warning ?? null, replacedPitchId: r.replaced?.id ?? null, allowance: pitchesLeft(after.pool, after.plan, user.userId) };
    });
    const [p] = await deps.db.asUser(user.userId, (tx) => readPitches(tx, params.planId, [out.id]));
    const [pitch] = await deps.db.service(user.userId, async (tx) => withTableStatus(tx, params.planId, user.userId, await withFactsNow(tx, params.planId, await withActivities(tx, [toPitch(p!, new Set([out.id]))]))));
    return { pitch: pitch!, warning: out.warning, replacedPitchId: out.replacedPitchId, allowance: out.allowance };
  }),

  listPitches: handler("listPitches", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return readPitches(tx, params.planId);
    });
    // Every active pitch is listed, also one whose pitcher later said "can't make it": hiding it the
    // moment their state changes would tell the group who pitched it (and a winner must never vanish).
    const pitches = await deps.db.service(user.userId, async (tx) => {
      const mine = await myPitchIds(tx, params.planId, user.userId);
      return withTableStatus(tx, params.planId, user.userId, await withFactsNow(tx, params.planId, await withActivities(tx, rows.map((r) => toPitch(r, mine)))));
    });
    return { pitches };
  }),

  /**
   * "Pitch a spot" ideas (plan/19 3b.2): the Plan's area and time, every in member's hard limits
   * (the ranking SQL with the Plan as context), ordered by the one engine, without what is already
   * pitched. Group-level flags only, and no counts of what was left out (they could hint at
   * someone's need).
   */
  pitchIdeas: handler("pitchIdeas", async ({ deps, user, params }) => {
    const plan = await deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const row = await lockPlanRow(tx, params.planId, false);
      const [area] = row.areaId ? await tx<{ name: string }[]>`select name from public.areas where id = ${row.areaId}` : [];
      const pitched = await tx<{ id: string }[]>`
        select coalesce(place_id, event_id) as id from public.pitches where plan_id = ${params.planId} and status = 'active'`;
      return { row, areaName: area?.name, pitched: pitched.map((r) => r.id) };
    });
    const { row } = plan;
    const start = row.aStart && row.aEnd ? row.aStart : row.wStart && row.wEnd ? row.wStart : undefined;
    const end = row.aStart && row.aEnd ? row.aEnd : row.wStart && row.wEnd ? row.wEnd : undefined;
    const city = row.citySlug ?? "nairobi";
    const rt = await askRuntime(deps);
    // Bars and clubs only when the Plan is for drinks or a night out.
    const nightlife = planAsksNightlife(row.occasion);
    const searched = await searchOpenFirst(
      rt.catalog,
      user.userId,
      { city, planId: params.planId, kinds: ["place"], filters: { areaIds: row.areaId ? [row.areaId] : undefined, ...(nightlife ? {} : { categories: [...FIRST_CATEGORIES] }) }, limit: 30 },
      start,
    );
    const now = new Date();
    const window = start && end && end > now ? { start: start > now ? start : now, end } : undefined;
    // ps30: area advisories on the outing's day (agreed time, else suggested, else now): a hidden
    // area's places go, and a warned one's idea carries the staff message.
    const outing = row.aStart ?? row.wStart ?? now;
    const { rows, warn } = await advisePlanPlaces(deps, "pitch_ideas", searched, outing);
    const hidden = row.areaId ? await hiddenAreas(deps, "pitch_ideas", [row.areaId], outing) : undefined;
    // The Huddle check gives each place's hours for the Plan's window: a place it finds closed is
    // never an idea; one it cannot tell stays flagged "hours not confirmed".
    const checks = await groupChecks(deps, user.userId, params.planId, rows.map((r) => r.id));
    const { ideas } = pitchIdeasFrom(rows, { at: now, nightlife, ...(window ? { window } : {}), ...(plan.areaName ? { areas: [plan.areaName] } : {}) }, plan.pitched, plan.areaName ? { neighbours: { [plan.areaName]: await rt.catalog.nearAreas(plan.areaName, city) } } : {}, checks);
    return {
      ideas: ideas.map((i) => (warn.has(i.id) ? { ...i, flags: [...i.flags, warn.get(i.id)!] } : i)),
      advisories: [...new Set([...(hidden ? [hidden.sentence] : []), ...ideas.flatMap((i) => warn.get(i.id) ?? [])])],
    };
  }),

  withdrawPitch: handler("withdrawPitch", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const state = await loadPlanState(tx, params.planId, { forUpdate: true });
      await requireMember(tx, params.planId, user.userId);
      requireOpen(state.row);
      noVoteHere(state.row);
      const rows = await tx`update public.pitches set status = 'withdrawn', updated_at = now()
                             where id = ${params.pitchId} and plan_id = ${params.planId} and pitched_by = ${user.userId}
                               and status = 'active' returning id`;
      if (rows.length === 0) throw notFound("You have no such pitch in this Plan.");
      // With this pitch gone, everyone may now have voted on everything left.
      await queueLockCheck(tx, params.planId);
    });
    return { ok: true as const };
  }),
};
