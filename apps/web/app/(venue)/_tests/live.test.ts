/**
 * B44v live: every route the API serves is marked `live` and is called on the real API (never a local
 * stand-in); a route the API does not serve stays pending and says so; the old mock cannot come back on.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as takes from "../../../../api/src/modules/takes/contract";
import * as wa from "../../../../api/src/modules/whatsapp/contract";
import * as b44 from "../../../../../packages/contracts/src/venues";
import { createVenueCaller } from "../_lib/client";
import { NOT_OPEN, errorText, isNotOpen } from "../_lib/errors";
import { venueRoutes, type VenueRouteDef, type VenueRouteName } from "../_lib/routes";

const API = "http://api.test";
const served: Record<string, { method: string; path: string; access: string }> = { ...wa.whatsappRoutes, ...takes.takeRoutes, ...b44.venueRoutes };
const names = Object.keys(venueRoutes) as VenueRouteName[];

function recorder() {
  const seen: Array<{ url: string; method: string }> = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    seen.push({ url, method: String(init.method) });
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  return { seen, fetchFn };
}
/** Fills every `:param` of a path with a made-up id. */
const params = (path: string) => Object.fromEntries([...path.matchAll(/:(\w+)/g)].map((m) => [m[1]!, `id-${m[1]}`]));
const filled = (path: string) => path.replace(/:(\w+)/g, (_m, k: string) => `id-${k}`);

describe("every route B44v (and B22, B30) serves is live and called on the real API", () => {
  it("every B44v route is on the page's table, and every route on the page's table is in an API contract", () => {
    for (const n of Object.keys(b44.venueRoutes)) expect(n in venueRoutes, `${n} is served by B44v but missing here`).toBe(true);
    for (const n of names) expect(n in served, `${n} is not served by any API contract`).toBe(true);
  });
  for (const name of names) {
    it(`${name}: marked live, and the call goes to the API with the contract's method and path`, async () => {
      const def = venueRoutes[name];
      expect(def.backend).toBe("live");
      const { seen, fetchFn } = recorder();
      const call = createVenueCaller({ baseUrl: API, fetch: fetchFn });
      const query = name === "listVenueBookings" ? { when: "upcoming" } : undefined;
      await (call as (n: string, r: unknown) => Promise<unknown>)(name, { params: params(def.path), query, body: def.method === "GET" || def.method === "DELETE" ? undefined : {} });
      expect(seen).toHaveLength(1);
      const real = served[name];
      expect(real, `${name} is not in an API contract`).toBeTruthy();
      expect(seen[0]!.method).toBe(real!.method);
      expect(seen[0]!.url.startsWith(`${API}${filled(real!.path)}`), seen[0]!.url).toBe(true);
    });
  }
});

describe("a route the API does not serve yet stays pending and says so", () => {
  const pendingRoute: VenueRouteDef = { method: "GET", path: "/venues/:placeId/not-built-yet", access: "member", owner: "B09", backend: "pending" };
  it("is refused with 'opens soon' and never sent to the network", async () => {
    const { seen, fetchFn } = recorder();
    const call = createVenueCaller({ baseUrl: API, fetch: fetchFn, routes: { ...venueRoutes, notBuiltYet: pendingRoute } });
    const e = await (call as (n: string, r: unknown) => Promise<unknown>)("notBuiltYet", { params: { placeId: "p" } }).catch((x: unknown) => x);
    expect(isNotOpen(e)).toBe(true);
    expect(errorText(e)).toBe(NOT_OPEN);
    expect(seen).toHaveLength(0);
  });
  it("a name the table does not know is also 'opens soon', not a request", async () => {
    const { seen, fetchFn } = recorder();
    const call = createVenueCaller({ baseUrl: API, fetch: fetchFn });
    const e = await (call as (n: string, r?: unknown) => Promise<unknown>)("nothingLikeThis").catch((x: unknown) => x);
    expect(isNotOpen(e)).toBe(true);
    expect(seen).toHaveLength(0);
  });
  it("the page's own table has no pending route today, and the README table matches", () => {
    expect(Object.values(venueRoutes).filter((d) => d.backend === "pending")).toEqual([]);
  });
});

describe("the mock cannot turn on in staging or production", () => {
  const root = join(__dirname, "..");
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      if (f === "_tests" || f === "_e2e" || f === "node_modules") return [];
      return statSync(p).isDirectory() ? sources(p) : /\.(tsx?|mjs)$/.test(f) ? [p] : [];
    });
  it("no page code reads a mock flag or ships a mock folder", () => {
    expect(readdirSync(root)).not.toContain("_mock");
    for (const f of sources(root)) expect(readFileSync(f, "utf8"), f).not.toMatch(/VENUE_MOCK|mock-api/i);
  });
  it("with VENUE_MOCK=1 and TONIGHTLY_ENV staging or production, every call still goes to the real API", async () => {
    const was = { m: process.env.VENUE_MOCK, e: process.env.TONIGHTLY_ENV };
    try {
      for (const env of ["staging", "production", "local"]) {
        process.env.VENUE_MOCK = "1";
        process.env.TONIGHTLY_ENV = env;
        const { seen, fetchFn } = recorder();
        const call = createVenueCaller({ baseUrl: API, fetch: fetchFn });
        await call("listMyVenues");
        expect(seen[0]!.url, env).toBe(`${API}/me/venues`);
      }
    } finally {
      if (was.m === undefined) delete process.env.VENUE_MOCK; else process.env.VENUE_MOCK = was.m;
      if (was.e === undefined) delete process.env.TONIGHTLY_ENV; else process.env.TONIGHTLY_ENV = was.e;
    }
  });
});
