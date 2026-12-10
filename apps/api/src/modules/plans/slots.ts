/**
 * Time slots on "when?" plans (plan/12 1.5, shapes B and C).
 *
 * Up to 3 start times from the organiser. Members and guests tap the ones that work. Most people
 * who are in wins and a tie goes to the earlier slot (the engine's `decideSlot`); the lock stores
 * the winner as the agreed window. Editing the slots keeps every answer on a slot that stays.
 *
 * Everything here runs with the service key inside a transaction that already holds the plan row
 * lock (`lockPlanRow(..., true)` or `loadLoop(..., { forUpdate: true })`), so an answer cannot slip
 * in beside a lock.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import type { Loop } from "./loop";

/** The shapes that have slots: B (`pick_time`) and C (`pick_both`). */
export const hasSlots = (shape: string): boolean => shape === "pick_time" || shape === "pick_both";

/** The longest agreed window, as for a proposed one (plan/12: at most 18 hours). */
const MAX_WINDOW_MS = 18 * 3600_000;
const DEFAULT_WINDOW_MS = 3 * 3600_000;

/** Who is answering: a member or a light guest. */
export type Answerer = { userId: string } | { guestId: string };

export const noSlots = () => new ApiError(409, "conflict", "This plan has no time slots to answer.");

/**
 * Replaces a plan's slots with these start times (already checked: at most 3, in the future).
 * A slot whose time stays keeps its row, so every answer on it stays. Only slots that left are
 * deleted (their answers go with them). Positions follow time order.
 */
export async function syncSlots(tx: Tx, planId: string, times: number[]): Promise<void> {
  const sorted = [...new Set(times)].sort((a, b) => a - b);
  const existing = await tx<{ id: string; position: number; startsAt: Date }[]>`
    select id, position, starts_at from public.plan_slots where plan_id = ${planId} order by position`;
  const wanted = new Set(sorted);
  const keep = existing.filter((s) => wanted.has(s.startsAt.getTime()));
  const drop = existing.filter((s) => !wanted.has(s.startsAt.getTime()));
  if (drop.length > 0) {
    await tx`delete from public.plan_slots where plan_id = ${planId} and id = any(${drop.map((s) => s.id)}::uuid[])`;
  }
  const positionOf = new Map(sorted.map((t, i) => [t, i + 1]));
  // A slot may need a new position (a slot before it came or went). Positions are unique per plan,
  // so move the ones going down first (lowest first), then the ones going up (highest first): the
  // spot each one moves to is free by then. With at most 3 slots the two kinds never both occur.
  const moves = keep
    .map((s) => ({ id: s.id, from: s.position, to: positionOf.get(s.startsAt.getTime())! }))
    .filter((m) => m.from !== m.to);
  const down = moves.filter((m) => m.to < m.from).sort((a, b) => a.from - b.from);
  const up = moves.filter((m) => m.to > m.from).sort((a, b) => b.from - a.from);
  for (const m of [...down, ...up]) {
    await tx`update public.plan_slots set position = ${m.to}, updated_at = now() where id = ${m.id}`;
  }
  const have = new Set(keep.map((s) => s.startsAt.getTime()));
  for (const t of sorted) {
    if (have.has(t)) continue;
    await tx`insert into public.plan_slots (plan_id, position, starts_at) values (${planId}, ${positionOf.get(t)!}, ${new Date(t)})`;
  }
}

const own = (tx: Tx, who: Answerer) => ("userId" in who ? tx`user_id = ${who.userId}` : tx`guest_id = ${who.guestId}`);

/**
 * Sets the slots that work for one person: their earlier taps are replaced by these (an empty list
 * clears them). A tap that stays keeps its row. Every id must be one of this plan's slots (400).
 * The caller has checked the shape and that the plan is open.
 */
