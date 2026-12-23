import type { z } from "zod";
import type { Plan, PlanMember, PlanSettings } from "@tonightly/contracts";
import { effectiveDeadline, pitchesLeft, v2 } from "@tonightly/huddle-engine";
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, forbidden, notFound } from "../../lib/errors";
import { isLoop, isOpen, loadPlanState, type PlanRow, type PlanState } from "./engine";
import { planComing } from "./card";
import { shownRequest } from "./from-request";
import { isIDecide } from "./i-decide-state";
import { loopView } from "./loop";
import { seatsView } from "./seats";

/**
 * T39: while "hide votes until the vote closes" is on and the vote is open, nobody but the organiser
 * sees counts or who voted what.
 */
export function votesHiddenFor(row: Pick<PlanRow, "settings" | "status" | "organiserId">, callerId: string | null): boolean {
  return row.settings.hide_votes === true && isOpen(row.status) && callerId !== row.organiserId;
}

type PlanT = z.infer<typeof Plan>;
type SettingsT = z.infer<typeof PlanSettings>;
type MemberT = z.infer<typeof PlanMember>;

/** Database settings (snake case) to the contract's. */
export function settingsOut(s: Record<string, unknown>): SettingsT {
  return {
    anonymousPitches: s.anonymous_pitches === true,
    openVoting: s.open_voting === true,
    showPitchedBy: s.show_pitched_by === true,
    tillyPicks: s.tilly_picks !== false,
    pitchLimit: typeof s.pitch_limit === "number" ? s.pitch_limit : null,
    anyoneWithLink: s.anyone_with_link !== false,
    approvalNeeded: s.approval_needed === true,
    hideVotes: s.hide_votes === true,
  };
}

/** Contract settings to the database's, merged over what is there. */
export function settingsIn(cur: Record<string, unknown>, s: Partial<SettingsT>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...cur };
  if (s.anonymousPitches !== undefined) out.anonymous_pitches = s.anonymousPitches;
  if (s.openVoting !== undefined) out.open_voting = s.openVoting;
  if (s.showPitchedBy !== undefined) out.show_pitched_by = s.showPitchedBy;
  if (s.tillyPicks !== undefined) out.tilly_picks = s.tillyPicks;
  if (s.anyoneWithLink !== undefined) out.anyone_with_link = s.anyoneWithLink;
  if (s.approvalNeeded !== undefined) out.approval_needed = s.approvalNeeded;
  if (s.hideVotes !== undefined) out.hide_votes = s.hideVotes;
  if (s.pitchLimit !== undefined) {
    if (s.pitchLimit === null) delete out.pitch_limit;
    else out.pitch_limit = s.pitchLimit;
  }
  return out;
}

const range = (a: Date | null, b: Date | null) => (a && b ? { start: isoReq(a), end: isoReq(b) } : null);

/** The caller's membership, checked with the service key. */
export async function membership(tx: Tx, planId: string, userId: string) {
  const [m] = await tx<{ role: "organiser" | "co_organiser" | "cohost" | "member"; state: "invited" | "in" | "maybe" | "out"; joinApproved: boolean }[]>`
    select role, state, join_approved from public.plan_members where plan_id = ${planId} and user_id = ${userId}`;
  return m ?? null;
}

/** An approved member, or a 404 that says nothing about whether the Plan exists. */
export async function requireMember(tx: Tx, planId: string, userId: string) {
  const m = await membership(tx, planId, userId);
  if (!m || !m.joinApproved) throw notFound("No such Plan.");
  return m;
}

export async function requireOrganiser(tx: Tx, row: PlanRow, userId: string) {
  await requireMember(tx, row.id, userId);
  if (row.organiserId !== userId) throw forbidden("Only the organiser can do that.");
}

export function requireOpen(row: PlanRow) {
  if (!isOpen(row.status)) throw new ApiError(409, "plan_closed", "This Plan is decided or closed. Changes are off.");
}

/**
 * How many places this person may have on a group-loop Plan's list: none where the organiser alone
 * adds them. services/notify words its messages by the same rule (facts.ts).
 */
