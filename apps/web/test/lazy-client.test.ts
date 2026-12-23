/** The browser's client downloads the schemas only when first used, and then behaves like the real one. */
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLazyClient } from "../src/consumer/lib/lazy-client";

const answersOk = () => vi.fn(async (_url: unknown, _init?: unknown) => new Response(JSON.stringify({ ok: true }), { status: 200 }));

describe("lazy API client", () => {
  it("sends the call the real client would send", async () => {
    const fetch = answersOk();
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

// The static import above is already bound to the real module; a mock set now is what the later
// `import()` inside the client gets, so it stands for the download.
describe("lazy API client, the download", () => {
  afterEach(() => {
    vi.doUnmock("@tonightly/contracts");
    vi.resetModules();
  });

  const fileMissing = () =>
    vi.doMock("@tonightly/contracts", () => {
      throw new Error("the file did not arrive");
    });

  const fileArrives = async () => {
    const real = await vi.importActual<typeof import("@tonightly/contracts")>("@tonightly/contracts");
    const made = vi.fn(real.createClient);
    vi.doMock("@tonightly/contracts", () => ({ ...real, createClient: made }));
    return made;
  };

  const client = () => createLazyClient({ baseUrl: "http://api.test", fetch: answersOk() as typeof globalThis.fetch });

  it("a failed download is a network error, and the next call tries again", async () => {
    vi.resetModules();
    fileMissing();
    const api = client();
    const e = await api.call("health").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect(e).toMatchObject({ status: 0, code: "network" });

    vi.resetModules();
    await fileArrives();
    await expect(api.call("health")).resolves.toEqual({ ok: true });
  });

  it("two first calls share one download", async () => {
    vi.resetModules();
    const made = await fileArrives();
    const api = client();
    await Promise.all([api.call("health"), api.call("health")]);
    expect(made).toHaveBeenCalledTimes(1);
  });
});
