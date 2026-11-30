import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _clearPreviewCache, getPlanPreview } from "../_lib/server";

const preview = { title: "Friday dinner", occasion: "dinner", planDate: "2026-12-01", proposedWindow: null, organiserFirstName: "Amani", memberCount: 2, status: "voting", joinable: true, approvalNeeded: false };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => _clearPreviewCache());
afterEach(() => vi.unstubAllGlobals());

describe("share-link preview on the server", () => {
  it("refuses a malformed code without calling the API", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await getPlanPreview("../../admin")).toEqual({ ok: false, reason: "expired" });
    expect(f).not.toHaveBeenCalled();
  });
  it("keeps an answer for 30 seconds, so link opens do not use up the API's allowance", async () => {
    const f = vi.fn(async () => json(200, preview));
    vi.stubGlobal("fetch", f);
    const t = 1_000_000;
    expect((await getPlanPreview("ABCDEF12", t)).ok).toBe(true);
    await getPlanPreview("ABCDEF12", t + 10_000);
    expect(f).toHaveBeenCalledTimes(1);
    await getPlanPreview("ABCDEF12", t + 31_000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("tells an ended link from an outage, and does not keep outages", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, { error: { code: "not_found", message: "This link has expired." } })));
    expect(await getPlanPreview("GONE1234", 1)).toEqual({ ok: false, reason: "expired" });
    const down = vi.fn(async () => json(503, { error: { code: "unavailable", message: "Down." } }));
    vi.stubGlobal("fetch", down);
    expect(await getPlanPreview("DOWN1234", 1)).toEqual({ ok: false, reason: "unavailable" });
    await getPlanPreview("DOWN1234", 2);
    expect(down).toHaveBeenCalledTimes(2);
  });
});
