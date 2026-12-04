/**
 * Can't (plan/12 1.5 and row 42), the open vote only.
 *
 * One Can't per person per plan. A member's removes the place from the list; a light guest's only
 * flags it ("A guest can't do this one") and the organiser chooses Keep or Remove. The organiser
 * sees counts per place, never who and never why. Tapped Can'ts never take the list below 2
 * places: past that the Can't becomes a note to the organiser and the place stays. A place that
 * breaks a profile limit (allergy, diet, faith, age, budget) can never be kept.
 *
 * The rules live in the huddle engine (`v2.canAct`, `v2.applyStep1`); this file loads the plan,
 * stores the tap and answers. It runs with the service key, so every rule is applied in code.
 *
 * No reason is stored. The route accepts a reason chip or a few words so the app can ask for one,
 * and `plan_cants.reason` stays empty. G2 minor 8: Can't reasons would be kept 12 months while
 * private needs go after 30 days; store reasons once G2 adds the 30-day sweep step (task g2loop2).
 *
 * The organiser's Keep or Remove writes `plan_cants.override`; G2's trigger allows it only when
 * `tonightly.actor` is the organiser, which `deps.db.service(user.userId, ...)` sets.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { CantAnswer, CantView } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, conflict, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isLoop, lockPlanRow } from "./engine";
import { loadLoop, requireHost, requireLoopOpen, type Loop } from "./loop";
import { requireMember } from "./read";

/** Who taps: a member (`plan_members`) or a light guest (`plan_guests`). */
export type CantWho = { kind: "member" | "guest"; id: string };

const FLOOR = v2.LIMITS.cantFloor;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

function refusal(reason: v2.Refusal): ApiError {
  switch (reason) {
    case "not_in":
      return conflict("conflict", "Say you're in before you tap Can't.");
    case "named_guest":
      return forbidden("A guest the organiser added by name can't tap Can't. Ask the organiser.");
    case "rsvp_plan":
      return conflict("conflict", "This plan has one place and no vote, so there is no Can't. Say you can't make it instead.");
    case "not_open":
      return new ApiError(409, "plan_closed", "This plan is decided or closed. Can't is off.");
    case "simple_mode":
      return conflict("conflict", "Simple mode has no Can't. Use \"None of these work for me\" instead.");
    case "cant_used":
      return conflict("conflict", "You've already used your Can't on this plan.");
    default:
      return conflict("conflict", "You can't tap Can't on this plan.");
  }
}

/** The step 1 result for the plan as it stands (limits, Can'ts and the organiser's answers). */
function stepOne(loop: Loop): v2.CantResult {
  return v2.applyStep1(loop.input.options, loop.input.cants ?? [], loop.input.people, loop.input.overrides ?? {});
}

/** "A guest can't do this one", "2 people can't do this one". Counts only. */
function lineOf(members: number, guests: number): string {
  const parts: string[] = [];
  if (members > 0) parts.push(`${members} ${plural(members, "person", "people")} can't do this one`);
  if (guests > 0) parts.push(guests === 1 ? "A guest can't do this one" : `${guests} guests can't do this one`);
  const text = parts.join(". ");
  return text.replace(/^./, (c) => c.toUpperCase());
}

/**
 * One Can't. Refuses on shape D, in Simple mode, when the person is not in, on a decided plan and
 * on a second Can't. Stores the tap with an empty reason. Callers lock the plan row first.
 */
export async function recordCant(tx: Tx, planId: string, who: CantWho, pitchId: string): Promise<CantAnswer> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  const person = loop.input.people.find((p) => p.id === who.id);
  const verdict = v2.canAct(loop.plan, person, { kind: "cant", placeId: pitchId }, { cants: loop.input.cants ?? [] });
  if (!verdict.ok) throw refusal(verdict.reason);
  if (!loop.input.options.some((o) => o.placeId === pitchId)) throw notFound("No such place in this Plan.");

  // reason: left out on purpose (null). See the header.
  if (who.kind === "member") {
    await tx`insert into public.plan_cants (plan_id, pitch_id, user_id, source) values (${planId}, ${pitchId}, ${who.id}, 'member')`;
  } else {
    await tx`insert into public.plan_cants (plan_id, pitch_id, guest_id, source) values (${planId}, ${pitchId}, ${who.id}, 'guest')`;
  }

  if (who.kind === "guest") {
    return { pitchId, removed: false, line: "Noted. The organiser will see that a guest can't do this one." };
  }
  const after = stepOne(await loadLoop(tx, planId));
  const removed = after.removed.some((r) => r.placeId === pitchId && r.reason === "cant");
  return {
    pitchId,
    removed,
    line: removed
      ? "Done. This place is off the list."
      : `The list is down to ${FLOOR} places, so this one stays. The organiser can see your Can't.`,
  };
}

