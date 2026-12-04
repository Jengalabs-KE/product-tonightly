"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorCodeFromSqlState, type AdminResponse } from "../contract/admin.ts";
import { canRunTrendingNow } from "../lib/roles.ts";
import { localPool } from "./api/local.ts";
import { env } from "./env.ts";
import { requireStaff, type Staff } from "./session.ts";
import { authClient } from "./supabase.ts";

/**
 * Trending now (pltrend): the console's queue and one-tap publish. With the API set (ADMIN_API_URL)
 * it calls GET /staff/trending and POST /staff/trending/:entryId/decision with the staff member's
 * token; on a developer machine without the API, it calls the same database functions the API calls
 * (private.admin_trending_list and private.admin_trending_decide), as the service role, in one
 * transaction. The database checks the staff role again and writes the audit row.
 */

export interface TrendingQueueRow {
  id: string;
  kind: "place" | "event";
  itemId: string;
  cityId: string;
  title: string | null;
  rank: number;
  score: number;
  why: "new_event" | "entered" | "rising";
  reasonText: string;
  reasons: { signal: string; count: number }[];
  status: TrendingStatus;
  onList: boolean;
  createdAt: string;
  decidedAt: string | null;
  decidedHow: "staff" | "auto" | null;
  publishedAt: string | null;
}

export type TrendingStatus = "waiting" | "published" | "rejected" | "ended" | "withdrawn";
const STATUSES = ["waiting", "published", "rejected", "ended", "withdrawn"] as const;
const ROLES = ["curator", "ops", "founder"] as const;

const DecideInput = z
  .object({
    entryId: z.string().uuid(),
    decision: z.enum(["publish", "reject", "withdraw"]),
    reason: z.string().trim().min(3, "Give a reason (3 characters or more).").max(500).optional(),
  })
  .refine((v) => v.decision === "publish" || v.reason !== undefined, { message: "A reject or take-down needs a reason.", path: ["reason"] });

function allowed(staff: Staff): boolean {
  return staff.roles.some((r) => (ROLES as readonly string[]).includes(r));
}

/** Database rows (snake_case) to the API's shape. */
function fromRow(r: Record<string, unknown>): TrendingQueueRow {
  return {
    id: String(r.id), kind: r.kind as "place" | "event", itemId: String(r.item_id), cityId: String(r.city_id),
    title: (r.title as string | null) ?? null, rank: Number(r.rank), score: Number(r.score), why: r.why as TrendingQueueRow["why"],
    reasonText: String(r.reason_text), reasons: (r.reasons as TrendingQueueRow["reasons"]) ?? [], status: r.status as TrendingStatus,
    onList: r.on_list === true, createdAt: String(r.created_at), decidedAt: (r.decided_at as string | null) ?? null,
    decidedHow: (r.decided_how as TrendingQueueRow["decidedHow"]) ?? null, publishedAt: (r.published_at as string | null) ?? null,
  };
}

