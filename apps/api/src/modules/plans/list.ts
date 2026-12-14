/**
 * The list rules of the open vote (plan/12 1.5): what happens when the list of places is full, and
 * what happens when one person's budget cap hides most of it.
 *
 * Full list. A 7th place takes the room of the lowest concierge pick that has no In. With none, it
 * takes the suggester's own oldest place. With neither, the organiser is asked. The rule is plain
 * functions (`chooseSwap`) plus one database step (`makeRoom`).
 *
 * A limit hiding the list. When one budget cap rules out more than half the places, that person is
 * asked privately to loosen it, and the organiser sees only a count ("One limit is hiding 5 places").
 * Only a budget cap is ever questioned. An allergy, a diet, a faith rule and a "not tonight" never
 * are: they are not counted here, and nothing here names a person to anyone but themselves.
 *
 * Service key only: this reads other people's private needs to count, and says only the count.
 */
import { checkPlace, inMemberIds, scoreAll, v2, type EngineConfig, type Member, type Place, type TimeRange } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { isLoop, isOpen, loadPlanState, type PlanState } from "./engine";

// ---------------------------------------------------------------------------------------------
// The full list
// ---------------------------------------------------------------------------------------------

/** One place on the list, as the swap rule reads it. */
export interface SwapCandidate {
  id: string;
  pitchedBy: string | null;
  byTilly: boolean;
  createdAt: number;
  /** How well the place fits the group; the lowest goes first. */
  fit: number;
  /** In votes on it (an In or a Love), from anyone. */
  ins: number;
}

export type SwapChoice = { how: "concierge" | "own"; pitchId: string } | { how: "ask_organiser" };

const byAge = (a: SwapCandidate, b: SwapCandidate) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Which place a new one takes the room of. First the lowest concierge pick with no In (ties: the
 * newer pick goes first, so a pick that has been on the list longer stays). Then the person's own
 * oldest place. Else nobody, and the organiser is asked.
 */
export function chooseSwap(pool: SwapCandidate[], userId: string): SwapChoice {
  const concierge = pool
    .filter((p) => (p.byTilly || p.pitchedBy === null) && p.ins === 0)
    .sort((a, b) => a.fit - b.fit || byAge(b, a));
  if (concierge[0]) return { how: "concierge", pitchId: concierge[0].id };
  const own = pool.filter((p) => p.pitchedBy === userId).sort(byAge);
  if (own[0]) return { how: "own", pitchId: own[0].id };
  return { how: "ask_organiser" };
}

/** The list as the swap rule reads it: fit from the scorer (as the vote does), and the In votes. */
async function swapPool(tx: Tx, planId: string): Promise<SwapCandidate[]> {
  const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: "all" });
  const fitOf = new Map<string, number>();
  if (state.places && state.profiles && state.pool.length > 0) {
    const scored = scoreAll({
      plan: state.plan,
      members: state.profiles,
      limitOnly: state.guestLimits,
      places: state.places,
      pitches: state.pool,
      votes: [],
      now: state.now,
      config: v2.V2_FIT_CONFIG,
    });
    for (const s of scored.scores) fitOf.set(s.placeId, s.score);
  }
  const inRows = await tx<{ pitchId: string; n: number }[]>`
    select pitch_id, count(*)::int as n from public.votes
     where plan_id = ${planId} and value in ('in', 'love') group by pitch_id`;
  const ins = new Map(inRows.map((r) => [r.pitchId, r.n]));
  return state.poolRows.map((p) => ({
    id: p.id,
    pitchedBy: p.pitchedBy,
    byTilly: p.byTilly,
    createdAt: p.createdAt.getTime(),
    fit: fitOf.get(p.targetId) ?? 0,
    ins: ins.get(p.id) ?? 0,
  }));
}

/**
 * Makes room for one more place on a full list: withdraws the place `chooseSwap` names, and says
 * which kind it was. With nobody to replace it withdraws nothing. The Plan row is already locked
 * by the caller.
 */
