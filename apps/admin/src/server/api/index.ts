import "server-only";
import { adminActions, adminResponse, canRun, type AdminActionName, type AdminResponse } from "../../contract/admin.ts";
import { env } from "../env.ts";
import type { Staff } from "../session.ts";
import { authClient } from "../supabase.ts";
import { runLocal } from "./local.ts";

/** One `POST /admin/actions/{name}` as this staff member, through the staff gateway when there is one. */
export async function callApi(apiUrl: string, staff: Staff, name: string, input: unknown): Promise<AdminResponse> {
  const gateway = env().staffGatewaySecret;
  try {
    const res = await fetch(`${apiUrl.replace(/\/$/, "")}/admin/actions/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${staff.accessToken}`,
        ...(gateway ? { "x-staff-gateway": gateway } : {}),
      },
      body: JSON.stringify(input),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const body = adminResponse.safeParse(await res.json().catch(() => null));
    if (body.success) return body.data;
    return { ok: false, error: { code: "unavailable", message: `The API answered ${res.status} without a usable body.` } };
  } catch {
    return { ok: false, error: { code: "unavailable", message: "The API could not be reached." } };
  }
}

/**
 * Every staff action goes through here: the input is checked against the contract, then sent to
 * the API or, on a developer machine without the API, to the local stand-in.
 */
export async function runAction<N extends AdminActionName>(staff: Staff, name: N, rawInput: unknown): Promise<AdminResponse> {
  const spec = adminActions[name];
  if (!canRun(name, staff.roles)) {
    return { ok: false, error: { code: "forbidden", message: "Your role cannot do that." } };
  }
  const parsed = spec.input.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: { code: "invalid", message: first?.message ?? "Check the form." } };
  }
  const input = parsed.data as Record<string, unknown>;
  const e = env();
  if (e.requireMfa && staff.aal !== "aal2") {
    return { ok: false, error: { code: "unauthenticated", message: "Confirm your second factor first." } };
  }

  if (e.apiUrl) return callApi(e.apiUrl, staff, name, input);

  if (e.localDbUrl) {
    // The stand-in does what the API must: take the actor from a token the auth server accepts.
    const { data, error } = await authClient().auth.getUser(staff.accessToken);
    if (error || !data.user || data.user.id !== staff.userId) {
      return { ok: false, error: { code: "unauthenticated", message: "Sign in again." } };
    }
    return runLocal(e.localDbUrl, data.user.id, name, input);
  }

  return { ok: false, error: { code: "unavailable", message: "No API is set (ADMIN_API_URL)." } };
}
