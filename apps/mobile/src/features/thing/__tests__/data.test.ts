/**
 * The real source of the thing-to-do page: the route it asks, the session it sends, what it does with a 404, a
 * dropped network and a stale token, and how a save is made. A fake fetch stands in for the API.
 */
import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";
import { makeThingSource } from "../data";
import { FOREST_WALK } from "./fixtures";

type Call = { url: string; init: RequestInit };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function setup(answer: (call: Call, n: number) => Response | Promise<Response>, o: { signedIn?: boolean; tokens?: string[] } = {}) {
  const calls: Call[] = [];
  const tokens = [...(o.tokens ?? ["token-1"])];
  const session = {
    getAccessToken: vi.fn(async () => tokens.shift() ?? null),
    invalidateAccess: vi.fn(),
    getState: () => ({ status: o.signedIn === false ? "signedOut" : "signedIn" }),
  };
  const api = { call: vi.fn(async (name: string) => (name === "listSaves" ? { saves: [{ id: "save-9", activityId: "act-saved" }, { id: "save-1", placeId: "p1" }] } : {})) };
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return answer({ url: String(url), init }, calls.length);
  }) as unknown as typeof fetch;
  const source = makeThingSource({ session, api, deviceId: "device-1" } as never, f);
  return { source, calls, session, api };
}

describe("the thing-to-do source", () => {
  it("asks GET /activities/:activityId with the device and the token", async () => {
    const { source, calls } = setup(() => json(200, { activity: FOREST_WALK }));
    const r = await source.get("act-forest-walk");
    expect(r.activity.title).toBe("Forest walk");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toMatch(/\/activities\/act-forest-walk$/);
    expect(calls[0]!.init.method).toBe("GET");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer token-1");
    expect(headers["x-device-id"]).toBe("device-1");
  });

  it("works signed out: no token, no authorization header", async () => {
    const { source, calls } = setup(() => json(200, { activity: FOREST_WALK }), { signedIn: false, tokens: [] });
    await source.get("act-forest-walk");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it("a 404 is an ApiCallError the page reads as 'not found'", async () => {
    const { source } = setup(() => json(404, { error: { code: "not_found", message: "No such thing to do." } }));
    await expect(source.get("gone")).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("a dropped network is a network error the page reads as 'offline'", async () => {
    const { source } = setup(() => { throw new TypeError("Network request failed"); });
    const e = await source.get("x").catch((err: unknown) => err);
    expect(e).toBeInstanceOf(ApiCallError);
    expect(e).toMatchObject({ status: 0, code: "network" });
  });

  it("retries once with a fresh token after a 401", async () => {
    const { source, calls, session } = setup((_c, n) => (n === 1 ? json(401, { error: { code: "unauthorized", message: "Expired." } }) : json(200, { activity: FOREST_WALK })), { tokens: ["old", "new"] });
    const r = await source.get("act-forest-walk");
    expect(r.activity.id).toBe(FOREST_WALK.id);
    expect(session.invalidateAccess).toHaveBeenCalledWith("old");
    expect((calls[1]!.init.headers as Record<string, string>).authorization).toBe("Bearer new");
  });

  it("an answer that is not JSON is an error, not a crash", async () => {
    const { source } = setup(() => new Response("<html>", { status: 200 }));
    await expect(source.get("x")).rejects.toBeInstanceOf(ApiCallError);
  });

  it("lists the saved things to do from the saves list", async () => {
    const { source } = setup(() => json(200, {}));
    expect([...(await source.savedIds())]).toEqual(["act-saved"]);
  });

  it("signed out, nothing is saved and the list is not asked for", async () => {
    const { source, api } = setup(() => json(200, {}), { signedIn: false });
    expect((await source.savedIds()).size).toBe(0);
    expect(api.call).not.toHaveBeenCalled();
  });

  it("saves with PUT /me/saves {activityId}, then unsaves by the save's ID", async () => {
    const { source, calls, api } = setup((c) => (c.init.method === "PUT" ? json(200, { save: { id: "save-77" } }) : json(200, {})));
    expect(await source.toggleSave("act-forest-walk", false)).toBe(true);
    expect(calls[0]!.url).toMatch(/\/me\/saves$/);
    expect(calls[0]!.init.method).toBe("PUT");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ activityId: "act-forest-walk" });
    expect(await source.toggleSave("act-forest-walk", true)).toBe(false);
    expect(api.call).toHaveBeenCalledWith("deleteSave", { params: { saveId: "save-77" } });
  });

  it("a save the API refuses (it does not take activityId yet) rejects, so the page can say so", async () => {
    const { source } = setup(() => json(400, { error: { code: "bad_request",message: "Unknown field activityId." } }));
    await expect(source.toggleSave("act-forest-walk", false)).rejects.toMatchObject({ status: 400 });
  });
});