/** The organiser's (and co-organiser's) view: counts per place, the floor notes, never who or why. */
export async function cantView(tx: Tx, planId: string, by: string): Promise<CantView> {
  const loop = await loadLoop(tx, planId);
  requireHost(loop, by);
  return viewOf(loop);
}

function viewOf(loop: Loop): CantView {
  const step = stepOne(loop);
  const overrides = loop.input.overrides ?? {};
  const places: CantView["places"] = [];
  for (const o of loop.input.options) {
    const n = step.counts.get(o.placeId);
    if (!n || n.member + n.guest === 0) continue;
    const removed = step.removed.some((r) => r.placeId === o.placeId && r.reason === "cant");
    const inList = step.inList.some((x) => x.placeId === o.placeId);
    const override = overrides[o.placeId] ?? null;
    places.push({
      pitchId: o.placeId,
      name: o.name,
      memberCants: n.member,
      guestCants: n.guest,
      removed,
      override,
      breaksLimit: o.breaksLimit === true,
      line: lineOf(n.member, n.guest),
      // A profile limit can never be kept; Keep is also pointless once it is the answer.
      canKeep: o.breaksLimit !== true && override !== "keep",
      // Remove works only while the place is in the list and the floor is not reached.
      canRemove: inList && step.inList.length > FLOOR,
    });
  }
  return { places, notes: step.organiserNotes, floor: FLOOR };
}

/**
 * The organiser's Keep or Remove on a place that has a Can't. Open plans only. Keep is refused on
 * a place that breaks a profile limit, whoever tapped. Remove never takes the list below 2 (the
 * engine holds the place and says so in the notes).
 */
export async function overrideCant(tx: Tx, planId: string, by: string, pitchId: string, choice: "keep" | "remove"): Promise<CantView> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  if (by !== loop.row.organiserId) throw forbidden("Only the organiser can keep or remove a place after a Can't.");
  requireLoopOpen(loop.row);
  const option = loop.input.options.find((o) => o.placeId === pitchId);
  if (!option) throw notFound("No such place in this Plan.");
  if (choice === "keep" && option.breaksLimit)
    throw conflict("conflict", "That place doesn't fit everyone's needs, so it can't be kept.");
  const [any] = await tx<{ n: number }[]>`select count(*)::int as n from public.plan_cants where plan_id = ${planId} and pitch_id = ${pitchId}`;
  if (!any || any.n === 0) throw conflict("conflict", "Nobody has tapped Can't on this place.");
  await tx`update public.plan_cants set override = ${choice}, overridden_by = ${by}, updated_at = now()
            where plan_id = ${planId} and pitch_id = ${pitchId}`;
  return viewOf(await loadLoop(tx, planId));
}

export const cantHandlers: Handlers = {
  castCant: handler("castCant", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      if (!isLoop(row)) throw conflict("conflict", "Can't is for group-loop plans.");
      // body.reason is read by the contract and dropped here: no reason is stored.
      return recordCant(tx, row.id, { kind: "member", id: user.userId }, params.pitchId);
    })),

  getCants: handler("getCants", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, false);
      await requireMember(tx, row.id, user.userId);
      if (!isLoop(row)) throw conflict("conflict", "Can't is for group-loop plans.");
      return cantView(tx, row.id, user.userId);
    })),

  overrideCant: handler("overrideCant", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      if (!isLoop(row)) throw conflict("conflict", "Can't is for group-loop plans.");
      return overrideCant(tx, row.id, user.userId, params.pitchId, body.choice);
    })),
};
