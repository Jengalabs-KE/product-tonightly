/** The browser's client downloads the schemas only when first used, and then behaves like the real one. */
import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";
import { createLazyClient } from "../src/consumer/lib/lazy-client";

describe("lazy API client", () => {
  it("sends the call the real client would send", async () => {
    const fetch = vi.fn(async (_url: unknown, _init?: unknown) => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const api = createLazyClient({ baseUrl: "http://api.test/", fetch: fetch as typeof globalThis.fetch, headers: { "x-device-id": "d1" } });
    await expect(api.call("health")).resolves.toEqual({ ok: true });
    expect(fetch.mock.calls[0]![0]).toBe("http://api.test/health");
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: "GET", headers: { "x-device-id": "d1" } });
  });

  it("keeps errors as ApiCallError", async () => {
    const fetch = async () => new Response(JSON.stringify({ error: { code: "not_found", message: "No." } }), { status: 404 });
    const api = createLazyClient({ baseUrl: "http://api.test", fetch });
    const e = await api.call("health").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect(e).toMatchObject({ status: 404, code: "not_found" });
  });
});
