import "server-only";
import { adminResponse } from "../contract/admin.ts";
import { weeklyReport, type WeeklyReport } from "../contract/weekly.ts";
import { canOpen } from "../lib/roles.ts";
import { env } from "./env.ts";
import type { Staff } from "./session.ts";

export type WeeklyRead = { ok: true; report: WeeklyReport } | { ok: false; message: string };

/**
 * The weekly summary, from the API with the staff member's own token. The counting lives in the API
 * alone, so there is no local stand-in: without ADMIN_API_URL there is nothing to show. The API checks
 * the token, the staff role and the second factor again.
 */
export async function readWeekly(staff: Staff, week?: string): Promise<WeeklyRead> {
  if (!canOpen("weekly", staff.roles)) return { ok: false, message: "Your role cannot do that." };
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") return { ok: false, message: "Confirm your second factor first." };
  if (!e.apiUrl) return { ok: false, message: "The weekly summary needs the API (ADMIN_API_URL)." };
  const query = week ? `?${new URLSearchParams({ week })}` : "";
  try {
    const res = await fetch(`${e.apiUrl.replace(/\/$/, "")}/admin/weekly-summary${query}`, {
      headers: {
        accept: "application/json",
        authorization: `Bearer ${staff.accessToken}`,
        ...(e.staffGatewaySecret ? { "x-staff-gateway": e.staffGatewaySecret } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const body = adminResponse.safeParse(await res.json().catch(() => null));
    if (body.success && !body.data.ok) return { ok: false, message: body.data.error.message };
    const report = body.success && body.data.ok ? weeklyReport.safeParse(body.data.result) : null;
    if (report?.success) return { ok: true, report: report.data };
    return { ok: false, message: `The API answered ${res.status} without a usable body.` };
  } catch {
    return { ok: false, message: "The API could not be reached." };
  }
}
