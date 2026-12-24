// pwalk13 M1: only someone on the venue's team can drop the public page's cached reads.
import { afterEach, describe, expect, it, vi } from "vitest";

const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag }));
const { POST } = await import("./route");

const ID = "0eb3c8b6-1a39-5abb-9b4f-63f852d68398";
const call = (placeId: string, headers: Record<string, string> = {}) =>
  POST(new Request("http://web.test/", { method: "POST", headers }), { params: Promise.resolve({ placeId }) });

afterEach(() => { vi.unstubAllGlobals(); revalidateTag.mockReset(); });

describe("POST /api/places/:placeId/refresh", () => {
  it("drops the place's reads at once when the API says the caller is on the team", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const res = await call(ID, { authorization: "Bearer made-up", "x-device-id": "d1" });
    expect(res.status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledWith(`place:${ID}`, { expire: 0 });
    expect(fetch.mock.calls[0]![0]).toContain(`/venues/${ID}/listing`);
    expect(fetch.mock.calls[0]![1]).toMatchObject({ cache: "no-store", headers: { authorization: "Bearer made-up", "x-device-id": "d1" } });
  });

  it("does nothing for a stranger, a signed-out caller or an address that is no place", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    expect((await call(ID, { authorization: "Bearer other" })).status).toBe(403);
    expect((await call(ID)).status).toBe(401);
    expect((await call("../x", { authorization: "Bearer other" })).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("says so when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
    expect((await call(ID, { authorization: "Bearer made-up" })).status).toBe(503);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
