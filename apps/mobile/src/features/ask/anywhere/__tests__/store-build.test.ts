// pn13: in the store build the poster port and the link reader never use the made-up Nairobi.
import type { Client } from "@tonightly/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shell/Shell", () => ({ useApi: () => ({ call: vi.fn() }) }));

const { appLinkReader, appPosterPort, closedPosters } = await import("../shared/useLinksAndPosters");

const api = { call: vi.fn() } as unknown as Client;
const IMAGE = { uri: "blob:p", mimeType: "image/png" as const, bytes: 10, name: "amapiano-friday.png" };

afterEach(() => vi.unstubAllEnvs());

describe("the poster port", () => {
  it("marker off: the fixture when chosen or when the submission route is missing, live otherwise (unchanged)", () => {
    expect(appPosterPort(api, { fixtureChosen: true, routeReady: true, store: false })?.mode).toBe("fixture");
    expect(appPosterPort(api, { fixtureChosen: false, routeReady: false, store: false })?.mode).toBe("fixture");
    expect(appPosterPort(api, { fixtureChosen: false, routeReady: true, store: false })?.mode).toBe("live");
  });

  it("marker on, EXPO_PUBLIC_TILLY=fixture: live when the route exists, never the fixture", () => {
    expect(appPosterPort(api, { fixtureChosen: true, routeReady: true, store: true })?.mode).toBe("live");
  });

  it("marker on, route missing: no port at all, even with EXPO_PUBLIC_TILLY=fixture", () => {
    expect(appPosterPort(api, { fixtureChosen: true, routeReady: false, store: true })).toBeNull();
    expect(appPosterPort(api, { fixtureChosen: false, routeReady: false, store: true })).toBeNull();
  });

  it("the real variables are read: marker plus fixture switch gives a live or closed port", () => {
    vi.stubEnv("EXPO_PUBLIC_TILLY", "fixture");
    expect(appPosterPort(api, { routeReady: false })?.mode).toBe("fixture");
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect(appPosterPort(api, { routeReady: false })).toBeNull();
    expect(appPosterPort(api, { routeReady: true })?.mode).toBe("live");
  });

  it("the closed port the sheet gets says plainly it is not switched on, and reads nothing", async () => {
    const say = /isn't switched on/;
    await expect(closedPosters.readPoster(IMAGE)).rejects.toThrow(say);
    await expect(closedPosters.readText({ text: "Amapiano Friday" })).rejects.toThrow(say);
    await expect(closedPosters.confirm("id", {}, false)).rejects.toThrow(say);
  });
});

describe("the link reader", () => {
  it("marker off and the fixture chosen: the fixture reads its made-up pages (unchanged)", async () => {
    const r = await appLinkReader({ fixtureChosen: true, store: false }).read("https://lantern-house.example/menu");
    expect(r.status).toBe("read");
  });

  it("marker on, EXPO_PUBLIC_TILLY=fixture: every page is refused, none is read", async () => {
    const reader = appLinkReader({ fixtureChosen: true, store: true });
    for (const url of ["https://lantern-house.example/menu", "https://tickets.example/jazz"]) expect(await reader.read(url)).toEqual({ status: "refused" });
  });

  it("the real variables are read", async () => {
    vi.stubEnv("EXPO_PUBLIC_TILLY", "fixture");
    vi.stubEnv("EXPO_PUBLIC_TILLY_FAST", "1");
    expect((await appLinkReader().read("https://lantern-house.example/menu")).status).toBe("read");
    vi.stubEnv("EXPO_PUBLIC_STORE_BUILD", "1");
    expect((await appLinkReader().read("https://lantern-house.example/menu")).status).toBe("refused");
  });
});
