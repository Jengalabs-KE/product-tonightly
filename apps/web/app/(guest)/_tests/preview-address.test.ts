/**
 * The link previews are read by this site's server, so they pass on whose browser asked, as the guest
 * calls do: the API counts wrong link codes per address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _clearPreviewCache, getPlanPreview } from "../_lib/server";
import { _clearPartyPreviewCache, getPartyPreview } from "../party/_lib/server";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7, 198.51.100.4" }) }));

const gone = () => new Response(JSON.stringify({ error: { code: "not_found", message: "This link has expired." } }), { status: 404, headers: { "content-type": "application/json" } });

beforeEach(() => {
  _clearPreviewCache();
  _clearPartyPreviewCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function sentBy(read: () => Promise<unknown>): Promise<Headers> {
  const f = vi.fn(async (_url: string, _init?: RequestInit) => gone());
  vi.stubGlobal("fetch", f);
  await read();
  return new Headers(f.mock.calls[0]![1]?.headers);
}

describe("whose browser a link preview is for", () => {
  it.each([
    ["plan", () => getPlanPreview("ABCDEF12")],
    ["party", () => getPartyPreview("ABCDEF12")],
  ])("the %s preview passes the secret and the browser's address", async (_name, read) => {
    vi.stubEnv("GUEST_GATEWAY_SECRET", "shared-secret-for-test");
    const h = await sentBy(read);
    expect(h.get("x-guest-gateway")).toBe("shared-secret-for-test");
    expect(h.get("x-guest-client-ip")).toBe("198.51.100.4");
  });

  it("passes neither without the setting", async () => {
    vi.stubEnv("GUEST_GATEWAY_SECRET", "");
    const h = await sentBy(() => getPlanPreview("ABCDEF12"));
    expect(h.get("x-guest-gateway")).toBeNull();
    expect(h.get("x-guest-client-ip")).toBeNull();
  });
});
