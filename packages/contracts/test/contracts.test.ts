import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ApiCallError,
  CreatePitchBody,
  createClient,
  fillPath,
  OtpVerifyBody,
  PlaceSearchQuery,
  PlanLoop,
  PutAvailabilityBody,
  routes,
  TimeRange,
  type RouteName,
} from "../src/index";

describe("route table", () => {
  const names = Object.keys(routes) as RouteName[];

  it("every :param in a path has a params schema with that key, and nothing else", () => {
    for (const n of names) {
      const def = routes[n];
      const keys = [...def.path.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1]!).sort();
      const schema = "params" in def ? (def.params as z.ZodObject) : undefined;
      expect(Object.keys(schema?.shape ?? {}).sort(), n).toEqual(keys);
    }
  });

  it("staff routes name their roles; only GET routes have a query (resetPlanLink's confirm is the one exception)", () => {
    for (const n of names) {
      const def = routes[n];
      if (def.access === "staff") expect("staffRoles" in def && def.staffRoles!.length > 0, n).toBe(true);
      if ("query" in def && n !== "resetPlanLink") expect(def.method, n).toBe("GET");
      if ("body" in def) expect(def.method, n).not.toBe("GET");
    }
  });

  it("fills paths and refuses a missing parameter", () => {
    expect(fillPath("/plans/:planId/pitches/:pitchId", { planId: "a", pitchId: "b c" })).toBe("/plans/a/pitches/b%20c");
    expect(() => fillPath("/plans/:planId", {})).toThrow(/planId/);
  });
});

describe("schemas", () => {
  it("time ranges must end after they start", () => {
    expect(TimeRange.safeParse({ start: "2026-12-04T16:00:00Z", end: "2026-12-04T18:00:00Z" }).success).toBe(true);
    expect(TimeRange.safeParse({ start: "2026-12-04T18:00:00Z", end: "2026-12-04T16:00:00Z" }).success).toBe(false);
    expect(TimeRange.safeParse({ start: "2026-12-04T16:00:00Z", end: "2026-12-04T18:00:00Z", extra: 1 }).success).toBe(false);
  });

  it("a pitch is a place or an event, not both", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(CreatePitchBody.safeParse({ placeId: id }).success).toBe(true);
    expect(CreatePitchBody.safeParse({ placeId: id, eventId: id }).success).toBe(false);
    expect(CreatePitchBody.safeParse({}).success).toBe(false);
    expect(CreatePitchBody.parse({ placeId: id }).source).toBe("search");
  });

  it("codes are 6 digits; other_time needs ranges; near is lat,lng", () => {
    expect(OtpVerifyBody.safeParse({ phone: "+254000100001", code: "12345" }).success).toBe(false);
    expect(PutAvailabilityBody.safeParse({ answer: "other_time" }).success).toBe(false);
    expect(PlaceSearchQuery.parse({ near: "-1.29,36.78" }).near).toEqual({ lat: -1.29, lng: 36.78 });
    expect(PlaceSearchQuery.safeParse({ near: "-100,36" }).success).toBe(false);
  });
});

describe("client", () => {
  it("builds the request, sends the token, and checks the response", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const client = createClient({
      baseUrl: "http://x.test/",
      validate: true,
      getToken: () => "tok",
      fetch: (async (url: string, init: RequestInit) => {
        seen.push({ url, init });
        return new Response(JSON.stringify({ places: [] }), { status: 200 });
      }) as typeof fetch,
    });
    await client.call("searchPlaces", { query: { q: "grill", near: { lat: -1.2, lng: 36.8 } as never } });
    expect(seen[0]!.url).toBe("http://x.test/places?q=grill&near=-1.2%2C36.8");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("turns error bodies into ApiCallError, and refuses responses that break the contract", async () => {
    const reply = (status: number, body: unknown) =>
      createClient({ baseUrl: "http://x.test", validate: true, fetch: (async () => new Response(JSON.stringify(body), { status })) as typeof fetch });
    await expect(reply(429, { error: { code: "rate_limited", message: "wait", retryAfterSeconds: 9 } }).call("health")).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
      retryAfterSeconds: 9,
    });
    await expect(reply(500, "oops").call("health")).rejects.toBeInstanceOf(ApiCallError);
    await expect(reply(200, { ok: "yes" }).call("health")).rejects.toThrow();
  });
});

describe("guest link error codes", () => {
  it("the typed client reads link_gone, guest_token_invalid and join_needs_approval as themselves", async () => {
    for (const [status, code] of [[404, "link_gone"], [401, "guest_token_invalid"], [409, "join_needs_approval"]] as const) {
      const fetchStub = (async () =>
        new Response(JSON.stringify({ error: { code, message: "Plain words." } }), { status, headers: { "content-type": "application/json" } })) as typeof fetch;
      const client = createClient({ baseUrl: "http://api.test", fetch: fetchStub });
      const err = await client.call("getGuestPlan",{ params: { linkCode: "abc123" } }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiCallError);
      expect((err as ApiCallError).code).toBe(code);
      expect((err as ApiCallError).status).toBe(status);
    }
  });
});

describe("PlanLoop limitHiding", () => {
  const base = {
    mode: "simple",
    shape: "pick_place",
    headCount: null,
    cutoff: null,
    lockAt: null,
    rsvpBy: null,
    lockReason: null,
    decidedPitchId: null,
    slots: [],
  };
  it("keeps limitHiding (a count and a line) and still parses without it", () => {
    const withIt = PlanLoop.parse({ ...base, limitHiding: { places: 5, of: 8, line: "One limit is hiding 5 places." } });
    expect(withIt.limitHiding).toEqual({ places: 5, of: 8, line: "One limit is hiding 5 places." });
    expect(PlanLoop.parse({ ...base, limitHiding: null }).limitHiding).toBeNull();
    expect(PlanLoop.parse(base).limitHiding).toBeUndefined();
  });
  it("keeps the organiser's age line and still parses without it", () => {
    expect(PlanLoop.parse({ ...base, ageLine: "An age answer is missing." }).ageLine).toBe("An age answer is missing.");
    expect(PlanLoop.parse({ ...base, ageLine: null }).ageLine).toBeNull();
    expect(PlanLoop.parse(base).ageLine).toBeUndefined();
  });
});
