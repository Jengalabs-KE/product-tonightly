/**
 * What someone outside a called-off Plan is told: that it is off and, where the link already named the
 * organiser, who called it off (guest link, `joinPlan`).
 */
import type { Tx } from "../../lib/db";
import { iDecideOf, READABLE_AFTER_END_MS } from "./i-decide-state";

export interface CalledOffFacts {
  /**
   * The organiser's first name. Null when they did not agree to show it (an "I decide" plan), when the
   * Plan went off because its organiser left, when the role has since passed to someone else, or once they
   * have asked to delete their account.
   */
  by: string | null;
  /** The page can be read until two days after the Plan's end (its day, or the call-off, when it has no time). */
  readable: boolean;
}

/** Call it for a Plan whose status is `cancelled`. */
export async function calledOffFacts(tx: Tx, planId: string): Promise<CalledOffFacts> {
  const [r] = await tx<{ settings: unknown; end: Date; by: string | null }[]>`
    select p.settings,
           coalesce(upper(coalesce(p.agreed_window, p.proposed_window)), (p.plan_date + 1)::timestamptz, p.updated_at) as "end",
           (select u.first_name from public.users u
             where u.id = p.organiser_id
               and u.deleted_at is null
               and u.id = (select c.by_user from public.plan_changes c
                            where c.plan_id = p.id and c.what = 'cancel' order by c.created_at desc limit 1)) as by
      from public.plans p where p.id = ${planId}`;
  return {
    by: iDecideOf(r!)?.show_name === false ? null : r!.by,
    readable: r!.end.getTime() + READABLE_AFTER_END_MS > Date.now(),
  };
}

export const calledOffLine = (by: string | null): string => (by ? `${by} called this plan off.` : "This plan was called off.");