export async function makeRoom(tx: Tx, planId: string, userId: string): Promise<SwapChoice> {
  const choice = chooseSwap(await swapPool(tx, planId), userId);
  if (choice.how === "ask_organiser") return choice;
  // 'replaced', not 'withdrawn': a swapped place was not taken back by its suggester.
  await tx`update public.pitches set status = 'replaced', updated_at = now()
            where id = ${choice.pitchId} and plan_id = ${planId} and status = 'active'`;
  return choice;
}

// ---------------------------------------------------------------------------------------------
// A limit hiding the list
// ---------------------------------------------------------------------------------------------

export interface BudgetHiding {
  /** Places on the list. */
  of: number;
  /** Per person with a cap: how many places their cap alone rules out. Never leaves the server. */
  byMember: Map<string, number>;
  /** The most places any one cap rules out. */
  most: number;
}

/**
 * Counts, for each person with a budget cap, the places that cap rules out on its own (price over
 * the cap plus the engine's margin). Only the budget is looked at: each person is checked as if
 * they had nothing but a cap, so no other need can add to or hide in the count.
 */
export function budgetHiding(places: Place[], members: Member[], window: TimeRange, config: EngineConfig = v2.V2_FIT_CONFIG): BudgetHiding {
  const byMember = new Map<string, number>();
  for (const m of members) {
    const cap = m.budget?.cap;
    if (cap === undefined) continue;
    const onlyCap: Member = { id: m.id, joinedAt: m.joinedAt, diets: [], allergies: [], taste: {}, is18Plus: true, notTonight: [], budget: { cap } };
    const hidden = places.filter((p) => checkPlace(p, { members: [onlyCap], window, config }).failures.some((f) => f.kind === "budget")).length;
    byMember.set(m.id, hidden);
  }
  return { of: places.length, byMember, most: Math.max(0, ...byMember.values()) };
}

/** "More than half": a cap that rules out exactly half is left alone. */
export const hidesMostOf = (hidden: number, of: number): boolean => of > 0 && hidden * 2 > of;

export const hidingLine = (hidden: number): string => `One limit is hiding ${hidden} ${hidden === 1 ? "place" : "places"}`;

/** The numbers for a loaded Plan: open vote only, in members only (the ones the engine filters by). */
function hidingOf(state: PlanState): BudgetHiding | null {
  if (state.row.mode !== "open" || !state.places || !state.profiles) return null;
  const ins = new Set(inMemberIds(state.plan));
  const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
  return budgetHiding(state.places, state.profiles.filter((p) => ins.has(p.id)), window);
}

/**
 * What the organiser sees: how many places one limit is hiding, only when it is more than half the
 * list. A count and a line. Never who, never the amount.
 */
export function organiserLimitLine(state: PlanState): { places: number; of: number; line: string } | null {
  const h = hidingOf(state);
  if (!h || !hidesMostOf(h.most, h.of)) return null;
  return { places: h.most, of: h.of, line: hidingLine(h.most) };
}

/**
 * Asks, privately, each person whose own budget cap hides more than half the list to loosen it.
 * Each person is asked once per Plan. The message is the person's own numbers and no one else's.
 * Returns how many people were asked. Call it after a place is added, and after a cap is set.
 * TODO(plg3n2): plan_limit_check is plg3n1's type id; plg3n2 owns the wording and the delivery.
 */
export async function askLimitChecks(tx: Tx, planId: string): Promise<number> {
  // Cheap exit: nothing to ask while nobody has a cap on this Plan.
  const [any] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.plan_private_needs where plan_id = ${planId} and budget_cap_minor is not null`;
  if (!any || any.n === 0) return 0;
  const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: "all" });
  if (!isLoop(state.row) || !isOpen(state.row.status)) return 0;
  const h = hidingOf(state);
  if (!h) return 0;
  let asked = 0;
  for (const [userId, hidden] of h.byMember) {
    if (!hidesMostOf(hidden, h.of)) continue;
    const [seen] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.notifications
       where user_id = ${userId} and type = 'plan_limit_check' and payload->>'planId' = ${planId}`;
    if (seen && seen.n > 0) continue;
    await tx`insert into public.notifications (user_id, type, payload)
             values (${userId}, 'plan_limit_check', ${tx.json({ planId, hidden, of: h.of })})`;
    asked += 1;
  }
  return asked;
}
