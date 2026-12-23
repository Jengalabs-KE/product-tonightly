"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TRENDING_STATUSES, canRun, type AdminResponse } from "../contract/admin.ts";
import { canRunTrendingNow } from "../lib/roles.ts";
import { callApi, runAction } from "./api/index.ts";
import { env } from "./env.ts";
import { requireStaff } from "./session.ts";

/**
 * Trending now (pltrend): the console's queue and one-tap publish. The list and the decision are staff
 * actions like the others (`trending.list`, `trending.decide`), so they take the same way: the API with the
 * staff member's own sign-in, or the local stand-in on a developer machine. The database checks the staff
 * role again and writes the audit row. The API's /staff/trending routes take only the app's own sign-in,
 * so the console does not use them.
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

export type TrendingStatus = (typeof TRENDING_STATUSES)[number];
/** Database rows (snake_case) to the page's shape. */
function fromRow(r: Record<string, unknown>): TrendingQueueRow {
  return {
    id: String(r.id), kind: r.kind as "place" | "event", itemId: String(r.item_id), cityId: String(r.city_id),
    title: (r.title as string | null) ?? null, rank: Number(r.rank), score: Number(r.score), why: r.why as TrendingQueueRow["why"],
    reasonText: String(r.reason_text), reasons: (r.reasons as TrendingQueueRow["reasons"]) ?? [], status: r.status as TrendingStatus,
    onList: r.on_list === true, createdAt: String(r.created_at), decidedAt: (r.decided_at as string | null) ?? null,
    decidedHow: (r.decided_how as TrendingQueueRow["decidedHow"]) ?? null, publishedAt: (r.published_at as string | null) ?? null,
  };
}

/** The queue for one status (waiting first), best rank first per city and kind. Throws on a failed read. */
export async function listTrending(f: { status?: TrendingStatus; cityId?: string } = {}): Promise<TrendingQueueRow[]> {
  const staff = await requireStaff();
  if (!canRun("trending.list", staff.roles)) throw new Error("Your role cannot open the Trending queue.");
  const status = TRENDING_STATUSES.includes(f.status as TrendingStatus) ? (f.status as TrendingStatus) : "waiting";
  const cityId = f.cityId && z.string().uuid().safeParse(f.cityId).success ? f.cityId : undefined;
  const r = await runAction(staff, "trending.list", { status, cityId });
  if (!r.ok) throw new Error(`Could not read the Trending queue: ${r.error.message}`);
  return Array.isArray(r.result) ? (r.result as Record<string, unknown>[]).map(fromRow) : [];
}

/** One tap: publish, reject (with a reason) or take down (with a reason). */
export async function decideTrending(input: unknown): Promise<AdminResponse> {
  const result = await runAction(await requireStaff(), "trending.decide", input);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/**
 * "Run now" (ops and founder): runs this hour's Trending job through the API's `trending.refresh` action.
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
  const r = await callApi(e.apiUrl, staff, "trending.refresh", {});
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