export async function answerSlots(tx: Tx, planId: string, who: Answerer, slotIds: string[]): Promise<string[]> {
  const ids = [...new Set(slotIds)];
  const slots = await tx<{ id: string }[]>`select id from public.plan_slots where plan_id = ${planId}`;
  const known = new Set(slots.map((s) => s.id));
  if (ids.some((id) => !known.has(id))) throw bad("That time is not one of this plan's slots.");
  await tx`delete from public.plan_slot_answers
            where plan_id = ${planId} and ${own(tx, who)} and not (slot_id = any(${ids}::uuid[]))`;
  for (const id of ids) {
    if ("userId" in who) {
      await tx`insert into public.plan_slot_answers (slot_id, plan_id, user_id, works) values (${id}, ${planId}, ${who.userId}, true)
               on conflict (slot_id, user_id) where user_id is not null do update set works = true, updated_at = now()
               where public.plan_slot_answers.works is not true`;
    } else {
      await tx`insert into public.plan_slot_answers (slot_id, plan_id, guest_id, works) values (${id}, ${planId}, ${who.guestId}, true)
               on conflict (slot_id, guest_id) where guest_id is not null do update set works = true, updated_at = now()
               where public.plan_slot_answers.works is not true`;
    }
  }
  return ids;
}

/** Drops all of one person's slot taps ("can't make it"). */
export async function clearSlotAnswers(tx: Tx, planId: string, who: Answerer): Promise<void> {
  await tx`delete from public.plan_slot_answers where plan_id = ${planId} and ${own(tx, who)}`;
}

/** The slots one person tapped (their own, nobody else's). */
export async function slotIdsOf(tx: Tx, planId: string, who: Answerer): Promise<string[]> {
  const rows = await tx<{ slotId: string }[]>`
    select a.slot_id from public.plan_slot_answers a join public.plan_slots s on s.id = a.slot_id
     where a.plan_id = ${planId} and ${own(tx, who)} and a.works order by s.position`;
  return rows.map((r) => r.slotId);
}

/** The slot decision for a loaded Plan: most people in, a tie to the earlier slot. */
export function decideSlotOf(loop: Loop): v2.SlotDecision {
  return v2.decideSlot(loop.input.slots ?? [], loop.input.slotAnswers ?? [], loop.input.people, loop.plan.utcOffsetMin);
}

/** How many people who are in said each slot works. Counts only, never who. */
export function worksBySlot(loop: Loop): Map<string, number> {
  return new Map(decideSlotOf(loop).counts.map((c) => [c.slotId, c.works]));
}

/**
 * The lock on a "when?" plan: stores the winning slot as the agreed window (it starts at the slot
 * and runs as long as the proposed window, or 3 hours) and returns the one line that says why it
 * won ("The 19:00 slot won. 3 of 4 said it works."), with the counts for `plan_results`. The
 * loaded `loop` takes the new window and table time as well. Other shapes, and a plan with no
 * slots, return null and change nothing.
 */
export async function agreeSlot(
  tx: Tx,
  loop: Loop,
): Promise<{ line: string; code: string; counts: { slotId: string; startsAt: string; works: number }[] } | null> {
  const { row } = loop;
  if (!hasSlots(row.shape)) return null;
  const d = decideSlotOf(loop);
  if (d.slotId === undefined || d.start === undefined) return null;
  const proposed = row.wStart && row.wEnd ? row.wEnd.getTime() - row.wStart.getTime() : DEFAULT_WINDOW_MS;
  const length = Math.min(Math.max(proposed, 60_000), MAX_WINDOW_MS);
  await tx`update public.plans
              set agreed_window = tstzrange(${new Date(d.start)}::timestamptz, ${new Date(d.start + length)}::timestamptz, '[)'),
                  updated_at = now()
            where id = ${row.id}`;
  // The loaded Plan too: the lock goes on to set K13, K22 and the re-pick close from its table time.
  row.aStart = new Date(d.start);
  row.aEnd = new Date(d.start + length);
  loop.plan.tableTime = d.start;
  return {
    line: d.why.line,
    code: d.why.code,
    counts: d.counts.map((c) => ({ slotId: c.slotId, startsAt: new Date(c.start).toISOString(), works: c.works })),
  };
}
