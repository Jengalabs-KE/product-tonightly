/**
 * Tilly's picks for a Plan, on the database: the suggest agent (services/agents/src/suggest) with
 * ports that use B25's search for candidates and the Huddle engine (packages/huddle-engine, through
 * plans/engine.ts) to check every one against the whole group.
 *
 * Every member's private limits stay in this file's server-side calls: the engine sees them, the
 * pitch rows get only group-level flags (`flagsOf`), and reasons are templates (G5).
 */
import { CONCIERGE, addPitch, checkPlace, inMemberIds, scoreAll, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import type { Deps } from "../../deps";
import { conflict, forbidden, notFound } from "../../lib/errors";
import { flagsOf, isOpen, loadPlanState, lockPlanRow } from "../plans/engine";
import { queueLateCheck } from "../plans/routes";
import { suggestionsCloseAt } from "../plans/timers";
import { SUGGEST_CAPS, type Pick, type RankedCandidate, type SuggestPorts, type SuggestTrigger } from "./agents";
import type { DbCatalog } from "./catalog";
import { advisePlanPlaces } from "../advisory/apply";
import { FIRST_CATEGORIES, planAsksNightlife } from "../../../../../packages/ranking/src/index";
import { tillyCandidates } from "../places/picks";

export class PlanNotOpen extends Error {}

type SearchRequest = Parameters<DbCatalog["rankingSearch"]>[1];

/**
 * The search run twice, merged by id: first with `openAt`, so places known to be open are found
 * however far down they rank, then without it, which keeps places with unknown hours. The caller
 * still checks the whole window with the engine: `openAt` looks only at its start.
 */
export async function searchOpenFirst(catalog: DbCatalog, userId: string, req: SearchRequest, openAt: Date | undefined) {
  try {
    const open = await catalog.rankingSearch(userId, { ...req, filters: { ...req.filters, openAt } });
    const any = await catalog.rankingSearch(userId, req);
    return [...new Map([...open.results, ...any.results].map((r) => [r.id, r])).values()];
  } catch (e) {
    // The ranking SQL refuses a member who is out (or left meanwhile): a caller error, not a 500.
    const code = (e as { code?: string } | null)?.code;
    if (code === "P0002" || code === "42501") throw notFound("No such Plan.");
    throw e;
  }
}

/** The Huddle engine's check of these places for the Plan's whole group and window. */
export function groupChecks(deps: Deps, byUserId: string, planId: string, ids: string[]) {
  return deps.db.service(byUserId, async (tx) => {
    if (!ids.length) return [];
    const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: ids });
    const placeById = new Map((state.places ?? []).map((p) => [p.id, p]));
    const pitches: EnginePitch[] = ids.filter((id) => placeById.has(id)).map((id, i) => ({ id: `tilly-${i}`, placeId: id, by: CONCIERGE, source: "concierge", at: state.now }));
    return scoreAll({ plan: state.plan, members: state.profiles ?? [], limitOnly: state.guestLimits, places: state.places ?? [], pitches, votes: [], credits: state.credits, now: state.now }).scores;
  });
}

