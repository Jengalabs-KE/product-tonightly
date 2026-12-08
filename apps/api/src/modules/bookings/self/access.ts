/**
 * Who may act on a plan's booking. Checked on the server with the service key, every time.
 *
 * - `organiserPlan`: the plan's organiser only (record, answer, approve, cancel, limits, desk).
 *   Someone outside the plan gets 404 and learns nothing; a member who is not the organiser
 *   (the co-organiser included, the stricter G4 rule) gets 403.
 * - `memberPlan`: any approved member (read, check-in).
 * Web guests never reach these: every G4 route is `member` access, so the binder refuses them first.
 */
import type { Tx } from "../../../lib/db";
import { forbidden } from "../../../lib/errors";
import { lockPlanRow, type PlanRow } from "../../plans/engine";
import { requireMember, requireOrganiser } from "../../plans/read";

export async function organiserPlan(tx: Tx, planId: string, userId: string): Promise<PlanRow> {
  // A missing plan and someone else's plan give the same 404 ("No such Plan.").
  const row = await lockPlanRow(tx, planId, true);
  await requireOrganiser(tx, row, userId);
  return row;
}

/**
 * T35: the organiser or the co-organiser (the resize after drop-outs only). Outsiders get 404; any
 * other member gets 403.
 */
export async function hostPlan(tx: Tx, planId: string, userId: string): Promise<PlanRow> {
  await requireMember(tx, planId, userId);
  const row = await lockPlanRow(tx, planId, true);
  if (row.organiserId !== userId && row.coOrganiserId !== userId) throw forbidden("Only the organiser or co-organiser can do that.");
  return row;
}

export async function memberPlan(tx: Tx, planId: string, userId: string, forUpdate = false): Promise<PlanRow> {
  // Membership first, so an outsider cannot tell a missing plan from someone else's.
  await requireMember(tx, planId, userId);
  return lockPlanRow(tx, planId, forUpdate);
}
