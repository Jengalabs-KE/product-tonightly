/** A page left open while a new version goes out asks for a file that is gone: it must recover, and say why. */
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorText as nightText } from "../app/(venue)/_lib/errors";
import { plainError } from "../app/(consumer)/night/_night/load";
import { downloadFailed, UPDATED } from "../src/consumer/lib/stale-page";

/** What Next 16.4.6 throws when a file it needs does not arrive. */
const FILE = "/_next/static/chunks/0a1b2c.js";
const chunkError = () => Object.assign(new Error(`Failed to load chunk ${FILE} from module 123`), { name: "ChunkLoadError" });

/** A browser page: what the server answers for the file, what is typed in the form, what was stored. */
function page({ status = 404, typed = "", stored = new Map<string, string>() } = {}) {
  const reload = vi.fn();
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (!status) throw new TypeError("offline");
    return new Response(null, { status });
  });
  vi.stubGlobal("window", {});
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("document", { querySelectorAll: () => (typed ? [{ value: typed }] : []) });
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
  return { reload, fetch, stored };
}

/** The error the caller gets, or "waiting" when the call is left for the reload to end. */
const outcome = (e: unknown) =>
  Promise.race([downloadFailed(e).catch((x: unknown) => x), new Promise((r) => setTimeout(() => r("waiting"), 50))]);

describe("a download that failed", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reloads once when the file is gone, and gives no message meanwhile", async () => {
    const p = page();
    expect(await outcome(chunkError())).toBe("waiting");
    expect(p.reload).toHaveBeenCalledTimes(1);
    expect(p.fetch).toHaveBeenCalledWith(FILE, { method: "HEAD", cache: "no-store" });
  });

  it("says to reload, and does not loop, when another file is missing after the reload", async () => {
    const stored = new Map<string, string>();
    page({ stored });
    await outcome(chunkError());
    const after = page({ stored });
    const other = Object.assign(new Error("Failed to load chunk /_next/static/chunks/other.js from module 9"), { name: "ChunkLoadError" });
    expect(await outcome(other)).toMatchObject({ status: 503, code: "gone", message: UPDATED });
    expect(after.reload).not.toHaveBeenCalled();
  });

  it("reloads again for a later version, five minutes on", async () => {
    const p = page({ stored: new Map([["plansy.reloaded", String(Date.now() - 301_000)]]) });
    expect(await outcome(chunkError())).toBe("waiting");
    expect(p.reload).toHaveBeenCalledTimes(1);
  });

  it("never throws away what was typed: it says to reload instead", async () => {
    const p = page({ typed: "0712 000 000" });
    expect(await outcome(chunkError())).toMatchObject({ code: "gone", message: UPDATED });
    expect(p.reload).not.toHaveBeenCalled();
  });

  it.each([
    ["offline", 0],
    ["the file is still there", 200],
    ["the server is restarting", 503],
  ])("is a network error when %s", async (_why, status) => {
    const p = page({ status });
    const e = await outcome(chunkError());
    expect(e).toBeInstanceOf(ApiCallError);
    expect(e).toMatchObject({ status: 0, code: "network" });
    expect(p.reload).not.toHaveBeenCalled();
  });

  it("the venue and night pages show the same message", () => {
    const e = new ApiCallError(503, "gone", UPDATED);
    expect([nightText(e), plainError(e)]).toEqual([UPDATED, UPDATED]);
  });
});
