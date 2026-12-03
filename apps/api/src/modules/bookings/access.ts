/**
 * The Plan behind a new booking: its organiser only. Someone outside the Plan gets 404 and learns
 * nothing; a member who is not the organiser gets 403 (plans/read.ts).
 */
import type { Tx } from "../../lib/db";
import { lockPlanRow, type PlanRow } from "../plans/engine";
import { requireOrganiser } from "../plans/read";

export async function organiserPlanRow(tx: Tx, planId: string, userId: string): Promise<PlanRow> {
  const row = await lockPlanRow(tx, planId, true);
  await requireOrganiser(tx, row, userId);
  return row;
}