export function loopAddLimit(r: PlanRow, userId: string): number {
  const oneShape = r.shape === "rsvp" || r.shape === "pick_time";
  if (userId === r.organiserId || userId === r.coOrganiserId) {
    return oneShape ? 1 : r.mode === "simple" ? v2.LIMITS.simpleOptionsMax : v2.LIMITS.openListMax;
  }
  return isIDecide(r) || oneShape || (r.mode === "simple" && r.settings.suggest_another !== true) ? 0 : 1;
}

/**
 * What is left to add on a group-loop Plan, by the rules of `addLoopPitch`: the organiser and
 * co-organiser fill the list, anyone else suggests one place (none where only the organiser adds).
 * A removed or hidden pitch takes no room on the list, but a person's own still counts as their one
 * suggestion until they take it back. Service key only.
 */
async function loopAllowance(tx: Tx, state: PlanState, userId: string) {
  const r = state.row;
  // plan/25: one place, and nobody adds another.
  if (isIDecide(r)) return { limit: 1, used: 1, left: 0 };
  const host = userId === r.organiserId || userId === r.coOrganiserId;
  const limit = loopAddLimit(r, userId);
  let on = state.poolRows.length;
  if (!host) {
    const [mine] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.pitches where plan_id = ${r.id} and pitched_by = ${userId} and status = 'active'`;
    on = mine!.n;
  }
  const used = Math.min(limit, on);
  return { limit, used, left: limit - used };
}

/**
 * The Plan as one member sees it. Plan, members and names are read as that member, under
 * row-level security. The pitch allowance comes from the engine (no private data in it).
 */
export async function readPlanView(deps: Deps, planId: string, userId: string): Promise<{ plan: PlanT }> {
  const seen = await deps.db.asUser(userId, async (tx) => {
    const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${planId}`;
    if (!p) throw notFound("No such Plan.");
    return tx<(Omit<MemberT, "joinedAt" | "answered"> & { joinedAt: Date; answered: boolean })[]>`
      select m.user_id, pp.first_name, pp.photo_path, coalesce(pp.kind, 'member') as kind, m.role, m.state, m.joined_via,
             m.join_approved, m.created_at as joined_at,
             exists (select 1 from public.plan_availability a where a.plan_id = m.plan_id and a.user_id = m.user_id) as answered
        from public.plan_members m left join public.public_profiles pp on pp.id = m.user_id
       where m.plan_id = ${planId} order by m.created_at, m.user_id`;
  });
  return deps.db.service(userId, async (tx) => {
    const state = await loadPlanState(tx, planId);
    const r = state.row;
    const me = seen.find((m) => m.userId === userId);
    if (!me) throw notFound("No such Plan.");
    const allowance = isLoop(r) ? await loopAllowance(tx, state, userId) : pitchesLeft(state.pool, state.plan, userId);
    // plan/25: nothing closes an "I decide" plan but the organiser.
    const deadline = isIDecide(r) ? null : isOpen(r.status) ? new Date(effectiveDeadline(state.plan)) : r.deadline;
    return {
      plan: {
        id: r.id,
        title: r.title,
        occasion: (r.occasion ?? "dinner") as PlanT["occasion"],
        kind: r.kind,
        status: r.status as PlanT["status"],
        crewId: r.crewId,
        cityId: r.cityId,
        areaId: r.areaId,
        planDate: r.planDate,
        proposedWindow: range(r.wStart, r.wEnd),
        agreedWindow: range(r.aStart, r.aEnd),
        deadline: deadline ? isoReq(deadline) : null,
        extended: r.extended,
        settings: settingsOut(r.settings),
        linkCode: r.linkCode,
        keycode: r.keycode,
        organiserId: r.organiserId,
        myRole: me.role,
        myState: me.state,
        members: seen.map((m) => ({ ...m, joinedAt: isoReq(m.joinedAt) })),
        coming: await planComing(tx, r, userId, seen),
        pitchAllowance: allowance,
        version: r.stateVersion,
        createdAt: isoReq(r.createdAt),
        loop: isLoop(r) ? await loopView(tx, planId, userId) : null,
        request: await shownRequest(tx, r.settings),
        seats: await seatsView(tx, planId, userId, r.organiserId),
      },
    };
  });
}
