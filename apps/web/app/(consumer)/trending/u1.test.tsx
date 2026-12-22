// pu1 (U1 board): the trending feed and the sources screen on the full data, from the made-up fixture.
// Each board state is one snapshot, named after the board's screen id.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { U1_SCENARIOS, loadU1, scenarioOf } from "../_lib/u1/load";
import { U1_REGISTRY, U1_TRENDS } from "../_lib/u1/fixture";
import { SourcesView } from "../sources/SourcesView";
import { TrendingView } from "./TrendingView";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

/** Fri 11 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-11T15:00:00Z");
const saved = (id: string) => `./__snapshots__/${id}.html`;

async function trending(scenario: string, area?: string) {
  const data = await loadU1(scenarioOf(scenario), NOW);
  return renderToStaticMarkup(<TrendingView data={data} area={area ?? null} now={NOW} />);
}

afterEach(() => vi.unstubAllEnvs());

describe("trending feed (U1)", () => {
  it("trending: ranked rows with rounded counts, source names, tags, the updated line and how we count", async () => {
    const html = await trending("ok");
    expect(html).toContain("Trending in Nairobi");
    expect(html).toContain("Updated 20 min ago · Counts this week");
    expect(html).toMatch(/Stage Nine Bar[\s\S]*120\+ posts this week[\s\S]*TikTok, Instagram/);
    expect(html).toContain("Rising");
    expect(html).toContain("We count public posts that name a place. We keep the count, never who posted.");
    expect(html).toContain('href="/sources"');
    await expect(html).toMatchFileSnapshot(saved("trending"));
  });

  it("trending-stale: an amber banner with the time of the counts and Refresh; the rows stay", async () => {
    const html = await trending("stale");
    expect(html).toContain("These counts are from 2pm. Trends normally refresh every hour.");
    expect(html).toContain("Refresh");
    expect(html).toContain("120+ posts this week");
    await expect(html).toMatchFileSnapshot(saved("trending-stale"));
  });

  it("trending-error: plain words, Try again, and nothing made up", async () => {
    const html = await trending("error");
    expect(html).toContain("Trending didn&#x27;t load.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("posts this week");
    await expect(html).toMatchFileSnapshot(saved("trending-error"));
  });

  it("trending-none: Karen with every source on says no source is paused", async () => {
    const html = await trending("ok", "Karen");
    expect(html).toContain("Nothing trending in Karen");
    expect(html).toContain("No source is paused.");
    expect(html).toContain("Show all of Nairobi");
    await expect(html).toMatchFileSnapshot(saved("trending-none"));
  });

  it("trending-empty: TikTok paused, Instagram counts only, no TikTok number", async () => {
    const html = await trending("tiktok-paused");
    expect(html).toContain("TikTok counts are paused for now. These use Instagram public counts only.");
    expect(html).toContain("Fewer places than usual have counts this week.");
    expect(html).toMatch(/Stage Nine Bar[\s\S]*50\+ posts this week/);
    expect(html).not.toContain("TikTok, Instagram");
    await expect(html).toMatchFileSnapshot(saved("trending-empty"));
  });

  it("both trend sources paused: no counts, and a way to places instead", async () => {
    const html = await trending("trends-paused");
    expect(html).toContain("Trends are paused.");
    expect(html).not.toContain("posts this week");
    expect(html).toContain('href="/explore"');
    await expect(html).toMatchFileSnapshot(saved("trending-paused"));
  });

  it("never shows a poster's name, handle or photo", async () => {
    for (const s of U1_SCENARIOS) {
      const html = await trending(s);
      expect(html).not.toMatch(/@\w|poster|handle/i);
      expect(html).not.toContain("<img");
    }
  });
});

describe("sources (U1)", () => {
  it("sources: every registry row with what it gives, how often, and Paused where it is off", async () => {
    const data = await loadU1("instagram-waiting", NOW);
    const html = renderToStaticMarkup(<SourcesView data={data} />);
    expect(html).toContain("We keep venue facts and counts, never people&#x27;s names, handles or photos.");
    for (const s of U1_REGISTRY) expect(html).toContain(s.group);
    expect(html).toMatch(/Instagram public counts[\s\S]*?Paused/);
    expect(html).toMatch(/Ticket and event pages[\s\S]*?Daily/);
    expect(html).toContain("A venue can ask us to fix or remove its data; we act within 24 hours.");
    await expect(html).toMatchFileSnapshot(saved("sources"));
  });

  it("the list comes from the registry, not a fixed set of rows", async () => {
    const data = await loadU1("ok", NOW);
    if (data.status !== "ready") throw new Error("fixture down");
    const html = renderToStaticMarkup(<SourcesView data={{ ...data, registry: data.registry.filter((s) => s.id === "overture") }} />);
    expect(html).toContain("Open maps");
    expect(html).not.toContain("TikTok");
  });

  it("a failed load says so and makes nothing up", () => {
    const html = renderToStaticMarkup(<SourcesView data={{ status: "error" }} />);
    expect(html).toContain("Sources didn&#x27;t load.");
    expect(html).not.toContain("Weekly");
  });
});

describe("the fixture", () => {
  it("is made up and carries counts only", () => {
    for (const t of U1_TRENDS) expect(Object.keys(t).sort()).toEqual(["area", "counts", "kind", "name", "newOnFeed", "placeId"]);
  });
  it("is off unless the server setting turns it on", async () => {
    const { u1Source } = await import("@/src/consumer/lib/config");
    vi.stubEnv("TONIGHTLY_U1", "");
    expect(u1Source()).toBeNull();
    vi.stubEnv("TONIGHTLY_U1", "fixtures");
    expect(u1Source()).toBe("fixtures");
  });
  it("reads an unknown scenario as the normal one", () => {
    expect(scenarioOf("nope")).toBe("ok");
    expect(scenarioOf(undefined)).toBe("ok");
    expect(scenarioOf(["stale"])).toBe("ok");
  });
});
