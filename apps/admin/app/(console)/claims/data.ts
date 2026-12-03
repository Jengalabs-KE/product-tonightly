import "server-only";
import { staffClient } from "@/src/server/supabase.ts";
import type { Staff } from "@/src/server/session.ts";
import { CLAIM_COLUMNS, CLAIM_PLACE, oldestFirst, toClaimView, type ClaimView } from "./model.ts";

/**
 * Reads for the claims screens, as the signed-in staff member (row-level security decides what
 * comes back). Columns are named in model.ts; `select *` is never sent.
 */
const SELECT = `${CLAIM_COLUMNS}, ${CLAIM_PLACE}`;

function failed(what: string, error: { message: string }): never {
  throw new Error(`Could not read ${what}: ${error.message}`);
}

export const PENDING_LIMIT = 200;

export async function claimQueue(staff: Staff): Promise<{ pending: ClaimView[]; pendingTotal: number; recent: ClaimView[] }> {
  const c = staffClient(staff.accessToken);
  const [pending, recent] = await Promise.all([
    c.from("venue_claims").select(SELECT, { count: "exact" }).eq("status", "pending").order("created_at", { ascending: true }).order("id").limit(PENDING_LIMIT),
    c.from("venue_claims").select(SELECT).neq("status", "pending").order("created_at", { ascending: false }).limit(30),
  ]);
  if (pending.error) failed("claims", pending.error);
  if (recent.error) failed("claims", recent.error);
  const pendingRows = pending.data ?? [];
  return {
    pending: oldestFirst(pendingRows.map((r) => toClaimView(r as Record<string, unknown>))),
    pendingTotal: pending.count ?? pendingRows.length,
    recent: (recent.data ?? []).map((r) => toClaimView(r as Record<string, unknown>)),
  };
}

export interface ClaimDecisionRow {
  action: string;
  actor_role: string | null;
  created_at: string;
  reason: string | null;
}

export async function claimDetail(staff: Staff, id: string): Promise<{ claim: ClaimView; decisions: ClaimDecisionRow[] } | null> {
  const c = staffClient(staff.accessToken);
  const r = await c.from("venue_claims").select(SELECT).eq("id", id).maybeSingle();
  if (r.error) failed("the claim", r.error);
  if (!r.data) return null;
  // The audit trail for this claim. Curator, ops and founder may read a claim's rows (policy
  // audit_log_claims_read); any other role sees an empty list, not an error.
  const log = await c
    .from("audit_log")
    .select("action, actor_role, detail, created_at")
    .eq("target_table", "venue_claims")
    .eq("target_id", id)
    .order("seq", { ascending: false })
    .limit(20);
  if (log.error) failed("the audit trail", log.error);
  const decisions = (log.data ?? []).map((l) => ({
    action: String(l.action),
    // actor_role is always "service_role" (decisions run over a service connection); the staff role is in detail.
    actor_role: typeof (l.detail as Record<string, unknown> | null)?.staff_role === "string" ? String((l.detail as Record<string, unknown>).staff_role) : null,
    created_at: String(l.created_at),
    reason: typeof (l.detail as Record<string, unknown> | null)?.reason === "string" ? String((l.detail as Record<string, unknown>).reason) : null,
  }));
  return { claim: toClaimView(r.data as Record<string, unknown>), decisions };
}
