import { addPitch, checkPlace, inMemberIds, pitchesLeft, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { flagsOf, loadPlanState } from "../plans/engine";
import { requireMember, requireOpen } from "../plans/read";
import { queueLockCheck } from "../plans/routes";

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
  createdAt: Date;
  tName: string | null;
  tCategory: string | null;
  tAreaId: string | null;
  tPriceBand: number | null;
  tPriceMinor: number | null;
  tCurrency: string | null;
  tStartsAt: Date | null;
  tLabel: "verified" | "found" | "unconfirmed" | null;
}

const toPitch = (r: PitchRow, mine: Set<string>) => ({
  id: r.id,
  placeId: r.placeId,
  eventId: r.eventId,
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
      }
    : null,
  pitchedBy: r.pitchedBy,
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
           x.created_at, coalesce(p.name, e.title) as t_name, coalesce(p.category, e.category) as t_category,
           p.area_id as t_area_id, p.price_band as t_price_band,
           coalesce(p.price_per_head_minor, e.price_from_minor) as t_price_minor, coalesce(p.currency, e.currency) as t_currency,
           e.starts_at as t_starts_at, e.label as t_label
      from public.plan_pitches x
      left join public.places p on p.id = x.place_id
      left join public.events e on e.id = x.event_id
     where x.plan_id = ${planId} ${ids ? tx`and x.id = any(${ids}::uuid[])` : tx`and x.status = 'active'`}
     order by x.created_at, x.id`;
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

export const pitchHandlers: Handlers = {
  createPitch: handler("createPitch", async ({ deps, user, params, body }) => {
    const out = await deps.db.service(user.userId, async (tx) => {
      const target = body.placeId ?? body.eventId!;
      const [live] = body.placeId
        ? await tx<{ ok: boolean }[]>`select private.place_is_live(${target}::uuid) as ok`
        : await tx<{ ok: boolean }[]>`select private.event_is_live(${target}::uuid) as ok`;
      if (!live?.ok) throw new ApiError(404, "not_listed", "That place or event isn't listed.");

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
        check: () => (place ? checkPlace(place, { members, window }) : { failures: [] }),
      });
      if (!r.ok) throw REJECTIONS[r.reason] ?? new ApiError(409, "conflict", "That pitch can't be added.");

      // A pitch of this place by someone who said "can't make it" no longer counts; it gives way.
      await tx`update public.pitches set status = 'replaced', updated_at = now()
                where plan_id = ${params.planId} and status = 'active' and coalesce(place_id, event_id) = ${target}`;
      if (r.replaced) {
        await tx`update public.pitches set status = 'replaced', updated_at = now() where id = ${r.replaced.id}`;
      }
      const filter = place ? checkPlace(place, { members, window }) : { failures: [], unknowns: [] };
      const [row] = await tx<{ id: string }[]>`
        insert into public.pitches (plan_id, place_id, event_id, pitched_by, by_tilly, note, source, hard_limit_flags)
        values (${params.planId}, ${body.placeId ?? null}, ${body.eventId ?? null}, ${user.userId}, false, ${body.note ?? null},
                ${body.source}, ${tx.json({ flags: flagsOf(filter.failures, "unknowns" in filter ? filter.unknowns : []) })})
        returning id`;
      if (state.row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${params.planId}`;
      const after = await loadPlanState(tx, params.planId);
      return { id: row!.id, warning: r.warning ?? null, replacedPitchId: r.replaced?.id ?? null, allowance: pitchesLeft(after.pool, after.plan, user.userId) };
    });
    const [p] = await deps.db.asUser(user.userId, (tx) => readPitches(tx, params.planId, [out.id]));
    return { pitch: toPitch(p!, new Set([out.id])), warning: out.warning, replacedPitchId: out.replacedPitchId, allowance: out.allowance };
  }),

  listPitches: handler("listPitches", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return readPitches(tx, params.planId);
    });
    const { mine, outs } = await deps.db.service(user.userId, async (tx) => ({
      mine: await myPitchIds(tx, params.planId, user.userId),
      // Pitches from people who said "can't make it" don't count (docs/product/04 step 3), so they are not listed.
      outs: new Set((await tx<{ id: string }[]>`
        select p.id from public.pitches p join public.plan_members m on m.plan_id = p.plan_id and m.user_id = p.pitched_by
         where p.plan_id = ${params.planId} and m.state = 'out'`).map((r) => r.id)),
    }));
    return { pitches: rows.filter((r) => !outs.has(r.id)).map((r) => toPitch(r, mine)) };
  }),

  withdrawPitch: handler("withdrawPitch", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const state = await loadPlanState(tx, params.planId, { forUpdate: true });
      await requireMember(tx, params.planId, user.userId);
      requireOpen(state.row);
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
