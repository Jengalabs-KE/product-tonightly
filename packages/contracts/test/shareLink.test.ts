import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveTarget, readLink, readShare } from "../src";

const PLACE = "11111111-1111-4111-8111-111111111111";

describe("link reader", () => {
  it("accepts TikTok and Instagram and drops tracking", () => {
    const a = readLink("https://www.tiktok.com/@someone/video/123?utm_source=x&is_from_webapp=1#frag");
    expect(a).toEqual({ ok: true, link: "https://www.tiktok.com/@someone/video/123", host: "www.tiktok.com" });
    expect(readLink("HTTPS://Instagram.com/reel/abc/?igsh=zzz")).toMatchObject({ ok: true, link: "https://instagram.com/reel/abc/" });
    expect(readLink("https://vm.tiktok.com/ZMabc/")).toMatchObject({ ok: true });
  });
  it.each([
    "https://tiktok.com.example.org/video/1",
    "https://example.org/tiktok.com",
    "https://tiktok.com@example.org/x",
    "https://example.org@tiktok.com/x",
    "https://nottiktok.com/x",
    "https://tiktok.com:8443/x",
    "http://www.tiktok.com/x",
    "javascript:alert(1)",
    "data:text/html,hi",
    "ftp://tiktok.com/x",
    "tiktok.com/video/1",
    "https://tiktok.com./x",
    "https://tiktok.com\\@example.org",
    "https://tiktok.com/a b",
    "https://m.instagram.com/p/a/",
    "https://vm.instagram.com/p/a/",
    "https://vt.instagram.com/p/a/",
    "https://tiktok.com/a/../b",
    "https://tiktok.com/a%2Fb",
    "https://tiktok.com/a%2fb",
    "https://tiktok.com/a%0Ab",
    "https://tiktok.com/a\u200bb",
    "https://tiktok.com/a\u202eb",
    "https://tiktok.com/a%E2%80%8Bb",
    "https://tiktok.com/a%e2%80%aeb",
    "",
    "   ",
  ])("refuses %s with a plain message", (x) => {
    const r = readLink(x);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message.length).toBeGreaterThan(10);
  });
  it("reads words that come with a share, without handles or tags", () => {
    const r = readShare("Best garden spot in Karen #foodie @karen_x https://vm.tiktok.com/ZMabc/");
    expect(r).toMatchObject({ ok: true, link: "https://vm.tiktok.com/ZMabc/", words: "Best garden spot in Karen" });
    expect(readShare("look https://example.org/x").ok).toBe(false);
    expect(readShare("no link here").ok).toBe(false);
  });
});

describe("the contract", () => {
  it("takes a link only with a place, and only from the two sites", () => {
    expect(SaveTarget.safeParse({ placeId: PLACE, sourceLink: "https://instagram.com/p/abc/" }).success).toBe(true);
    expect(SaveTarget.safeParse({ placeId: PLACE, sourceLink: "https://example.org/p" }).success).toBe(false);
    expect(SaveTarget.safeParse({ placeId: PLACE, sourceLink: "javascript:alert(1)" }).success).toBe(false);
    expect(SaveTarget.safeParse({ eventId: PLACE, sourceLink: "https://instagram.com/p/abc/" }).success).toBe(false);
    expect(SaveTarget.safeParse({ placeId: PLACE }).success).toBe(true);
  });
});

describe("no fetch", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reading a link never requests it", () => {
    const f = vi.fn(() => { throw new Error("fetch was called"); });
    vi.stubGlobal("fetch", f);
    readLink("https://vm.tiktok.com/ZMabc/");
    readShare("garden https://instagram.com/p/abc/");
    expect(f).not.toHaveBeenCalled();
  });
});
