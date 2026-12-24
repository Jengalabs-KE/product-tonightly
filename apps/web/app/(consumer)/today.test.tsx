// The Today rows on the web. apps/web/vitest.config.ts runs app/(consumer)/**/*.test.tsx.
import { MADE_UP_VENUE } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { matchLine, TodayError, TodayLoading, TodayRows, type TodayData } from "@/src/consumer/components/TodayRows";

const NOW = new Date("2026-12-10T15:00:00Z");
const CHIPS = [
  { key: "tonight", label: "Tonight" }, { key: "tomorrow", label: "Tomorrow" },
  { key: "weekend", label: "This weekend" }, { key: "late", label: "Late night" },
] as TodayData["chips"];
const card = (over: Record<string, unknown> = {}) => ({
  kind: "place", id: "00000000-0000-4000-8000-000000000001", name: "Test Rooftop", area: "Westlands", category: "bar",
  startsAt: null, priceFromKes: null, flags: [], match: { score: 0.486, reason: "Open now · near you", signals: {} }, facts: [], ...over,
});
const data = (rows: unknown[]): TodayData => ({ at: NOW.toISOString(), chip: "tonight", chips: CHIPS, rows, advisories: [], usedPosition: false, personal: false }) as TodayData;

describe("Today rows", () => {
  it("shows the engine's reason on a card, and no made-up percentage (U33)", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "picks", title: "Picks for you", cards: [card()], empty: null, failed: false }])} />);
    expect(html).toContain("Open now · near you");
    expect(html).not.toContain("% match");
    expect(html).toContain("Picks for you");
  });

  it("labels a made-up venue on its card, where a long name is cut off (pf24load M1)", () => {
    const draw = (name: string) => renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "picks", title: "Picks", cards: [card({ name })], empty: null, failed: false }])} />);
    expect(draw("Jumbrik Choma Yard (demo)")).toContain(MADE_UP_VENUE);
    expect(draw("Test Rooftop")).not.toContain(MADE_UP_VENUE);
  });

  it("a card the engine did not rank shows no match and no number", () => {
    expect(matchLine({ match: null })).toBeUndefined();
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "trending_near", title: "Trending near you", cards: [card({ match: null })], empty: null, failed: false }])} />);
    expect(html).not.toContain("% match");
  });

  it("says each card's warnings and its last check (U3)", () => {
    const rows = (c: Record<string, unknown>) => renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "picks", title: "Picks", cards: [card(c)], empty: null, failed: false }])} />);
    expect(rows({ flags: ["hours_unknown"], checkedAt: null })).toContain("Hours not checked yet · Not checked yet");
    expect(rows({ checkedAt: "2026-12-01T09:00:00Z" })).toContain("Checked 1 Dec 2026");
    for (const [flag, word] of [["sold_out", "Sold out"], ["moved", "Moved"], ["postponed", "Postponed"]])
      expect(rows({ kind: "event", startsAt: "2026-12-10T17:00:00Z", flags: [flag], checkedAt: "2026-12-10T13:00:00Z" })).toContain(`${word} · Checked 2h ago`);
  });

  it("a row with no data shows its empty line", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "social", title: "Buzzing online", cards: [], empty: "We have no social media numbers for this city yet, so there is nothing to show.", failed: false }])} />);
    expect(html).toContain("no social media numbers");
  });

  it("a failed row says so and offers a retry", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data([{ key: "whats_on", title: "What's on", cards: [], empty: null, failed: true }])} />);
    expect(html).toContain("can&#x27;t load this row");
  });

  it("draws the chips in order with the active one marked", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data([])} />);
    expect(html.indexOf("Tonight")).toBeLessThan(html.indexOf("Late night"));
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*>(?:<[^>]*>)*Tonight/);
    expect(html).not.toMatch(/<a[^>]*aria-current="page"[^>]*>(?:<[^>]*>)*Late night/);
  });

  it("keeps the picked area when a chip or retry link is used", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} areaId="00000000-0000-4000-8000-0000000000a1" data={data([{ key: "whats_on", title: "What's on", cards: [], empty: null, failed: true }])} />);
    expect(html).toContain("chip=late&amp;area=00000000-0000-4000-8000-0000000000a1");
    expect(html.match(/area=00000000-0000-4000-8000-0000000000a1/g)!.length).toBeGreaterThanOrEqual(5);
  });

  it("has loading and error states", () => {
    expect(renderToStaticMarkup(<TodayLoading />)).toContain("Loading");
    expect(renderToStaticMarkup(<TodayError />)).toContain("reach our listings");
  });
});
