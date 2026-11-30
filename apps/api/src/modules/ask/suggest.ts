/**
 * Tilly's picks for a Plan, on the database: the suggest agent (services/agents/src/suggest) with
 * ports that use B25's search for candidates and the Huddle engine (packages/huddle-engine, through
 * plans/engine.ts) to check every one against the whole group.
 *
 * Every member's private limits stay in this file's server-side calls: the engine sees them, the
 * pitch rows get only group-level flags (`flagsOf`), and reasons are templates (G5).
 */
import { CONCIERGE, scoreAll, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import type { Deps } from "../../deps";
import { notFound } from "../../lib/errors";
import { flagsOf, isOpen, loadPlanState, lockPlanRow } from "../plans/engine";
import { SUGGEST_CAPS, type Pick, type RankedCandidate, type SuggestPorts, type SuggestTrigger } from "./agents";
import type { DbCatalog } from "./catalog";

export class PlanNotOpen extends Error {}

export function suggestPorts(deps: Deps, catalog: DbCatalog, byUserId: string): SuggestPorts {
  return {
    async rankCandidates(planId: string): Promise<RankedCandidate[]> {
      const row = await deps.db.service(byUserId, (tx) => lockPlanRow(tx, planId, false));
      const window = row.aStart && row.aEnd ? { start: row.aStart, end: row.aEnd } : row.wStart && row.wEnd ? { start: row.wStart, end: row.wEnd } : null;
      // Our search with the Plan as context: it applies the hard limits of every member who is in.
      const city = row.citySlug ?? "nairobi";
      const res = await catalog.rankingSearch(byUserId, {
        city,
        planId,
        kinds: ["place"],
        filters: {
          areaIds: row.areaId ? [row.areaId] : undefined,
          openAt: window?.start ?? undefined,
        },
        limit: 30,
      });
      let ids = res.results.map((r) => r.id);
      if (ids.length < 5 && row.areaId) {
        const wider = await catalog.rankingSearch(byUserId, { city, planId, kinds: ["place"], filters: { openAt: window?.start ?? undefined }, limit: 30 });
        ids = [...new Set([...ids, ...wider.results.map((r) => r.id)])];
      }
      if (!ids.length) return [];
      return deps.db.service(byUserId, async (tx) => {
        const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: ids });
        const placeById = new Map((state.places ?? []).map((p) => [p.id, p]));
        const pitches: EnginePitch[] = ids.filter((id) => placeById.has(id)).map((id, i) => ({ id: `tilly-${i}`, placeId: id, by: CONCIERGE, source: "concierge", at: state.now }));
        const scored = scoreAll({ plan: state.plan, members: state.profiles ?? [], places: state.places ?? [], pitches, votes: [], credits: state.credits, now: state.now });
        const display = new Map(res.results.map((r) => [r.id, r.display as { area?: string; price_per_head_minor?: number; category?: string }]));
        return scored.scores.map((s) => {
          const d = display.get(s.placeId) ?? {};
          return {
            id: s.placeId,
            kind: "place" as const,
            name: s.name,
            area: d.area,
            priceFromKes: typeof d.price_per_head_minor === "number" ? Math.round(d.price_per_head_minor / 100) : undefined,
            category: d.category,
            eligible: s.eligible,
            score: s.score,
            publicFlags: flagsOf(s.failures, s.unknowns),
            fitsEveryBudget: s.members.length > 0 && s.members.every((m) => m.B >= 0.9),
            longestTravelMin: Number.isFinite(s.travel.longest) ? s.travel.longest : undefined,
          };
        });
      });
    },

    async pitchedIds(planId: string): Promise<Set<string>> {
      const rows = await deps.db.service(byUserId, (tx) => tx<{ id: string }[]>`
        select coalesce(place_id, event_id) as id from public.pitches where plan_id = ${planId} and status = 'active'`);
      return new Set(rows.map((r) => r.id));
    },

    async runsSoFar(planId: string) {
      return deps.db.service(byUserId, (tx) => countRuns(tx, planId));
    },

    async savePicks(planId: string, trigger: SuggestTrigger, picks: Pick[]): Promise<void> {
      await deps.db.service(byUserId, async (tx) => {
        // The Plan row is locked, so two taps at once cannot both pass the cap.
        const row = await lockPlanRow(tx, planId, true);
        if (!isOpen(row.status)) throw new PlanNotOpen();
        const used = await countRuns(tx, planId);
        const bucket = trigger === "picks" ? "picks" : "more_ideas";
        if (used[bucket] >= SUGGEST_CAPS[bucket]) throw new CapReached();
        for (const p of picks) {
          await tx`
            insert into public.pitches (plan_id, place_id, event_id, pitched_by, by_tilly, source, reason, hard_limit_flags)
            values (${planId}, ${p.kind === "place" ? p.id : null}, ${p.kind === "event" ? p.id : null}, null, true, 'tilly', ${p.reason},
                    ${tx.json({ flags: p.flags })})
            on conflict do nothing`;
        }
        await tx`
          insert into public.agent_runs (agent, user_id, plan_id, trigger, model_tiers, tool_calls, cost_micro_usd, outcome, prompt_version)
          values ('suggest', ${byUserId}, ${planId}, ${trigger}, '{}', 1, 0, ${`picked:${picks.length}`}, 'suggest@b28.1')`;
      });
    },
  };
}

export class CapReached extends Error {}

async function countRuns(tx: Parameters<Parameters<Deps["db"]["service"]>[1]>[0], planId: string): Promise<{ picks: number; more_ideas: number }> {
  const [row] = await tx<{ picks: number; more: number }[]>`
    select count(*) filter (where trigger = 'picks')::int as picks, count(*) filter (where trigger in ('more_ideas', 'replan'))::int as more
      from public.agent_runs where agent = 'suggest' and plan_id = ${planId} and outcome like 'picked:%'`;
  return { picks: row?.picks ?? 0, more_ideas: row?.more ?? 0 };
}

/** The Plan exists, the caller is an approved member, and how many are in. */
export async function planForPicks(deps: Deps, planId: string, userId: string): Promise<{ groupSize: number; tillyPicksOn: boolean; open: boolean }> {
  const [row] = await deps.db.service(userId, (tx) => tx<{ status: string; settings: Record<string, unknown>; member: boolean; inCount: number }[]>`
    select p.status, p.settings,
           exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${userId} and m.join_approved) as member,
           (select count(*) from public.plan_members m where m.plan_id = p.id and m.join_approved and m.state <> 'out')::int as in_count
      from public.plans p where p.id = ${planId} and p.kind = 'plan'`);
  // Not a member looks the same as no Plan at all (parties are not Plans for Tilly: B31 request).
  if (!row || !row.member) throw notFound("No such Plan.");
  return { groupSize: Math.max(1, row.inCount), tillyPicksOn: row.settings?.tilly_picks !== false, open: isOpen(row.status) };
}
