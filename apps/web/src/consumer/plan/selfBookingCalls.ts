// The organiser's self-booking calls (apps/api/src/modules/bookings/self). These routes are in the
// contract's own table (packages/contracts/src/bookings.ts), not yet in the shared route table the
// session's client reads, so this small caller reads that table directly. Same rules as the client:
// bearer token, JSON in and out, the API's error body turned into an ApiCallError.
import { ApiCallError, type selfBookingRoutes } from "@tonightly/contracts";

export type SelfCaller = { getToken: (refused?: string) => Promise<string | null>; baseUrl: string; fetch?: typeof fetch; headers?: Record<string, string> };

type Name = "planBooking" | "bookingTrust" | "recordSelfBooking" | "answerSelfBooking" | "tellNameChange" | "cancelSelfBooking";
type Out<T extends { parse: (v: unknown) => unknown }> = ReturnType<T["parse"]>;
type Routes = typeof selfBookingRoutes;
type Params = { planId: string; bookingId?: string };
type NoBody = "planBooking" | "bookingTrust" | "tellNameChange" | "cancelSelfBooking";
type Req<N extends Name> = N extends NoBody ? { params: Params } : { params: Params; body: Out<Routes[Exclude<N, NoBody>]["body"]> };
type Res<N extends Name> = Out<Routes[N]["response"]>;

export async function callSelf<N extends Name>(c: SelfCaller, name: N, req: Req<N>): Promise<Res<N>> {
  // The schemas download with the first call, not with the first screen (as in ../lib/lazy-client).
  const { ErrorBody, fillPath, selfBookingRoutes: table } = await import("@tonightly/contracts").catch((e: unknown) => {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
  });
  const def = table[name];
  const r = req as { params: Record<string, string>; body?: unknown };
  const headers: Record<string, string> = { accept: "application/json", ...c.headers };
  const token = await c.getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (r.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await (c.fetch ?? fetch)(c.baseUrl.replace(/\/$/, "") + fillPath(def.path, r.params), { method: def.method, headers, body: r.body === undefined ? undefined : JSON.stringify(r.body) });
  } catch (e) {
    throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
  }
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiCallError(res.status, res.ok ? "internal" : "unavailable", `HTTP ${res.status}: not a JSON answer`);
  }
  if (!res.ok) {
    const parsed = ErrorBody.safeParse(json);
    if (parsed.success) {
      const e = parsed.data.error;
      if (e.code === "session_ended" && token) void c.getToken(token); // the sign-in is over: the session clears it
      throw new ApiCallError(res.status, e.code, e.message, e.retryAfterSeconds, e.issues);
    }
    throw new ApiCallError(res.status, "internal", `HTTP ${res.status}`);
  }
  return def.response.parse(json) as Res<N>;
}

export { phaseOf, type Phase, type SelfBooking } from "./selfBookingPhase";
