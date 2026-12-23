/**
 * Where Tilly's picks for a Plan come from (plan row pbp64): the Plan's own Explore request.
 *
 * The suggest agent (services/agents/src/suggest/agent.ts) builds the request from the Plan's facts,
 * sends it through `find_things` with everyone's hard limits beside it, and picks only from the cards
 * that come back. This file gives the agent its three database parts:
 *
 * - `planFacts`: the Plan's city, window, area and head count. Group level only.
 * - `groupLimits`: every member who is in, merged into ONE set of limits (diet, allergies, no
 *   alcohol, age, budget cap). It is made here on the server and goes to the search beside the
 *   request. It is never written into the request, a pitch, a log or an answer, and it cannot be
 *   taken apart again: the merge keeps no member id.
 * - `rank`: the Huddle engine's score of exactly the cards that came back, against the whole group
 *   and the Plan's window. The engine is still the one that decides who is eligible.
 *
 * Wiring (a one-line change in ask/routes.ts, which this row does not own):
 *   new SuggestAgent({ ports: suggestPorts(...), audit, explore: explorePicksPort(deps, rt.catalog, user.userId) })
 * Without it the agent keeps its old search.
 */
import { CONCIERGE, inMemberIds, scoreAll, type Member, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import type { Deps } from "../../deps";
import { slugOf } from "../../../../../services/agents/src/finder/explore";
import type { ExplorePicksPort, PlanRequestFacts, RankedCandidate } from "../../../../../services/agents/src/suggest/agent";
import { cityTime, NAIROBI } from "../../../../../services/agents/src/util/clock";
import type { Diet, HardLimits } from "../../../../../services/agents/src/types";
import type { DbCatalog } from "../ask/catalog";
import { flagsOf, loadPlanState, lockPlanRow } from "../plans/engine";

/** The profile's diet words that the search's limits know. The engine still checks all of them. */
const DIET_FOR_SEARCH: Record<string, Diet> = {
  vegan: "vegan",
  vegetarian: "vegetarian",
  jain: "vegetarian",
  hindu_vegetarian: "vegetarian",
  halal: "halal",
  kosher: "kosher",
};

/**
 * Everyone's limits as one set, for the search's first cut. One set for the group: a diet, an
 * allergy or "no alcohol" that anyone has applies to everyone, and the lowest budget cap wins.
 * Nothing in it says whose it is. The engine checks every limit again when it scores the cards.
 */
export function groupLimitsOf(members: Member[]): HardLimits {
  const diet = new Set<Diet>();
  const allergies = new Set<string>();
  let noAlcohol = false;
  const noGoAreas = new Set<string>();
  let cap: number | undefined;
  for (const m of members) {
    for (const d of m.diets) {
      const mapped = DIET_FOR_SEARCH[d];
      if (mapped) diet.add(mapped);
      if (d === "no_alcohol") noAlcohol = true;
    }
    for (const a of m.allergies) allergies.add(String(a).replace(/_/g, " "));
    if ((m.notTonight ?? []).some((t) => t === "alcohol" || t === "drinks")) noAlcohol = true;
    for (const a of m.cantTravelTo ?? []) noGoAreas.add(a);
    const c = m.budget?.cap;
    if (c !== undefined && Number.isFinite(c)) cap = cap === undefined ? c : Math.min(cap, c);
  }
  // Age is left to the engine: it fails an 18+ place when anyone has not declared 18 or over, and the
  // search's own "18+ likely" guess for drinks venues would be stricter than that for adults who have
  // just not declared yet.
  return {
    diet: [...diet].sort(),
    allergies: [...allergies].sort(),
    noAlcohol,
    cantTravelAreaIds: [...noGoAreas].sort(),
    ...(cap !== undefined ? { budgetMaxKes: Math.round(cap) } : {}),
  };
}

/** Hours of a Plan with no window set yet (the engine's own default). */
const DEFAULT_WINDOW_MS = 3 * 3600_000;

export function explorePicksPort(deps: Deps, catalog: DbCatalog, byUserId: string): ExplorePicksPort {
  return {
    things: catalog,

    async planFacts(planId: string): Promise<PlanRequestFacts> {
      return deps.db.service(byUserId, async (tx) => {
        const row = await lockPlanRow(tx, planId, false);
        const [area] = row.areaId ? await tx<{ name: string }[]>`select name from public.areas where id = ${row.areaId}` : [];
        const [inCount] = await tx<{ n: number }[]>`
          select count(*)::int as n from public.plan_members where plan_id = ${planId} and join_approved and state <> 'out'`;
        // The agreed window, else the suggested one, else three hours from when the Plan was made.
        const start = row.aStart && row.aEnd ? row.aStart : (row.wStart ?? row.createdAt);
        const end = row.aStart && row.aEnd ? row.aEnd : (row.wEnd ?? new Date(start.getTime() + DEFAULT_WINDOW_MS));
        const city = row.citySlug ?? "nairobi";
        let tz = NAIROBI;
        try {
          tz = row.timeZone ? cityTime(city, row.timeZone) : NAIROBI;
        } catch {
          tz = NAIROBI;
        }
        return {
          planId,
          city: city.replace(/-/g, "_"),
          tz,
          window: { start, end },
          ...(area?.name && slugOf(area.name) ? { area: slugOf(area.name) } : {}),
          groupSize: Math.max(1, inCount?.n ?? 1, row.headCount ?? 0),
        };
      });
    },

    async groupLimits(planId: string): Promise<HardLimits> {
      return deps.db.service(byUserId, async (tx) => {
        const state = await loadPlanState(tx, planId, { withProfiles: true });
        const ins = new Set(inMemberIds(state.plan));
        return groupLimitsOf([...(state.profiles ?? []).filter((m) => ins.has(m.id)), ...(state.guestLimits ?? [])]);
      });
    },

    async rank(planId: string, cards): Promise<RankedCandidate[]> {
      // Places only, for now: a pick is saved as a place pitch, and nothing else can be saved yet.
      const places = cards.filter((c) => c.kind === "place");
      if (!places.length) return [];
      const ids = places.map((c) => c.id);
      return deps.db.service(byUserId, async (tx) => {
        // Listed and open: a place that has closed, or has not opened yet, is never a candidate.
        const live = new Set(
          (await tx<{ id: string }[]>`
            select id from public.places where id = any(${ids}::uuid[])
               and listing_status = 'live' and status not in ('closed_permanently', 'closed_temporarily', 'opening_soon')`).map((r) => r.id),
        );
        const liveIds = ids.filter((id) => live.has(id));
        if (!liveIds.length) return [];
        const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: liveIds });
        const known = new Set((state.places ?? []).map((p) => p.id));
        const pitches: EnginePitch[] = liveIds.filter((id) => known.has(id)).map((id, i) => ({ id: `tilly-${i}`, placeId: id, by: CONCIERGE, source: "concierge", at: state.now }));
        const scored = scoreAll({ plan: state.plan, members: state.profiles ?? [], limitOnly: state.guestLimits, places: state.places ?? [], pitches, votes: [], credits: state.credits, now: state.now });
        const card = new Map(places.map((c) => [c.id, c]));
        return scored.scores.map((s): RankedCandidate => {
          const c = card.get(s.placeId);
          return {
            id: s.placeId,
            kind: "place",
            name: s.name,
            area: c?.area,
            priceFromKes: c?.price?.amount,
            category: c?.category,
            eligible: s.eligible,
            score: s.score,
            // Group level only: a limit is said as its effect ("doesn't fit everyone's needs"), never whose it is.
            publicFlags: flagsOf(s.failures, s.unknowns),
            fitsEveryBudget: s.members.length > 0 && s.members.every((m) => m.B >= 0.9) && !s.guestOverBudget,
            longestTravelMin: Number.isFinite(s.travel.longest) ? s.travel.longest : undefined,
          };
        });
      });
    },
  };
}
