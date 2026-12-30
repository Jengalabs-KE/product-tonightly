// F6 and F7: every row of Today keeps to the chosen day, an event shows once, one clock style.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodayRows, type TodayData } from "../components/TodayRows";
import { forTheDay, pageClock, reasonLeft } from "../lib/today";

/** Thu 10 Dec 2026, 6pm in Nairobi. Every row is made up. */
const NOW = new Date("2026-12-10T15:00:00Z");
const event = (n: number, startsAt: string, over: Record<string, unknown> = {}) => ({
  kind: "event", id: `00000000-0000-4000-8000-00000000000${n}`, name: `Test Night ${n}`, area: "Karen", category: "events", startsAt, priceFromKes: 1000, flags: [], match: null, facts: [], checkedAt: "2026-12-10T13:00:00Z", ...over,
});
const row = (key: string, cards: unknown[]) => ({ key, title: key, cards, empty: cards.length ? null : "Nothing.", failed: false });
const data = (chip: string, rows: unknown[]) => ({
  at: NOW.toISOString(), chip, rows, advisories: [], usedPosition: false, personal: false,
  chips: [{ key: "tonight", label: "Tonight" }, { key: "tomorrow", label: "Tomorrow" }],
}) as unknown as TodayData;
const names = (d: TodayData) => forTheDay(d, NOW).rows.map((r) => r.cards.map((c) => c.name));

const TONIGHT = event(1, "2026-12-10T17:00:00Z");
const TOMORROW = event(2, "2026-12-11T17:00:00Z");
const SATURDAY = event(3, "2026-12-12T17:00:00Z");

describe("the chosen day", () => {
  it("each row holds only that day's events", () => {
    const rows = [row("picks", [TONIGHT, TOMORROW, SATURDAY])];
    expect(names(data("tonight", rows))).toEqual([["Test Night 1"]]);
    expect(names(data("tomorrow", rows))).toEqual([["Test Night 2"]]);
    expect(names(data("weekend", rows))[0]).toContain("Test Night 3");
    expect(names(data("weekend", rows))[0]).not.toContain("Test Night 1");
  });

  it("an event shows once, in the first row that has it", () => {
    expect(names(data("tonight", [row("picks", [TONIGHT]), row("whats_on", [TONIGHT])]))).toEqual([["Test Night 1"], []]);
  });

  it("a place has no day and stays", () => {
    expect(names(data("tomorrow", [row("picks", [{ ...TONIGHT, kind: "place", startsAt: null }])]))).toEqual([["Test Night 1"]]);
  });

  it("a row left empty by it is not drawn", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data("tomorrow", [row("picks", [TOMORROW]), row("whats_on", [TONIGHT])])} />);
    expect(html).toContain('id="today-picks');
    expect(html).not.toContain('id="today-whats_on');
  });
});

describe("words on a card", () => {
  it("has one clock style", () => {
    expect(pageClock("usually open at 18:30")).toBe("usually open at 6:30pm");
  });

  it("does not repeat the area, the start or the price, and keeps what is new", () => {
    const why = (reason: string) => reasonLeft({ match: { score: 1, reason, signals: {} } as never, area: "Karen", category: "events" });
    expect(why("in Karen · starts 18:30 · from KSh 1,000")).toBeUndefined();
    expect(why("2 friends saved it · in Karen")).toBe("2 friends saved it");
  });

  it("a sold-out event says so once, with no price to buy at", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data("tonight", [row("picks", [event(1, TONIGHT.startsAt, { flags: ["sold_out"] })])])} />);
    expect(html.match(/Sold out/g)).toHaveLength(1);
    expect(html).not.toContain("KSh 1,000");
  });
});
