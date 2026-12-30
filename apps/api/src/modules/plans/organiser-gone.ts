/**
 * The organiser deletes their account (pxneworg, DECISIONS #59): the next organiser takes over at once.
 *
 * The rule for who is next is the one for an organiser who leaves (`handover.ts`). It runs:
 *  - as soon as deletion is asked for (the `plan.organiser_gone` job, queued with the request). From then
 *    on the person is signed out and their name is hidden, so they cannot run the Plan. They stay in it as an
 *    ordinary member until the account goes. If they keep the account, the new organiser keeps the Plan.
 *  - every night, before the accounts that are due are deleted, and once more after. That also finds a Plan
 *    whose organiser went any other way (staff, a restored backup, before this was built).
 *
 * While the person can still change their mind, a Plan nobody else may run is left as it is. It is called off
 * when the account is about to go, as when an organiser leaves.
 *
 * pxL2: their name and note leave the plan's open bookings at the same moment, also in a plan that somebody else
 * runs already (`takeWordsAway`), so that nobody's later approval holds them.
 *
 * Everyone in the Plan is told. No name is written anywhere: the messages say that there is a new organiser,
 * and the screens show who, read live.
 */
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { enqueue } from "../../worker/queue";
import { OVER, wordsLeave } from "../bookings/agent/handover";
import { lockPlanRow, OPEN_STATUSES } from "./engine";
import { handOverOrganiser, nextOrganiser } from "./handover";

export const ORGANISER_GONE_JOB = "plan.organiser_gone";

/** The line in the plan chat and on the card. It names nobody, so nothing is left to clean up later. */
export const NEW_ORGANISER_LINE = "This plan has a new organiser.";

const LIVE: readonly string[] = [...OPEN_STATUSES, "locked", "booking", "booked"];

/** Call it in the transaction that marks the account. The job names nobody: it looks for who is gone.
 * One job each, never shared: a job already waiting could run before this request is saved, and miss it. */
export async function queueOrganiserGone(tx: Tx): Promise<void> {
  await enqueue(tx, ORGANISER_GONE_JOB, {}, { priority: 1 });
}

export interface GoneReport {
  handedOver: number;
  calledOff: number;
  /** Nobody else may run it, and the person can still keep their account. */
  waiting: number;
  failed: number;
}

/** Each Plan on its own, so one that fails holds up no other. Safe to run at any time, and twice. */
export async function handOverGoneOrganisers(deps: Deps): Promise<GoneReport> {
  const plans = await deps.db.service(null, (tx) => tx<{ id: string }[]>`
    select p.id from public.plans p left join public.users u on u.id = p.organiser_id
     where p.kind = 'plan' and p.status = any(${LIVE as string[]}::text[]) and (u.id is null or u.deleted_at is not null)
     order by p.id`);
  const report: GoneReport = { handedOver: 0, calledOff: 0, waiting: 0, failed: 0 };
  const failed = (planId: string, e: unknown) => {
    report.failed++;
    deps.log.error("organiser hand-over failed", { planId, error: e instanceof Error ? e.message.slice(0, 300) : "unknown" });
  };
  for (const { id } of plans) {
    try {
      const did = await deps.db.service(null, (tx) => handOverOne(tx, id));
      if (did) report[did]++;
    } catch (e) {
      failed(id, e);
    }
  }
  // Plans they handed on earlier, without deleting anything: their words may still stand in a request. The rows from
  // before `name_by` are found by the rule the deletion itself uses.
  const left = await deps.db.service(null, (tx) => tx<{ planId: string; goneId: string }[]>`
    select distinct p.id as plan_id, g.id as gone_id
      from public.users g
      cross join lateral (select id from public.bookings where name_by = g.id
                          union select id from public.bookings where requested_by = g.id and notes is not null
                          union select private.older_names_of(g.id)) w (id)
      join public.bookings b on b.id = w.id
      join public.plans p on p.id = b.plan_id
     where g.deleted_at is not null and p.kind = 'plan' and p.status = any(${LIVE as string[]}::text[])
       and p.organiser_id is not null and p.organiser_id <> g.id and b.state <> all(${OVER as string[]}::text[])
     order by 1, 2`);
  for (const { planId, goneId } of left) {
    try {
      await deps.db.service(null, (tx) => takeWordsAway(tx, planId, goneId));
    } catch (e) {
      failed(planId, e);
    }
  }
  return report;
}

