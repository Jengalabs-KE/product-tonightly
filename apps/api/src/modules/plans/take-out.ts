/**
 * Taking somebody out of a Plan because its organiser has blocked them (modules/blocks).
 *
 * Nothing is written about it: no `plan_removals` row, no chat line, no notification, and no "Resize the
 * booking?" to anyone. No booking is changed. The person who blocks is told on the phone, before they confirm,
 * which of their Plans this touches and that a booking still counts the person (blocks/routes.ts, `getBlockEffects`).
 *
 * It runs when the block is made, when a Plan gets a new organiser (handover.ts) and when a called-off Plan is
 * brought back (close.ts), so a Plan never ends up run by somebody with a person they blocked in it.
 * This file does not import routes.ts, fork.ts or handover.ts, so all of them can import it.
 */
import type { Tx } from "../../lib/db";
import { enqueue } from "../../worker/queue";
import { isOpen, lockPlanRow, type PlanRow } from "./engine";

/**
 * Nilay's choice (pxblock), in this one place. `true`: the blocked person is taken out of a Plan that is
 * already decided or booked too, because leaving them in puts the blocker at a table with somebody they
 * blocked. `false`: they are taken out only while the group is still choosing.
 */
export const TAKE_OUT_OF_DECIDED_PLANS: boolean = true;

export const LIVE_STATUSES: readonly string[] = ["draft", "gathering", "voting", ...(TAKE_OUT_OF_DECIDED_PLANS ? ["locked", "booking", "booked"] : [])];

/** While the Plan is open a leaver's places go with them. After the lock they stay: the winner must not disappear. */
export async function withdrawPlacesOf(tx: Tx, row: PlanRow, personId: string): Promise<void> {
  if (!isOpen(row.status)) return;
  await tx`update public.pitches set status = 'withdrawn', updated_at = now()
            where plan_id = ${row.id} and pitched_by = ${personId} and status = 'active'`;
}

/**
 * The database bumps the version when a co-organiser leaves. The Plan's open timers are for the same Plan, so
 * they follow it (an older Plan drops a nudge from an old version). A timer already stale before the leave
 * (version below the one read under the lock) stays stale. Then the lock is checked again.
 */
export async function afterSomeoneWent(tx: Tx, row: PlanRow): Promise<void> {
  const [now] = await tx<{ stateVersion: number }[]>`select state_version from public.plans where id = ${row.id}`;
  if (now && now.stateVersion !== row.stateVersion) {
    await tx`update public.job_timers set expected_version = ${now.stateVersion}, updated_at = now()
              where target_id = ${row.id} and fired_at is null and expected_version is not null
                and expected_version <> ${now.stateVersion} and expected_version >= ${row.stateVersion}`;
  }
  if (isOpen(row.status)) await enqueue(tx, "plan.check_lock", { planId: row.id }, { dedupeKey: `plan.check_lock:${row.id}`, priority: 1 });
}

/** Takes one person out without a word. The caller holds the Plan row lock. Never the organiser. */
export async function takeOutQuietly(tx: Tx, row: PlanRow, personId: string): Promise<boolean> {
  // A seat they had goes to the next in line by itself (the trigger on plan_members queues that).
  const gone = await tx`delete from public.plan_members
                         where plan_id = ${row.id} and user_id = ${personId} and role <> 'organiser' returning user_id`;
  if (gone.length === 0) return false;
  await withdrawPlacesOf(tx, row, personId);
  await afterSomeoneWent(tx, row);
  return true;
}

/** Everyone this organiser has blocked leaves the Plan. The caller holds the Plan row lock. */
export async function takeOutBlockedBy(tx: Tx, planId: string, organiserId: string): Promise<void> {
  const people = await tx<{ userId: string }[]>`
    select m.user_id from public.plan_members m
      join public.blocks b on b.blocker_id = ${organiserId} and b.blocked_id = m.user_id
     where m.plan_id = ${planId} and m.role <> 'organiser' order by m.user_id`;
  if (people.length === 0) return;
  const row = await lockPlanRow(tx, planId, true);
  if (!LIVE_STATUSES.includes(row.status)) return;
  for (const p of people) await takeOutQuietly(tx, row, p.userId);
}
