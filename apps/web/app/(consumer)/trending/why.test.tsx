// PF21 (U1 `trending-why`): the page for each of its states, including missing and old data. Its own
// snapshot is the board's screen id. The page's colours are kit tokens only, so light and dark share markup.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadU1, scenarioOf, type U1Data } from "../_lib/u1/load";
import { TrendingView } from "./TrendingView";
import { TrendWhyView } from "./TrendWhyView";

/** Fri 11 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-11T15:00:00Z");
const why = (data: U1Data, placeId = "u1-stage-nine") => renderToStaticMarkup(<TrendWhyView data={data} placeId={placeId} now={NOW} />);
const load = (scenario = "ok") => loadU1(scenarioOf(scenario), NOW);

afterEach(() => vi.unstubAllEnvs());

describe("why it's trending (U1)", () => {
  it("trending-why: counts by source, the checked time, seven days, and the way to the place", async () => {
    const html = why(await load());
    for (const t of ["Why it&#x27;s trending", "Stage Nine Bar", "Live music bar · Westlands", "TikTok (Creative Center public trend page)", "Instagram (public post counts)", "Takes on Plansy", "70+", "50+", "Checked 5:40pm. Numbers are rounded down.", "Public posts by day"]) expect(html).toContain(t);
    expect(html).toContain('href="/u1/places/u1-stage-nine"');
    expect(html).toContain('aria-label="Public posts by day, rounded down: Sat ');
    expect(html).not.toMatch(/@\w|handle|<img/i);
    await expect(html).toMatchFileSnapshot("./__snapshots__/trending-why.html");
  });

  it("a trending row opens it", async () => {
    const html = renderToStaticMarkup(<TrendingView data={await load()} area={null} now={NOW} />);
    expect(html).toContain('href="/trending/u1-stage-nine"');
  });

  it("old data: an amber note with the time of the counts and Refresh", async () => {
    const html = why(await load("stale"));
    expect(html).toContain('data-state="why-stale"');
    expect(html).toContain("These counts are from 2pm. Trends normally refresh every hour.");
    expect(html).toContain("Refresh");
    expect(html).toContain("Checked 2pm.");
  });

  it("missing data: no record, or no check time, shows no number", async () => {
    const none = why(await load(), "u1-nowhere");
    expect(none).toContain("No trend counts for this place");
    expect(none).not.toContain("70+");
    const d = await load();
    if (d.status !== "ready") throw new Error("fixture down");
    const untimed = why({ ...d, lastRunAt: null });
    expect(untimed).toContain("Trend counts have no check time");
    expect(untimed).not.toContain("70+");
  });

  it("paused and failed say so", async () => {
    expect(why(await load("tiktok-paused"))).toContain("TikTok counts are paused for now and are not shown.");
    expect(why(await load("trends-paused"))).toContain("Trends are paused.");
    const failed = why(await load("error"));
    expect(failed).toContain("These counts didn&#x27;t load.");
    expect(failed).toContain("Try again");
  });

  it("is not there unless the server setting turns the full-data screens on", async () => {
    const { default: Page } = await import("./[placeId]/page");
    const props = { params: Promise.resolve({ placeId: "u1-stage-nine" }), searchParams: Promise.resolve({}) };
    vi.stubEnv("TONIGHTLY_U1", "");
    await expect(Page(props)).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    vi.stubEnv("TONIGHTLY_U1", "fixtures");
    // pf20: made-up counts also need a server that says it is local, test or staging.
    vi.stubEnv("TONIGHTLY_ENV", "");
    await expect(Page(props)).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    vi.stubEnv("TONIGHTLY_ENV", "test");
    expect(renderToStaticMarkup(await Page(props))).toContain("Example data.");
  });
});
