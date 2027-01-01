// PF21: the four states of Today on the web, drawn from what GET /today sent. Colours are kit tokens
// only, so light and dark share the markup.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodayRows, type TodayData } from "@/src/consumer/components/TodayRows";

/** Thu 10 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-10T15:00:00Z");
const AREA = "00000000-0000-4000-8000-0000000000a1";
const card = (n: number) => ({ kind: "place", id: `00000000-0000-4000-8000-00000000000${n}`, name: `Made-up Bar ${n}`, area: "Karen", category: "bar", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [`${n} saved on Plansy`] });
const row = (key: string, title: string, cards: unknown[] = [], failed = false) => ({ key, title, cards, empty: cards.length || failed ? null : `${title}: nothing here.`, failed });
const data = (over: Record<string, unknown> = {}): TodayData => ({
  at: "2026-12-10T14:40:00Z", chip: "tonight", chips: [{ key: "tonight", label: "Tonight" }], advisories: [], usedPosition: false, personal: false,
  rows: [row("trending_near", "Trending near you", [card(1), card(2), card(3)]), row("whats_on", "What's on", [card(4)])],
  trends: { countedAt: "2026-12-10T14:00:00Z", paused: false },
  ...over,
}) as TodayData;
const html = (d: TodayData, props: Partial<Parameters<typeof TodayRows>[0]> = {}) => renderToStaticMarkup(<TodayRows data={d} now={NOW} {...props} />);

describe("Today states (web)", () => {
  it("fresh counts carry their hour and source, with no warning", () => {
    const out = html(data());
    expect(out).toContain("Counted today at 5pm from activity on Plansy.");
    expect(out).not.toContain("public mentions");
    expect(out).not.toContain("data-state=");
  });

  it("today-stale: the hour, the age, and the cards stay", () => {
    const out = html(data({ trends: { countedAt: "2026-12-10T11:00:00Z", paused: false } }));
    expect(out).toContain('data-state="today-stale"');
    expect(out).toContain("Counts from 2pm. Trends refresh every hour. From activity on Plansy.");
    expect(out).toContain("Counts from 4 hours ago");
    expect(out).toContain("Made-up Bar 1");
  });

  it("with mention cards, names public mentions and marks every trend row as old", () => {
    const rows = [row("trending_near", "Trending near you", [card(1)]), row("social", "Buzzing online", [card(1)]), row("new_rising", "New and rising", [card(2)])];
    const out = html(data({ rows, trends: { countedAt: "2026-12-10T11:00:00Z", paused: false } }));
    expect(out.match(/From activity on Plansy and public mentions\./g)).toHaveLength(1);
    expect(out.match(/Counts from 4 hours ago/g)).toHaveLength(3);
  });

  it("today-paused: the card, a way to places, and no trend count", () => {
    const out = html(data({
      rows: [row("trending_near", "Trending near you"), row("social", "Buzzing online"), row("whats_on", "What's on", [card(4)])],
      trends: { countedAt: null, paused: true },
    }));
    expect(out).toContain('data-state="today-paused"');
    expect(out).toContain("Trend counts are switched off for now. Places and events still show.");
    expect(out).toContain('href="/explore"');
    expect(out).toContain("See places instead");
    expect(out).not.toContain("Buzzing online");
    expect(out).not.toContain("Counted");
    expect(out).toContain("Made-up Bar 4");
  });

  it("today-error: a banner with the time of what is shown and a retry on the failed row", () => {
    const out = html(data({ rows: [row("trending_near", "Trending near you", [card(1)]), row("whats_on", "What's on", [], true)] }));
    // One error on the page: the row by its name, the hour of the rest, one way to try again (F19).
    expect(out).toContain("Events didn&#x27;t load. What you see is from 5:40pm.");
    expect(out.match(/didn&#x27;t load/g)).toHaveLength(1);
    expect(out.match(/Try again/g)).toHaveLength(1);
    expect(out).toContain("Made-up Bar 1");
  });

  it("today-empty: a quiet area hides empty rows and points to all of Nairobi", () => {
    const d = data({ rows: [row("right_now", "Open right now", [card(1)]), row("trending_near", "Trending near you"), row("whats_on", "What's on")] });
    const out = html(d, { areaId: AREA, areaName: "Karen" });
    expect(out).toContain('data-state="today-empty"');
    expect(out).toContain("Not much listed in Karen for this time");
    expect(out).toContain("This is what our listings held at 5:40pm.");
    expect(out).toContain("Show all of Nairobi");
    expect(out).toContain('href="/?chip=tonight"');
    expect(out).toContain("Open right now");
    expect(out).not.toContain("nothing here.");
  });

  it("missing data: no trend run in the reply means no hour, stale or paused claim", () => {
    const out = html(data({ trends: undefined }));
    expect(out).toContain("Made-up Bar 1");
    for (const t of ["Counted", "Counts from", "Trends are paused"]) expect(out).not.toContain(t);
  });

  it("old data says which day", () => {
    const out = html(data({ trends: { countedAt: "2026-12-08T11:00:00Z", paused: false } }));
    expect(out).toContain("Counts from 8 Dec at 2pm.");
    expect(out).toContain("Counts from 2 days ago");
  });
});
