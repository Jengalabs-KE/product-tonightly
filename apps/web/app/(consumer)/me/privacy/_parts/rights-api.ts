// Calls to the data-rights routes (B37r): GET/POST/DELETE /me/account-deletion and GET /me/data-export.
// They live in the API's privacy module, not in packages/contracts yet, so the typed client cannot
// call them; this file makes the same requests by hand, with the same token and device header.
import { ApiCallError, ErrorCode } from "@tonightly/contracts";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId } from "@/src/consumer/session/SessionProvider";

export type DeletionStatus = { scheduled: boolean; deleteAt: string | null; keepTakes: boolean; dueBy: string | null };

/** The session SessionProvider keeps (same key). Follow-up for its owner: expose getToken instead. */
const SESSION_KEY = "tn.session.v1";

export function storedToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as { accessToken?: unknown };
    return typeof s.accessToken === "string" ? s.accessToken : null;
  } catch {
    return null;
  }
}

async function errorOf(res: Response): Promise<ApiCallError> {
  try {
    const j = (await res.json()) as { error?: { code?: string; message?: string; retryAfterSeconds?: number } };
    const code = ErrorCode.safeParse(j.error?.code);
    if (j.error?.message) return new ApiCallError(res.status, code.success ? code.data : "internal", j.error.message, j.error.retryAfterSeconds);
  } catch {
    // not JSON
  }
  return new ApiCallError(res.status, "internal", "That didn't work on our side. Try again in a moment.");
}

async function send(method: "GET" | "POST" | "DELETE", path: string, token: string, body?: unknown): Promise<Response> {
  let res: Response;
  const device = deviceId();
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(device ? { "x-device-id": device } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiCallError(0, "network", "We can't reach Plansy right now.");
  }
  if (!res.ok) throw await errorOf(res);
  return res;
}

export function isDeletionStatus(v: unknown): v is DeletionStatus {
  const o = v as Record<string, unknown> | null;
  return !!o && typeof o.scheduled === "boolean" && typeof o.keepTakes === "boolean" &&
    (o.deleteAt === null || typeof o.deleteAt === "string") && (o.dueBy === null || typeof o.dueBy === "string");
}

async function status(res: Response): Promise<DeletionStatus> {
  const j: unknown = await res.json();
  if (!isDeletionStatus(j)) throw new ApiCallError(500, "internal", "That didn't work on our side. Try again in a moment.");
  return j;
}

export const rights = {
  deletionStatus: async (token: string) => status(await send("GET", "/me/account-deletion", token)),
  requestDeletion: async (token: string, keepTakes: boolean) =>
    status(await send("POST", "/me/account-deletion", token, { confirm: "DELETE", keepTakes })),
  cancelDeletion: async (token: string) => status(await send("DELETE", "/me/account-deletion", token)),
  /** The zip and the file name the API suggests. */
  download: async (token: string): Promise<{ blob: Blob; fileName: string }> => {
    const res = await send("GET", "/me/data-export", token);
    const m = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
    // Cross-origin, the browser hides content-disposition unless the API exposes it: name it here then.
    return { blob: await res.blob(), fileName: m?.[1] ?? `plansy-data-${new Date().toISOString().slice(0, 10)}.zip` };
  },
};

/** "Tue 9 Dec" in the city's time zone. */
export function deletionDay(iso: string): string {
  return new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));
}
