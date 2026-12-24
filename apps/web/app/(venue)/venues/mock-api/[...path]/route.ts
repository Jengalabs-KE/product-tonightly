/**
 * LOCAL MOCK endpoint for the venue routes B09 has not built (see ../../../_mock/handlers.ts).
 * 404 unless VENUE_MOCK=1 in a local or test environment. The caller and their venues come from the
 * real API (getMe, B22's listMyVenueClaims), never from the request itself.
 */
import { fullAddress } from "../../../../../src/public-address";
import { ApiCallError, createClient } from "@tonightly/contracts";
import { createVenueCaller } from "../../../_lib/client";
import { matchRoute, venueRoutes } from "../../../_lib/routes";
import type { StaffRole } from "../../../_lib/types";
import { loadVenueMock, venueMockOn } from "../../../_mock/gate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };
const PUBLIC_BASE = "/venues/mock-api";
const apiUrl = () => process.env.API_URL || fullAddress(process.env.NEXT_PUBLIC_API_URL) || fullAddress(process.env.NEXT_PUBLIC_TONIGHTLY_API_URL) || "http://127.0.0.1:5185";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const err = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

type Who = { userId: string; staffOf: Map<string, StaffRole>; at: number };
const cache = new Map<string, Who>();

async function whoIs(req: Request): Promise<Who | null> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < 5_000) return hit;
  const api = createClient({ baseUrl: apiUrl(), getToken: () => token });
  let me;
  try {
    me = await api.call("getMe");
  } catch (e) {
    if (e instanceof ApiCallError && e.status === 401) return null;
    throw e;
  }
  const staffOf = new Map<string, StaffRole>();
  if (me.kind === "member") {
    const venue = createVenueCaller({ baseUrl: apiUrl(), mockBase: PUBLIC_BASE, mockOn: false, getToken: () => token });
    const { claims } = await venue("listMyVenueClaims");
    for (const c of claims) if (c.status === "verified") staffOf.set(c.placeId, c.role === "owner" ? "owner" : "manager");
  }
  const who = { userId: me.id, staffOf, at: Date.now() };
  cache.set(token, who);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return who;
}

async function getPlace(placeId: string) {
  const api = createClient({ baseUrl: apiUrl() });
  try {
    const { place } = await api.call("getPlace", { params: { placeId } });
    return place;
  } catch (e) {
    if (e instanceof ApiCallError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

async function run(req: Request, ctx: Ctx): Promise<Response> {
  if (!venueMockOn()) return err(404, "not_found", "Not found.");
  const { path } = await ctx.params;
  const mock = await loadVenueMock();

  // The one-time upload link and the photo files it stores.
  if (path[0] === "upload" && path.length === 2 && req.method === "PUT") {
    const bytes = Buffer.from(await req.arrayBuffer());
    const r = mock.receiveUpload(path[1]!, req.headers.get("content-type"), bytes);
    return json(r.body, r.status);
  }
  if (path[0] === "files" && req.method === "GET") {
    const f = mock.servedFile(path.slice(1).join("/"));
    if (!f) return err(404, "not_found", "Not found.");
    return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.contentType, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } });
  }

  const url = new URL(req.url);
  const m = matchRoute(req.method, `/${path.map(encodeURIComponent).join("/")}`);
  if (!m || venueRoutes[m.name].backend !== "pending") return err(404, "not_found", "Not found.");
  const who = await whoIs(req);
  if (!who) return err(401, "unauthorised", "Sign in first.");
  let body: unknown;
  if (req.method !== "GET" && req.method !== "DELETE") {
    try {
      body = await req.json();
    } catch {
      return err(400, "bad_request", "Send JSON.");
    }
  }
  const r = await mock.handle(m.name, m.params, url.searchParams, body, who, { getPlace, publicBase: PUBLIC_BASE });
  return json(r.body, r.status);
}

const safe = (req: Request, ctx: Ctx) =>
  run(req, ctx).catch((e: unknown) => {
    console.error("venue mock", e);
    return err(500, "internal", "That didn't work on our side.");
  });

export const GET = safe;
export const POST = safe;
export const PUT = safe;
export const PATCH = safe;
export const DELETE = safe;
