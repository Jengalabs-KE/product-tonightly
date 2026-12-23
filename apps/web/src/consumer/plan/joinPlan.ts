// Join a plan as the person signed in, through this site (guest-api/join): only the site can read the guest
// tokens this browser holds, and with them the person's own guest place becomes them instead of a second person.
import { ApiCallError, type RequestOf, type ResponseOf } from "@tonightly/contracts";
import { deviceId } from "../session/SessionProvider";

export type Joined = ResponseOf<"joinPlan">;

export async function joinPlan(getToken: (refused?: string) => Promise<string | null>, body: NonNullable<RequestOf<"joinPlan">["body"]>): Promise<Joined> {
  const device = deviceId(); // none when the browser cannot keep one: then no header, never a stand-in
  const send = async (token: string): Promise<Response> => {
    try {
      return await fetch("/guest-api/join", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${token}`, ...(device ? { "x-device-id": device } : {}) },
        body: JSON.stringify(body),
        cache: "no-store",
        keepalive: true, // a join already sent still arrives if the page is left
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ApiCallError(0, "network", "network error");
    }
  };
  const ended = () => new ApiCallError(401, "session_ended", "Your sign-in has ended. Sign in again.");
  const token = await getToken();
  if (!token) throw ended();
  let res = await send(token);
  if (res.status === 401) {
    // Refused: renew once. Joining twice is safe.
    const renewed = await getToken(token);
    if (!renewed || renewed === token) throw ended();
    res = await send(renewed);
  }
  const json = (await res.json().catch(() => null)) as (Joined & { error?: { code?: string; message?: string; retryAfterSeconds?: number } }) | null;
  if (res.ok && json?.planId) return json;
  const e = json?.error;
  throw new ApiCallError(res.status, (e?.code ?? "unavailable") as ConstructorParameters<typeof ApiCallError>[1], e?.message ?? "That didn't work on our side. Try again in a moment.", e?.retryAfterSeconds);
}
