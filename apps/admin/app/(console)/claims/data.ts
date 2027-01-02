import "server-only";
import { staffClient } from "@/src/server/supabase.ts";
import type { Staff } from "@/src/server/session.ts";
import { websiteWord } from "@/src/lib/vouched.ts";
import { CLAIM_CODES, CLAIM_COLUMNS, CLAIM_PLACE, oldestFirst, toClaimView, type ClaimView } from "./model.ts";

/**
 * Reads for the claims screens, as the signed-in staff member (row-level security decides what
 * comes back). Columns are named in model.ts; `select *` is never sent.
 */
const SELECT = `${CLAIM_COLUMNS}, ${CLAIM_PLACE}`;

function failed(what: string, error: { message: string }): never {
  throw new Error(`Could not read ${what}: ${error.message}`);
}

/** The list shows this many pending claims at most; `pendingTotal` says how many are waiting in all. */
export const PENDING_LIMIT = 200;

export async function claimQueue(staff: Staff): Promise<{ pending: ClaimView[]; pendingTotal: number; recent: ClaimView[] }> {
  const c = staffClient(staff.accessToken);
  const [pending, recent, codes] = await Promise.all([
    c.from("venue_claims").select(SELECT, { count: "exact" }).eq("status", "pending").order("created_at", { ascending: true }).order("id").limit(PENDING_LIMIT),
    c.from("venue_claims").select(SELECT).neq("status", "pending").order("created_at", { ascending: false }).limit(30),
    c.from(CLAIM_CODES).select("claim_id").eq("status", "pending").eq("code_came_back", true),
  ]);
  if (pending.error) failed("claims", pending.error);
  if (recent.error) failed("claims", recent.error);
  if (codes.error) failed("claims", codes.error);
  const cameBack = new Set((codes.data ?? []).map((r) => String((r as Record<string, unknown>).claim_id)));
  const rows = oldestFirst((pending.data ?? []).map((r) => toClaimView(r as Record<string, unknown>, cameBack.has(String((r as Record<string, unknown>).id)))));
  return {
    pending: rows,
    pendingTotal: pending.count ?? rows.length,
    recent: (recent.data ?? []).map((r) => toClaimView(r as Record<string, unknown>)),
  };
}

export interface ClaimDecisionRow {
  action: string;
  actor_role: string | null;
  created_at: string;
  reason: string | null;
  /** Staff said they checked the claim another way before approving it. */
  checkedAnotherWay: boolean;
}

export async function claimDetail(staff: Staff, id: string): Promise<{ claim: ClaimView; siteWords: string | null; decisions: ClaimDecisionRow[] } | null> {
  const c = staffClient(staff.accessToken);
  const r = await c.from("venue_claims").select(SELECT).eq("id", id).maybeSingle();
  if (r.error) failed("the claim", r.error);
  if (!r.data) return null;
  const code = await c.from(CLAIM_CODES).select("code_came_back").eq("claim_id", id).maybeSingle();
  if (code.error) failed("the claim", code.error);
  const cameBack = (code.data as Record<string, unknown> | null)?.code_came_back === true;
  const claim = toClaimView(r.data as Record<string, unknown>, cameBack);
  // pxl6r: an address from a source proves nothing until somebody opened it, so the page says which of the two it is.
  let siteWords: string | null = null;
  if (claim.place?.website) {
    const [values, check] = await Promise.all([
      c.from("place_field_values").select("value, is_current, sources(key)").eq("place_id", claim.place.id).eq("field", "website").limit(20),
      c.from("place_website_checks").select("url, checked_by_kind, checked_by, how, checked_at").eq("place_id", claim.place.id).maybeSingle(),
    ]);
    if (values.error) failed("the web address", values.error);
    if (check.error) failed("the web address", check.error);
    const raw = (r.data as Record<string, unknown>).places as Record<string, unknown> | Record<string, unknown>[] | null;
    siteWords = websiteWord((Array.isArray(raw) ? raw[0] : raw)?.website, (values.data ?? []) as Record<string, unknown>[], check.data, () => "staff").words;
  }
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
  const decisions = (log.data ?? []).map((l) => {
    const detail = (l.detail as Record<string, unknown> | null) ?? {};
    return {
      action: String(l.action),
      // The staff role that decided. The column audit_log.actor_role is always "service_role"
      // (the decision runs over a service connection), so it is not shown.
      actor_role: typeof detail.staff_role === "string" ? detail.staff_role : null,
      created_at: String(l.created_at),
      reason: typeof detail.reason === "string" ? detail.reason : null,
      checkedAnotherWay: detail.checked_another_way === true,
    };
  });
  return { claim, siteWords, decisions };
}
