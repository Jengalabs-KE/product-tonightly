import { describe, expect, it, vi } from "vitest";
import { CATEGORIES, createApi, isCategory, isPlaceCategory, NAIROBI_BBOX, pinFromRow } from "../src";

describe("categories", () => {
  it("has the 10 top-level categories", () => {
    expect(CATEGORIES).toHaveLength(10);
    expect(isCategory("nightlife")).toBe(true);
    expect(isCategory("casino")).toBe(false);
    expect(isCategory("other")).toBe(false);
    expect(isPlaceCategory("other")).toBe(true);
  });
});

describe("api client", () => {
  it("maps compact rows to place pins and drops unknown categories", () => {
    expect(pinFromRow({ id: "1", n: "Test Cafe", c: "food", s: "cafe", x: 36.8, y: -1.28, a: null }))
      .toEqual({
        id: "1",
        name: "Test Cafe",
        category: "food",
        subcategory: "cafe",
        location: { lng: 36.8, lat: -1.28 },
        address: null,
      });
    expect(pinFromRow({ id: "2", n: "X", c: "casino", s: null, x: 0, y: 0, a: null })).toBeNull();
  });

  it("calls the places_pins function with the bounding box and categories", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([{ id: "1", n: "A", c: "drinks", s: "bar", x: 36.8, y: -1.3, a: null }])),
    );
    const api = createApi({ url: "http://127.0.0.1:54321/", anonKey: "anon", fetch: fetchMock });
    const pins = await api.placePins(NAIROBI_BBOX, ["drinks"]);
    expect(pins).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:54321/rest/v1/rpc/places_pins");
    expect(JSON.parse(init.body as string)).toMatchObject({ min_lng: 36.65, cats: ["drinks"] });
  });

  it("throws an ApiError on a failed call", async () => {
    const api = createApi({
      url: "http://x",
      anonKey: "anon",
      fetch: async () => new Response("nope", { status: 500 }),
    });
    await expect(api.categoryCounts(NAIROBI_BBOX)).rejects.toThrow(/500/);
  });
});
