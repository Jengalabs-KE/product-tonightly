/**
 * Making room on a full list when guests have places on it. A guest's pitch has no `pitched_by`, and
 * the list rule (plans/list.ts) reads a pitch with no pitcher as one of Tilly's picks, which is the
 * first to be swapped out. So when a guest is involved the same rule runs here, with each guest's
 * pitch counted as that guest's own: nobody's suggestion is swapped out as if it were Tilly's.
 */
import { scoreAll, v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { loadPlanState } from "../plans/engine";
import { chooseSwap, makeRoom, type SwapCandidate, type SwapChoice } from "../plans/list";

export type Suggester = { userId: string } | { guestId: string };

const guestKey = (id: string) => `guest:${id}`;

/** Withdraws the place the rule names, as `makeRoom` does. The Plan row is already locked. */
export async function makeRoomOnList(tx: Tx, planId: string, who: Suggester): Promise<SwapChoice> {
  const rows = await tx<{ id: string; guestId: string }[]>`
    select id, guest_id from public.pitches where plan_id = ${planId} and status = 'active' and guest_id is not null`;
  if ("userId" in who && rows.length === 0) return makeRoom(tx, planId, who.userId);

  const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: "all" });
  const fit = new Map<string, number>();
  if (state.places && state.profiles && state.pool.length > 0) {
    const scored = scoreAll({
      plan: state.plan, members: state.profiles, places: state.places, pitches: state.pool,
      votes: [], now: state.now, config: v2.V2_FIT_CONFIG,
    });
    for (const s of scored.scores) fit.set(s.placeId, s.score);
  }
  const inRows = await tx<{ pitchId: string; n: number }[]>`
    select pitch_id, count(*)::int as n from public.votes
     where plan_id = ${planId} and value in ('in', 'love') group by pitch_id`;
  const ins = new Map(inRows.map((r) => [r.pitchId, r.n]));
  const guestOf = new Map(rows.map((r) => [r.id, r.guestId]));

  const pool: SwapCandidate[] = state.poolRows.map((p) => {
    const guest = guestOf.get(p.id);
    return {
      id: p.id,
      pitchedBy: guest ? guestKey(guest) : p.pitchedBy,
      byTilly: p.byTilly,
      createdAt: p.createdAt.getTime(),
      fit: fit.get(p.targetId) ?? 0,
      ins: ins.get(p.id) ?? 0,
    };
  });
  const choice = chooseSwap(pool, "userId" in who ? who.userId : guestKey(who.guestId));
  if (choice.how === "ask_organiser") return choice;
  await tx`update public.pitches set status = 'replaced', updated_at = now()
            where id = ${choice.pitchId} and plan_id = ${planId} and status = 'active'`;
  return choice;
}
