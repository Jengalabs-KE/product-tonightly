import { describe, expect, it, vi } from "vitest";
import { estimateMinutes } from "../src/estimate.js";
import {
  OSRM_TRAFFIC_FACTOR,
  RoutingError,
  createOsrmProvider,
  estimatorProvider,
  travelMinutesByPlace,
  withFallback,
  type OsrmOptions,
} from "../src/provider.js";
import { P } from "./trips.js";

const RUSH = new Date("2026-12-02T18:00:00+03:00");
const NIGHT = new Date("2026-12-02T23:30:00+03:00");

const okFetch = (body: unknown) =>
  vi.fn(async () => ({ ok: true, status: 200, json: async () => body })) as unknown as OsrmOptions["fetch"] & ReturnType<typeof vi.fn>;

describe("estimatorProvider", () => {
  it("matches estimateMinutes", async () => {
    const r = await estimatorProvider.travel(P.yaya, P.sarit, RUSH);
    expect(r.minutes).toBe(estimateMinutes(P.yaya, P.sarit, RUSH));
    expect(r.source).toBe("estimate");
  });
  it("builds a matrix origins × destinations", async () => {
    const m = await estimatorProvider.matrix([P.yaya, P.southB], [P.sarit, P.kicc, P.hubKaren], RUSH);
    expect(m).toHaveLength(2);
    expect(m[0]).toHaveLength(3);
    expect(m[1]![1]!.minutes).toBe(estimateMinutes(P.southB, P.kicc, RUSH));
  });
  it("works when its methods are passed around on their own", async () => {
    const { matrix } = estimatorProvider;
    expect((await matrix([P.yaya], [P.sarit], RUSH))[0]![0]!.source).toBe("estimate");
  });
});

describe("createOsrmProvider", () => {
  it("calls the table service with lng,lat order and scales by the time band", async () => {
    const fetch = okFetch({ code: "Ok", durations: [[600]], distances: [[5200]] });
    const osrm = createOsrmProvider({ baseUrl: "http://osrm.test/", fetch });
    const r = await osrm.travel(P.yaya, P.sarit, RUSH);
    const url = fetch.mock.calls[0]![0] as string;
    expect(url).toBe(
      "http://osrm.test/table/v1/driving/36.787700,-1.292800;36.802300,-1.260600?sources=0&destinations=1&annotations=duration,distance",
    );
    expect(r).toEqual({ minutes: Math.round(10 * OSRM_TRAFFIC_FACTOR.evening_rush + 1), roadKm: 5.2, source: "routed", provider: "osrm" });
    const night = await osrm.travel(P.yaya, P.sarit, NIGHT);
    expect(night.minutes).toBeLessThan(r.minutes);
  });

  it("uses the foot profile and no traffic for walking", async () => {
    const fetch = okFetch({ code: "Ok", durations: [[300]] });
    const r = await createOsrmProvider({ baseUrl: "http://osrm.test", fetch }).travel(P.sarit, P.westgate, RUSH, "walk");
    expect(fetch.mock.calls[0]![0]).toContain("/table/v1/foot/");
    expect(r.minutes).toBe(5);
  });

  it("fails loudly on errors, no route, or too big a table", async () => {
    await expect(
      createOsrmProvider({ baseUrl: "x", fetch: okFetch({ code: "NoTable", message: "bad" }) }).travel(P.yaya, P.sarit, RUSH),
    ).rejects.toThrow(RoutingError);
    await expect(
      createOsrmProvider({ baseUrl: "x", fetch: okFetch({ code: "Ok", durations: [[null]] }) }).travel(P.yaya, P.sarit, RUSH),
    ).rejects.toThrow(/no route/);
    const down = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    await expect(createOsrmProvider({ baseUrl: "x", fetch: down }).travel(P.yaya, P.sarit, RUSH)).rejects.toThrow(/503/);
    const many = Array.from({ length: 60 }, () => P.yaya);
    await expect(createOsrmProvider({ baseUrl: "x", fetch: okFetch({}) }).matrix(many, many, RUSH)).rejects.toThrow(/table size/);
  });

  it("turns a network failure into a RoutingError", async () => {
    const boom = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    await expect(createOsrmProvider({ baseUrl: "x", fetch: boom }).travel(P.yaya, P.sarit, RUSH)).rejects.toThrow(RoutingError);
  });
});

describe("withFallback", () => {
  it("answers from the estimator when the engine is down, and reports why", async () => {
    const onError = vi.fn();
    const boom = vi.fn(async () => {
      throw new Error("down");
    });
    const p = withFallback(createOsrmProvider({ baseUrl: "x", fetch: boom }), estimatorProvider, onError);
    const r = await p.travel(P.yaya, P.sarit, RUSH);
    expect(r.source).toBe("estimate");
    expect(onError).toHaveBeenCalledOnce();
  });
  it("uses the engine when it works", async () => {
    const p = withFallback(createOsrmProvider({ baseUrl: "x", fetch: okFetch({ code: "Ok", durations: [[600]] }) }));
    expect((await p.travel(P.yaya, P.sarit, NIGHT)).source).toBe("routed");
  });
});

describe("travelMinutesByPlace", () => {
  it("returns place → member → minutes for the Huddle engine", async () => {
    const out = await travelMinutesByPlace(
      estimatorProvider,
      { memberA: P.yaya, memberB: P.southB },
      { rooftop: P.sarit, grill: P.hubKaren },
      RUSH,
    );
    expect(Object.keys(out)).toEqual(["rooftop", "grill"]);
    expect(out.rooftop.memberA).toBe(estimateMinutes(P.yaya, P.sarit, RUSH));
    expect(out.grill.memberB).toBe(estimateMinutes(P.southB, P.hubKaren, RUSH));
  });
});
