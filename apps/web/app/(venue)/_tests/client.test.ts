import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { createVenueCaller } from "../_lib/client";
import { NotOpenYet, errorText } from "../_lib/errors";
import { matchRoute, venueRoutes } from "../_lib/routes";

function fakeFetch(status: number, body: unknown, seen: Array<{ url: string; init: RequestInit }>) {
  return (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return new Response(body === undefined ? "" : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

describe("venue caller", () => {
  it("sends live routes to the API with the token and device header", async () => {
    const seen: Array<{ url: string; init: RequestInit }> = [];
    const call = createVenueCaller({ baseUrl: "http://api.test/", mockBase: "/venues/mock-api", mockOn: true, getToken: () => "tok", headers: { "x-device-id": "web-venue-1" }, fetch: fakeFetch(200, { whatsapp: { state: "off" } }, seen) });
    await call("getVenueWhatsapp", { params: { placeId: "p/1" } });
    expect(seen[0]!.url).toBe("http://api.test/venues/p%2F1/whatsapp");
    const h = seen[0]!.init.headers as Record<string, string>;
    expect(h.authorization).toBe("Bearer tok");
    expect(h["x-device-id"]).toBe("web-venue-1");
  });
  it("sends pending routes to the mock only when it is on, and says 'opens soon' otherwise", async () => {
    const seen: Array<{ url: string; init: RequestInit }> = [];
    const on = createVenueCaller({ baseUrl: "http://api.test", mockBase: "/venues/mock-api", mockOn: true, fetch: fakeFetch(200, { bookings: [], nextBefore: null }, seen) });
    await on("listVenueBookings", { params: { placeId: "abc" }, query: { when: "past" } });
    expect(seen[0]!.url).toBe("/venues/mock-api/venues/abc/bookings?when=past");
    const off = createVenueCaller({ baseUrl: "http://api.test", mockBase: "/venues/mock-api", mockOn: false, fetch: fakeFetch(200, {}, seen) });
    await expect(off("getVenueMenu", { params: { placeId: "abc" } })).rejects.toBeInstanceOf(NotOpenYet);
    expect(seen).toHaveLength(1);
  });
  it("turns API errors into the shared error class, with the API's words", async () => {
    const call = createVenueCaller({ baseUrl: "http://api.test", mockBase: "/m", mockOn: true, fetch: fakeFetch(403, { error: { code: "forbidden", message: "This page is for the venue's team." } }, []) });
    const e = await call("getVenueListing", { params: { placeId: "x" } }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect((e as ApiCallError).status).toBe(403);
    expect(errorText(e)).toBe("This page is for the venue's team.");
    const broke = createVenueCaller({ baseUrl: "http://api.test", mockBase: "/m", mockOn: true, fetch: fakeFetch(502, undefined, []) });
    expect(errorText(await broke("listMyVenues").catch((x: unknown) => x))).toMatch(/our side/);
  });
  it("matches paths to route names, static before dynamic", () => {
    expect(matchRoute("GET", "/venues/p1/menu/extractions/d1")).toEqual({ name: "getMenuExtraction", params: { placeId: "p1", draftId: "d1" } });
    expect(matchRoute("POST", "/venue-claims/uploads")?.name).toBe("startClaimUpload");
    expect(matchRoute("POST", "/venue-claims")?.name).toBe("startVenueClaim");
    expect(matchRoute("GET", "/venues/p1/nothing")).toBeNull();
  });
  it("marks exactly the B09 routes as pending; the listing (ps2010) is live", () => {
    for (const n of ["getVenueListing", "updateVenueListing", "confirmVenueListing"] as const) expect(venueRoutes[n].backend, n).toBe("live");
    for (const [name, def] of Object.entries(venueRoutes)) expect(def.backend === "pending", name).toBe(def.owner === "B09");
  });
});
