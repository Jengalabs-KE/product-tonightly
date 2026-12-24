/**
 * Start my own Plan from this one (plan/12 T14), leave the first Plan when joining the fork (R10),
 * and the organiser's "then:" line (R9).
 *
 * A fork is a new Plan with `parent_plan_id` set. It has the first Plan's crew (if the maker is in
 * it), time, occasion, area and shape, and nothing else: no places, picks, votes, slot answers,
 * private needs or head count. It invites nobody; people join by its own link. Its maker is its
 * organiser.
 *
 * This file does not import routes.ts, so that routes.ts can import it.
 */
import type { z } from "zod";
import type { LeaveFirstQuestion } from "@tonightly/contracts";
import { keycode, linkCode } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { enqueue } from "../../worker/queue";
import { isLoop, isOpen, lockPlanRow, type PlanRow } from "./engine";
import { handOverOrganiser } from "./handover";
import { bumpVersion } from "./lock";
import { settleLoop } from "./loop";
import { attendees, offerResizeAfterLeaving } from "./night";
import { membership, readPlanView, requireMember } from "./read";

type Question = z.infer<typeof LeaveFirstQuestion>;

const CLOSED = ["cancelled", "expired", "happened"];
const MAX_SLOTS = 3;

async function freshKeycode(tx: Tx): Promise<string> {
  for (;;) {
    const k = keycode();
    const [used] = await tx`select 1 from public.plans where keycode = ${k} and status in ('draft', 'gathering', 'voting')`;
    if (!used) return k;
  }
}

/**
 * Makes the fork and returns its id. The caller must be an approved member of a live Plan.
 *
 * Choices where the first Plan's shape cannot exist without something a fork does not copy:
 *  - an RSVP plan (shape D) is locked on one place from the start, and a fork has no place, so the
 *    fork is a "pick a place" plan (same mode);
 *  - a "when?" plan (shape B or C) keeps its time slots that are still in the future (up to 3); if none
 *    are left it becomes a "pick a place" plan, because a "when?" plan needs at least one slot.
 * The crew is kept only when the maker is in it (a person who came by the link must not put a Plan
 * under a Crew they are not in). Someone who joined the Crew by its link keeps it only as its owner. The fork's link is on and approval is off; the rest of the settings
 * (who pitched, open voting, "Suggest another", pitch limit, concierge picks) are the first Plan's.
 */
export async function forkPlan(tx: Tx, userId: string, sourceId: string): Promise<string> {
  const src = await lockPlanRow(tx, sourceId, true);
  await requireMember(tx, src.id, userId);
  if (src.kind !== "plan") throw bad("Only a Plan can be forked.");
  if (CLOSED.includes(src.status)) throw new ApiError(409, "plan_closed", "This Plan is over, so it can't be forked.");

  const start = src.aStart && src.aEnd ? src.aStart : src.wStart;
  const end = src.aStart && src.aEnd ? src.aEnd : src.wEnd;
  if (!start || !end) throw new ApiError(409, "conflict", "This Plan has no time yet, so there is nothing to copy.");
  const [clock] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  const nowMs = clock!.now;
  if (end.getTime() <= nowMs) throw new ApiError(409, "plan_closed", "The time of this Plan has passed, so it can't be forked.");

  let crewId: string | null = null;
  if (src.crewId) {
    const [inCrew] = await tx`
      select 1 from public.crew_members m join public.crews c on c.id = m.crew_id
       where m.crew_id = ${src.crewId} and m.user_id = ${userId} and c.deleted_at is null
         and (m.joined_via is distinct from 'link' or m.role = 'owner')`;
    if (inCrew) crewId = src.crewId;
  }

  let shape = src.shape;
  let slots: Date[] = [];
  if (shape === "rsvp") shape = "pick_place";
  if (shape === "pick_time" || shape === "pick_both") {
    const rows = await tx<{ startsAt: Date }[]>`select starts_at from public.plan_slots where plan_id = ${src.id} order by position`;
    slots = rows.map((r) => r.startsAt).filter((d) => d.getTime() > nowMs).slice(0, MAX_SLOTS);
    if (slots.length === 0) shape = "pick_place";
  }

  const s = src.settings;
  const settings: Record<string, unknown> = {
    anonymous_pitches: s.anonymous_pitches === true,
    open_voting: s.open_voting === true,
    show_pitched_by: s.show_pitched_by === true,
    tilly_picks: s.tilly_picks !== false,
    anyone_with_link: true,
    approval_needed: false,
    custom_deadline: false,
    loop: "v2",
    ...(s.suggest_another === true ? { suggest_another: true } : {}),
    ...(typeof s.pitch_limit === "number" ? { pitch_limit: s.pitch_limit } : {}),
  };

  const [p] = await tx<{ id: string }[]>`
    insert into public.plans (title, crew_id, organiser_id, occasion, city_id, area_id, plan_date, proposed_window,
                              settings, link_code, keycode, status, mode, shape, parent_plan_id)
    values (${src.title}, ${crewId}, ${userId}, ${src.occasion}, ${src.cityId}, ${src.areaId}, ${src.planDate},
            tstzrange(${start.toISOString()}::timestamptz, ${end.toISOString()}::timestamptz, '[)'),
            ${tx.json(settings as never)}, ${linkCode()}, ${await freshKeycode(tx)}, 'gathering',
            ${src.mode}, ${shape}, ${src.id})
    returning id`;
  const planId = p!.id;
  let position = 1;
  for (const d of slots) await tx`insert into public.plan_slots (plan_id, position, starts_at) values (${planId}, ${position++}, ${d})`;
  await settleLoop(tx, planId);
  return planId;
}