export function suggestPorts(deps: Deps, catalog: DbCatalog, byUserId: string): SuggestPorts {
  /** ps30: warned places' staff messages, by place, from this run's ranking, for the saved pitch's flags. */
  let warned = new Map<string, string>();
  return {
    async rankCandidates(planId: string): Promise<RankedCandidate[]> {
      const row = await deps.db.service(byUserId, (tx) => lockPlanRow(tx, planId, false));
      // Our search with the Plan as context: it applies the hard limits of every member who is in.
      // Searched with and without `openAt` (the Plan's window start): known-open places however far
      // down they rank, and places with unknown hours. The engine checks the whole window below,
      // failing closed places and flagging unknown ones.
      const city = row.citySlug ?? "nairobi";
      const openAt = row.aStart && row.aEnd ? row.aStart : row.wStart && row.wEnd ? row.wStart : undefined;
      // Bars and clubs only when the Plan is for drinks or a night out.
      const nightlife = planAsksNightlife(row.occasion);
      const kinds = nightlife ? {} : { categories: [...FIRST_CATEGORIES] };
      let rows = await searchOpenFirst(
        catalog,
        byUserId,
        { city, planId, kinds: ["place"], filters: { areaIds: row.areaId ? [row.areaId] : undefined, ...kinds }, limit: 30 },
        openAt,
      );
      /** The engine's score of these places for this group and the Plan's window. */
      const score = (ids: string[]) => groupChecks(deps, byUserId, planId, ids);
      // ps30: area advisories at the plan's outing (agreed time, else suggested, else now).
      const outing = row.aStart ?? row.wStart ?? new Date();
      const advised = await advisePlanPlaces(deps, "suggest", rows, outing);
      rows = advised.rows;
      warned = advised.warn;
      let scores = await score(rows.map((r) => r.id));
      // Widen when fewer than 5 of the area's places could be open then (closed ones do not count).
      if (row.areaId && scores.filter((s) => !s.failures.some((f) => f.kind === "hours")).length < 5) {
        const wider = await searchOpenFirst(catalog, byUserId, { city, planId, kinds: ["place"], filters: kinds, limit: 30 }, openAt);
        const inArea = new Set(rows.map((r) => r.id));
        const more = await advisePlanPlaces(deps, "suggest", wider.filter((r) => !inArea.has(r.id)), outing);
        rows = [...rows, ...more.rows];
        warned = new Map([...warned, ...more.warn]);
        scores = await score(rows.map((r) => r.id));
      }
      // The one engine orders what the group check let through, and gives the reason (plan/19 3b.2).
      const [area] = row.areaId ? await deps.db.service(byUserId, (tx) => tx<{ name: string }[]>`select name from public.areas where id = ${row.areaId}`) : [];
      const start = row.aStart && row.aEnd ? row.aStart : row.wStart && row.wEnd ? row.wStart : undefined;
      const end = row.aStart && row.aEnd ? row.aEnd : row.wStart && row.wEnd ? row.wEnd : undefined;
      const now = new Date();
      const window = start && end && end > now ? { start: start > now ? start : now, end } : undefined;
      const candidates = tillyCandidates(rows, scores, { at: now, nightlife, ...(window ? { window } : {}), ...(area ? { areas: [area.name] } : {}) }, flagsOf, area ? { neighbours: { [area.name]: await catalog.nearAreas(area.name, city) } } : {});
      return candidates.map((c) => (warned.has(c.id) ? { ...c, publicFlags: [...c.publicFlags, warned.get(c.id)!] } : c));
    },

    async pitchedIds(planId: string): Promise<Set<string>> {
      const rows = await deps.db.service(byUserId, (tx) => tx<{ id: string }[]>`
        select coalesce(place_id, event_id) as id from public.pitches where plan_id = ${planId} and status = 'active'`);
      return new Set(rows.map((r) => r.id));
    },

    async runsSoFar(planId: string) {
      return deps.db.service(byUserId, (tx) => countRuns(tx, planId));
    },

    async savePicks(planId: string, trigger: SuggestTrigger, picks: Pick[]): Promise<Pick[]> {
      return deps.db.service(byUserId, async (tx): Promise<Pick[]> => {
        // Only places that are listed and open can be picked. Stricter than createPitch: a member may
        // pitch a place that is opening soon, Tilly never picks one.
        const liveIds = new Set(
          (await tx<{ id: string }[]>`
            select id from public.places where id = any(${picks.map((p) => p.id)}::uuid[])
               and listing_status = 'live' and status not in ('closed_permanently', 'closed_temporarily', 'opening_soon')`).map((r) => r.id),
        );
        picks = picks.filter((p) => liveIds.has(p.id));
        if (!picks.length) return [];
        // The Plan row is locked (forUpdate), so two taps at once cannot both pass the cap.
        const placeIds = picks.filter((p) => p.kind === "place").map((p) => p.id);
        const state = await loadPlanState(tx, planId, { forUpdate: true, withProfiles: true, placesFor: placeIds });
        if (!isOpen(state.row.status)) throw new PlanNotOpen();
        // K3: friends stop suggesting before the cutoff; Tilly's picks are no way round it.
        // The organiser and co-organiser can still ask for picks.
        const host = byUserId === state.row.organiserId || byUserId === state.row.coOrganiserId;
        // Same host-only rules as createPitch: a friend adds no place in an RSVP or pick-a-time Plan,
        // nor in Simple mode unless the organiser allowed suggestions.
        if (!host) {
          if (state.row.shape === "rsvp" || state.row.shape === "pick_time") throw conflict("conflict", "This plan's place is set by the organiser.");
          if (state.row.mode === "simple" && state.row.settings.suggest_another !== true)
            throw forbidden("In Simple mode the organiser offers the places. Pick one of them.");
        }
        const closesAt = suggestionsCloseAt(state.row);
        if (!host && closesAt !== undefined && state.now >= closesAt)
          throw conflict("plan_closed", "Suggestions are closed. The organiser can still add a place.");
        const used = await countRuns(tx, planId);
        const bucket = trigger === "picks" ? "picks" : "more_ideas";
        if (used[bucket] >= SUGGEST_CAPS[bucket]) throw new CapReached();
        let pool = state.pool;
        // "More ideas" makes room: Tilly's earlier picks that nobody said In to give way (the
        // engine keeps at most 3 of Tilly's picks active; members' pitches are never touched).
        // They are retired only if at least one new pick is saved (else everything rolls back).
        let idle: string[] = [];
        if (trigger !== "picks") {
          const liked = new Set(state.votes.filter((v) => v.value === "yes" || v.value === "love").map((v) => v.placeId));
          idle = state.poolRows.filter((p) => p.byTilly && !liked.has(p.targetId)).map((p) => p.id);
          pool = pool.filter((p) => !idle.includes(p.id));
        }
        const ins = new Set(inMemberIds(state.plan));
        const members = (state.profiles ?? []).filter((m) => ins.has(m.id));
        const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
        const saved: Pick[] = [];
        for (const [i, p] of picks.entries()) {
          if (p.kind !== "place") continue;
          const pitch: EnginePitch = { id: `tilly-new-${i}`, placeId: p.id, by: CONCIERGE, source: "concierge", at: state.now, reason: p.reason };
          const place = state.places?.find((x) => x.id === p.id);
          const r = addPitch(pool, pitch, { plan: state.plan, check: () => (place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [] }) });
          // Tilly never pushes a pitch out of a full pool to make room for its own.
          if (!r.ok || r.replaced) continue;
          pool = r.pool;
          const filter = place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [], unknowns: [] };
          const flags = [...flagsOf(filter.failures, "unknowns" in filter ? filter.unknowns : []), ...(warned.has(p.id) ? [warned.get(p.id)!] : [])];
          const [row] = await tx<{ id: string }[]>`
            insert into public.pitches (plan_id, place_id, event_id, pitched_by, by_tilly, source, reason, hard_limit_flags)
            values (${planId}, ${p.id}, null, null, true, 'tilly', ${p.reason}, ${tx.json({ flags })})
            returning id`;
          if (row) saved.push({ ...p, flags });
        }
        if (!saved.length) throw new NothingSaved();
        if (idle.length) await tx`update public.pitches set status = 'replaced', updated_at = now() where id = any(${idle}::uuid[])`;
        if (state.row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${planId}`;
        await queueLateCheck(tx, planId);
        await tx`
          insert into public.agent_runs (agent, user_id, plan_id, trigger, model_tiers, tool_calls, cost_micro_usd, outcome, prompt_version)
          values ('suggest', ${byUserId}, ${planId}, ${trigger}, '{}', 1, 0, ${`picked:${saved.length}`}, 'suggest@b28.1')`;
        return saved;
      }).catch((e: unknown) => {
        if (e instanceof NothingSaved) return [];
        throw e;
      });
    },
  };
}

export class CapReached extends Error {}
/** Nothing could be saved: the transaction rolls back, so nothing was retired either. */
export class NothingSaved extends Error {}

async function countRuns(tx: Parameters<Parameters<Deps["db"]["service"]>[1]>[0], planId: string): Promise<{ picks: number; more_ideas: number }> {
  const [row] = await tx<{ picks: number; more: number }[]>`
    select count(*) filter (where trigger = 'picks')::int as picks, count(*) filter (where trigger in ('more_ideas', 'replan'))::int as more
      from public.agent_runs where agent = 'suggest' and plan_id = ${planId} and outcome like 'picked:%'`;
  return { picks: row?.picks ?? 0, more_ideas: row?.more ?? 0 };
}

/** The Plan exists, the caller is an approved member, and how many are in. */
export async function planForPicks(deps: Deps, planId: string, userId: string): Promise<{ groupSize: number; tillyPicksOn: boolean; open: boolean; citySlug: string }> {
  const [row] = await deps.db.service(userId, (tx) => tx<{ status: string; settings: Record<string, unknown>; member: boolean; inCount: number; citySlug: string }[]>`
    select p.status, p.settings, coalesce((select c.slug from public.cities c where c.id = p.city_id), 'nairobi') as city_slug,
           exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${userId} and m.join_approved and m.state <> 'out') as member,
           (select count(*) from public.plan_members m where m.plan_id = p.id and m.join_approved and m.state <> 'out')::int as in_count
      from public.plans p where p.id = ${planId} and p.kind = 'plan'`);
  // Not a member looks the same as no Plan at all (parties are not Plans for Tilly: B31 request).
  if (!row || !row.member) throw notFound("No such Plan.");
  return { groupSize: Math.max(1, row.inCount), tillyPicksOn: row.settings?.tilly_picks !== false, open: isOpen(row.status), citySlug: row.citySlug };
}
