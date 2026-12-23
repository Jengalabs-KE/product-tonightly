import "server-only";
import { adminResponse, type AdminResponse } from "../contract/admin.ts";
import { env } from "../server/env.ts";
import type { Staff } from "../server/session.ts";
import { testerActions, type TesterActionName } from "./contract.ts";

const no = (code: "forbidden" | "invalid" | "unauthenticated" | "unavailable", message: string): AdminResponse => ({ ok: false, error: { code, message } });

/** Sends one tester action to the API, which checks the token, the second factor and the role again. */
export async function runTesterAction(staff: Staff, name: TesterActionName, rawInput: unknown): Promise<AdminResponse> {
  if (!Object.hasOwn(testerActions, name)) return no("invalid", "Unknown action.");
  if (!staff.roles.includes("founder")) return no("forbidden", "Your role cannot do that.");
  const parsed = testerActions[name].input.safeParse(rawInput);
  if (!parsed.success) return no("invalid", parsed.error.issues[0]?.message ?? "Check the form.");
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") return no("unauthenticated", "Confirm your second factor first.");
  if (!e.apiUrl) return no("unavailable", "No API is set (ADMIN_API_URL). Codes can also be made on the server: docs/ops/TESTER-CODES.md.");
  try {
    const res = await fetch(`${e.apiUrl.replace(/\/$/, "")}/admin/actions/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${staff.accessToken}`,
        ...(e.staffGatewaySecret ? { "x-staff-gateway": e.staffGatewaySecret } : {}),
      },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const body = adminResponse.safeParse(await res.json().catch(() => null));
    return body.success ? body.data : no("unavailable", `The API answered ${res.status} without a usable body.`);
  } catch {
    return no("unavailable", "The API could not be reached.");
  }
}
