/**
 * The two automatic vote reminders of T34 as `plan_nudge` timers, for both plan flows. The times
 * come from the engine (`voteReminderTimes`); this file only reads when the vote last opened and
 * writes the timer rows. The caller has already marked the Plan's old `plan_nudge` timers replaced.
 */
import { voteReminderTimes, type ReminderWindow } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";

/** When the organiser last opened the vote again, or null. A re-open restarts the half-way clock. */
export async function reopenedAt(tx: Tx, planId: string): Promise<number | null> {
  const [r] = await tx<{ at: Date | null }[]>`
    select max(created_at) as at from public.plan_messages where plan_id = ${planId} and kind = 'reopened'`;
  return r?.at ? r.at.getTime() : null;
}

/** Inserts one `plan_nudge` timer per reminder time still ahead, for the Plan's current version. */
export async function armVoteReminders(tx: Tx, planId: string, window: ReminderWindow | undefined, now: number, version: number): Promise<void> {
  if (!window) return;
  for (const t of voteReminderTimes(window, now)) {
    await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
             values ('plan_nudge', ${planId}, ${new Date(t.at)}, ${version})`;
  }
}
