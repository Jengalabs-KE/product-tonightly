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

export async function claimQueue(staff: Staff): Promise<{ pending: ClaimView[]; recent: ClaimView[] }> {
  const c = staffClient(staff.accessToken);
  const [pending, recent] = await Promise.all([
    c.from("venue_claims").select(SELECT).eq("status", "pending").order("created_at", { ascending: true }).order("id").limit(200),
    c.from("venue_claims").select(SELECT).neq("status", "pending").order("created_at", { ascending: false }).limit(30),
  ]);
  if (pending.error) failed("claims", pending.error);
  if (recent.error) failed("claims", recent.error);
  return {
    pending: oldestFirst((pending.data ?? []).map((r) => toClaimView(r as Record<string, unknown>))),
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
  // The audit trail for this claim. A role that may not read the log sees an empty list, not an error.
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
    actor_role: (l.actor_role as string | null) ?? null,
    created_at: String(l.created_at),
    reason: typeof (l.detail as Record<string, unknown> | null)?.reason === "string" ? String((l.detail as Record<string, unknown>).reason) : null,
  }));
  return { claim: toClaimView(r.data as Record<string, unknown>), decisions };
}