/**
 * What happens after a person's membership row is gone from a Plan (they left it, or the organiser
 * removed them): while the Plan is open their pitches are withdrawn, an organiser who left hands over
 * to the co-organiser, else the member who joined first (or the Plan is called off if nobody is left;
 * the rule is in handover.ts), and the lock is checked again. `removeMember` and "Leave the first plan?" both use this, so the rules are in one place.
 */
export async function afterMemberLeaves(tx: Tx, row: PlanRow, leaverId: string, before: Awaited<ReturnType<typeof attendees>>): Promise<void> {
  // After the lock the pitches stay: the winner must not disappear when its pitcher leaves.
  if (isOpen(row.status)) {
    await tx`update public.pitches set status = 'withdrawn', updated_at = now()
              where plan_id = ${row.id} and pitched_by = ${leaverId} and status = 'active'`;
  }
  // The organiser left: the co-organiser takes over, else the member who joined first (plans/handover.ts).
  if (row.organiserId === leaverId) await handOverOrganiser(tx, row, leaverId);
  await offerResizeAfterLeaving(tx, row.id, before, leaverId);
  // The database bumps the version when a co-organiser leaves. The Plan's open timers are for the same Plan,
  // so they follow it (an older Plan drops a nudge from an old version). A timer already stale before the leave
  // (version below the one read under the lock) stays stale.
  const [now] = await tx<{ stateVersion: number }[]>`select state_version from public.plans where id = ${row.id}`;
  if (now && now.stateVersion !== row.stateVersion) {
    await tx`update public.job_timers set expected_version = ${now.stateVersion}, updated_at = now()
              where target_id = ${row.id} and fired_at is null and expected_version is not null
                and expected_version <> ${now.stateVersion} and expected_version >= ${row.stateVersion}`;
  }
  if (isOpen(row.status)) await enqueue(tx, "plan.check_lock", { planId: row.id }, { dedupeKey: `plan.check_lock:${row.id}`, priority: 1 });
}

/**
 * T14 / R10: the person is joining `fork`. If it is a fork of a live Plan they are in, they are asked
 * "Leave Wanjiru's plan?" first.
 *  - No answer: `{ ask }`. Nothing has changed.
 *  - `true`: they leave the first Plan here, inside the caller's transaction (the join follows in it).
 *    If the fork needs approval (`approvalNeeded`), this is refused (409) instead: nothing changes and
 *    no join request is filed, so nobody is ever in neither Plan.
 *  - `false`: the join is refused (409) and nothing has changed.
 * Not in the first Plan, or the first Plan is over: no question, and an answer is ignored.
 * Call this only after every other refusal (closed, link off, removed, blocked, full) has passed,
 * so a refused join never costs the person their place in the first Plan.
 */
export async function leaveFirstGate(
  tx: Tx,
  fork: PlanRow,
  userId: string,
  answer: boolean | undefined,
  approvalNeeded: boolean,
): Promise<{ ask: Question } | { ask?: undefined }> {
  const [link] = await tx<{ parentId: string | null }[]>`select parent_plan_id as parent_id from public.plans where id = ${fork.id}`;
  if (!link?.parentId) return {};
  const probe = await lockPlanRow(tx, link.parentId, false);
  if (CLOSED.includes(probe.status)) return {};
  const inFirst = await membership(tx, probe.id, userId);
  if (!inFirst?.joinApproved) return {};

  if (answer === undefined) {
    const [org] = probe.organiserId
      ? await tx<{ firstName: string | null }[]>`select first_name from public.users where id = ${probe.organiserId} and deleted_at is null`
      : [];
    return {
      ask: {
        firstPlanId: probe.id,
        firstPlanTitle: probe.title,
        firstOrganiserFirstName: org?.firstName ?? null,
        approvalNeeded,
      },
    };
  }
  if (answer === false) throw new ApiError(409, "conflict", "You stayed in your first Plan, so you weren't added to this one.");

  // Yes, but the fork's organiser must let them in. Nothing stored shows that this person said "yes" for
  // this request, so leaving now could strand them in neither Plan (declined, or never answered), and
  // leaving later at approval cannot be proven. They stay in the first Plan and no request is filed.
  if (approvalNeeded) {
    throw new ApiError(
      409,
      "conflict",
      "The organiser of this Plan has to let you in, so you can't leave your first Plan for it yet. Stay in your first Plan, or ask the organiser to switch off approval and try again.",
    );
  }

  // Yes: leave the first Plan the way "Leave" does (no plan_removals row: they may come back).
  const first = await lockPlanRow(tx, probe.id, true);
  if (CLOSED.includes(first.status)) return {};
  const before = await attendees(tx, first.id);
  const left = await tx`delete from public.plan_members where plan_id = ${first.id} and user_id = ${userId} and join_approved returning user_id`;
  if (left.length > 0) await afterMemberLeaves(tx, first, userId, before);
  return {};
}

/** R9: set or clear the "then:" line. The caller has checked that this is the organiser. */
export async function setThenNote(tx: Tx, row: PlanRow, note: string | null): Promise<void> {
  if (!isLoop(row)) throw bad("The \"then:\" line is for group-loop Plans only.");
  if (CLOSED.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed. Changes are off.");
  const text = note === null || note.trim() === "" ? null : note.trim();
  await tx`update public.plans set then_note = ${text}, updated_at = now() where id = ${row.id}`;
  await bumpVersion(tx, row.id);
}

export const forkHandlers: Handlers = {
  forkPlan: handler("forkPlan", async ({ deps, user, params }) => {
    const planId = await deps.db.service(user.userId, (tx) => forkPlan(tx, user.userId, params.planId));
    return readPlanView(deps, planId, user.userId);
  }),
};