async function api(staff: Staff, path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<{ ok: true; body: unknown } | { ok: false; message: string }> {
  const e = env();
  try {
    const res = await fetch(`${e.apiUrl!.replace(/\/$/, "")}${path}`, {
      method: init.method,
      headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${staff.accessToken}` },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    if (!res.ok) return { ok: false, message: body?.error?.message ?? `The API answered ${res.status}.` };
    return { ok: true, body };
  } catch {
    return { ok: false, message: "The API could not be reached." };
  }
}

/** Runs one admin function as the service role, the way the API does. Local machines only. */
async function local(actorId: string, text: string, values: unknown[]): Promise<AdminResponse> {
  const e = env();
  const client = await localPool(e.localDbUrl!).connect();
  try {
    await client.query("begin");
    await client.query("set local role service_role");
    const { rows } = await client.query(text, [actorId, ...values]);
    await client.query("commit");
    return { ok: true, result: rows[0]?.result ?? null };
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    const x = err as { code?: string; message?: string };
    const code = errorCodeFromSqlState(x.code);
    return { ok: false, error: { code, message: code === "unavailable" ? "The database could not do that. Try again." : (x.message ?? "Refused") } };
  } finally {
    client.release();
  }
}

async function verifiedActor(staff: Staff): Promise<string | null> {
  const { data, error } = await authClient().auth.getUser(staff.accessToken);
  return !error && data.user?.id === staff.userId ? data.user.id : null;
}

/** The queue for one status (waiting first), best rank first per city and kind. Throws on a failed read. */
export async function listTrending(f: { status?: TrendingStatus; cityId?: string } = {}): Promise<TrendingQueueRow[]> {
  const staff = await requireStaff();
  if (!allowed(staff)) throw new Error("Your role cannot open the Trending queue.");
  const status = STATUSES.includes(f.status as TrendingStatus) ? (f.status as TrendingStatus) : "waiting";
  const cityId = f.cityId && z.string().uuid().safeParse(f.cityId).success ? f.cityId : undefined;
  const e = env();
  if (e.apiUrl) {
    const qs = new URLSearchParams({ status });
    if (cityId) qs.set("cityId", cityId);
    const r = await api(staff, `/staff/trending?${qs}`, { method: "GET" });
    if (!r.ok) throw new Error(`Could not read the Trending queue: ${r.message}`);
    return ((r.body as { entries?: TrendingQueueRow[] })?.entries ?? []);
  }
  if (e.localDbUrl) {
    const actor = await verifiedActor(staff);
    if (!actor) throw new Error("Sign in again.");
    const r = await local(actor, "select private.admin_trending_list($1::uuid, $2, $3::uuid) as result", [status, cityId ?? null]);
    if (!r.ok) throw new Error(`Could not read the Trending queue: ${r.error.message}`);
    return Array.isArray(r.result) ? (r.result as Record<string, unknown>[]).map(fromRow) : [];
  }
  throw new Error("No API is set (ADMIN_API_URL).");
}

/** One tap: publish, reject (with a reason) or take down (with a reason). */
export async function decideTrending(input: unknown): Promise<AdminResponse> {
  const staff = await requireStaff();
  if (!allowed(staff)) return { ok: false, error: { code: "forbidden", message: "Your role cannot do that." } };
  const parsed = DecideInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: { code: "invalid", message: parsed.error.issues[0]?.message ?? "Check the form." } };
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") return { ok: false, error: { code: "unauthenticated", message: "Confirm your second factor first." } };
  const { entryId, decision, reason } = parsed.data;
  let result: AdminResponse;
  if (e.apiUrl) {
    const r = await api(staff, `/staff/trending/${entryId}/decision`, { method: "POST", body: { decision, reason } });
    result = r.ok ? { ok: true, result: r.body } : { ok: false, error: { code: "conflict", message: r.message } };
  } else if (e.localDbUrl) {
    const actor = await verifiedActor(staff);
    if (!actor) return { ok: false, error: { code: "unauthenticated", message: "Sign in again." } };
    result = await local(actor, "select private.admin_trending_decide($1::uuid, $2::uuid, $3, $4) as result", [entryId, decision, reason ?? null]);
  } else {
    return { ok: false, error: { code: "unavailable", message: "No API is set (ADMIN_API_URL)." } };
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/**
 * "Run now" (ops and founder): runs this hour's Trending job through POST /staff/trending/refresh.
 * The worker runs the same job every hour; this is for a first look or after a fix. Safe to repeat.
 * The job's scoring lives in the API, so without the API (ADMIN_API_URL) there is nothing to call.
 */
export async function refreshTrending(): Promise<AdminResponse> {
  const staff = await requireStaff();
  if (!canRunTrendingNow(staff.roles)) return { ok: false, error: { code: "forbidden", message: "Your role cannot do that." } };
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") return { ok: false, error: { code: "unauthenticated", message: "Confirm your second factor first." } };
  if (!e.apiUrl) {
    return { ok: false, error: { code: "unavailable", message: "Run now needs the API (ADMIN_API_URL). The worker still runs the job every hour." } };
  }
  const r = await api(staff, "/staff/trending/refresh", { method: "POST" });
  if (!r.ok) return { ok: false, error: { code: "unavailable", message: r.message } };
  revalidatePath("/", "layout");
  return { ok: true, result: r.body };
}