async function takeWordsAway(tx: Tx, planId: string, goneId: string): Promise<void> {
  const row = await lockPlanRow(tx, planId, true);
  const [gone] = await tx`select 1 from public.users where id = ${goneId} and deleted_at is not null`;
  if (gone && row.organiserId && row.organiserId !== goneId) await wordsLeave(tx, planId, goneId, row.organiserId);
}

async function handOverOne(tx: Tx, planId: string): Promise<"handedOver" | "calledOff" | "waiting" | null> {
  // The Plan row first, as every writer does. The account row is only read: locking it here could block a
  // writer that holds the Plan.
  const row = await lockPlanRow(tx, planId, true);
  if (!LIVE.includes(row.status)) return null;
  const goneId = row.organiserId;
  let accountGoes = true;
  if (goneId) {
    const [u] = await tx<{ marked: boolean; due: boolean }[]>`
      select deleted_at is not null as marked, coalesce(deleted_at <= now(), false) as due from public.users where id = ${goneId}`;
    if (u && !u.marked) return null; // they kept their account
    accountGoes = u?.due ?? true;
  }
  if (!accountGoes && !(await nextOrganiser(tx, planId, goneId))) return "waiting";

  if (goneId) await tx`update public.plan_members set role = 'member', updated_at = now() where plan_id = ${planId} and user_id = ${goneId}`;
  const { organiserId } = await handOverOrganiser(tx, row, goneId, true);
  if (!organiserId) return "calledOff";
  await tellEveryone(tx, planId, organiserId, goneId);
  // plan/25: the person who left agreed to their own name on the link. The new organiser has not been asked.
  await tx`update public.plans set settings = jsonb_set(settings, '{i_decide,show_name}', 'false'::jsonb), updated_at = now()
            where id = ${planId} and settings #> '{i_decide,show_name}' = 'true'::jsonb`;
  return "handedOver";
}

/** Guests by the link have no phone we can reach: their page reads the `plan_changes` row (guests/routes.ts). */
async function tellEveryone(tx: Tx, planId: string, organiserId: string, goneId: string | null): Promise<void> {
  // A moment earlier than the line about the name on the table, which says more and stays the latest.
  await tx`insert into public.plan_changes (plan_id, what, by_kind, summary, created_at)
           values (${planId}, 'organiser', 'system', ${NEW_ORGANISER_LINE}, now() - interval '1 millisecond')`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           values (${planId}, 'system', 'new_organiser', ${NEW_ORGANISER_LINE})`;
  // With a booking to take over, the new organiser has just been told by that message (bookings/agent/handover.ts).
  const [knows] = await tx`
    select 1 from public.notifications
     where user_id = ${organiserId} and type = 'plan_booking_handoff' and created_at = now()
       and payload ->> 'planId' = ${planId} and payload ->> 'handoff' = 'you_organise'`;
  await tx`insert into public.notifications (user_id, type, payload)
           select m.user_id, 'plan_new_organiser', ${tx.json({ planId })}
             from public.plan_members m join public.users u on u.id = m.user_id
            where m.plan_id = ${planId} and m.join_approved and m.user_id is distinct from ${goneId}::uuid
              and u.status = 'active' and u.deleted_at is null
              and (m.state <> 'out' or m.user_id = ${organiserId})
              and m.user_id is distinct from ${knows ? organiserId : null}::uuid`;
}
