// Every warning of a card is a tag that can be read whole: the second one never shares the line that is cut. All made up.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EventTile, PlaceTile, type EventTileData, type PlaceTileData } from "../components/cards";

const NOW = new Date("2026-12-10T15:00:00Z");
const LONG = "The Very Long Made-up Name Of A Garden Terrace And Supper Club By The River";
const event = (over: Partial<EventTileData>) => renderToStaticMarkup(<EventTile now={NOW} where={LONG} event={{ id: "00000000-0000-4000-8000-000000000001", title: "Test Night", startsAt: "2026-12-10T17:00:00Z", category: "events", priceFromMinor: null, currency: "KES", status: "scheduled", label: "verified", lastChecked: "2026-12-10T13:00:00Z", venueText: null, ...over } as EventTileData} />);
const badge = (words: string) => new RegExp(`<span class="tn-badge tn-b-warning">(?:<svg.*?</svg>)?${words}</span>`);
/** The lines that are cut to one row. */
const cut = (html: string) => [...html.matchAll(/<(p|h3)[^>]*tn-ell[^>]*>.*?<\/\1>/gs)].map((m) => m[0]).join("");

describe("an event card with two warnings", () => {
  it.each([["moved", "Moved"], ["sold_out", "Sold out"], ["postponed", "Postponed"]])("%s and not confirmed: both are tags, neither in the cut line", (status, words) => {
    const html = event({ status: status as never, label: "unconfirmed" });
    expect(html).toMatch(badge(words));
    expect(html).toMatch(badge("Unconfirmed"));
    expect(cut(html)).toContain(LONG);
    expect(cut(html)).not.toContain("Unconfirmed");
  });

  it("with one warning, or none, there is no extra line", () => {
    expect(event({ label: "unconfirmed" }).match(/tn-badge/g)).toHaveLength(1);
    expect(event({})).not.toContain("tn-badge");
  });
});

it("a place card keeps its second tag a tag", () => {
  const html = renderToStaticMarkup(<PlaceTile place={{ id: "00000000-0000-4000-8000-000000000002", name: "Test Bar (demo)", category: "drinks", subcategory: null, status: "unverified", isClaimed: false, pricePerHeadMinor: null, currency: null, priceBand: null, distanceM: null } as PlaceTileData} />);
  expect(html).toMatch(badge("Unconfirmed"));
  expect(html).toContain('<span class="tn-badge tn-b-new">Made-up venue</span>');
});

it("the fixed tab bar has room kept for it, so it does not cover what the keyboard is on", () => {
  const css = readFileSync("src/consumer/consumer.css", "utf8");
  expect(css).toMatch(/@media \(max-width: 899px\) \{ html:has\(\.c-tabs\) \{ scroll-padding-bottom: \d+rem; \} \}/);
});

it("a long name never pushes a row of four cards past the edge of a wide screen", () => {
  expect(readFileSync("src/consumer/consumer.css", "utf8")).toMatch(/\.c-scroller \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
});
