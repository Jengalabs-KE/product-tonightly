// Today rows on the phone: the one GET /today call, match and reason on a card, a row's own empty line,
// a failed row, loading and error. Light and dark.
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { As } from "@/src/shell/__tests__/as";
import { loadToday, matchLine, metaOf, rowsToDraw, type TodayData } from "../today/model";
import { TodayRowsView } from "../today/TodayRowsView";

afterEach(cleanup);
const card = (over: Record<string, unknown> = {}) => ({
  kind: "place", id: "00000000-0000-4000-8000-000000000001", name: "Test Rooftop", area: "Westlands", category: "bar",
  startsAt: null, priceFromKes: 1800, flags: [], match: { score: 0.486, reason: "Open now", signals: {} }, facts: [], ...over,
});
const data = (rows: unknown[]) => ({
  at: "2026-12-10T15:00:00Z", chip: "tonight", rows, advisories: [], usedPosition: false, personal: false,
  chips: [{ key: "tonight", label: "Tonight" }],
}) as unknown as TodayData;
const show = (ui: React.ReactElement, theme: "light" | "dark" = "light") => render(<KitV2ThemeProvider theme={theme}>{ui}</KitV2ThemeProvider>);

describe("Today rows (phone)", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`shows the reason and no percentage on a card (U33), ${theme}`, () => {
      show(<TodayRowsView state="ready" data={data([{ key: "picks", title: "Picks for you", cards: [card()], empty: null, failed: false }])} />, theme);
      expect(screen.getByText("Open now")).toBeTruthy();
      expect(screen.queryByText(/% match/)).toBeNull();
      expect(screen.getByText("Picks for you")).toBeTruthy();
    });
  }

  it("a card the engine did not rank shows no match number", () => {
    expect(matchLine({ match: null })).toBeNull();
    show(<TodayRowsView state="ready" data={data([{ key: "trending_near", title: "Trending", cards: [card({ match: null })], empty: null, failed: false }])} />);
    expect(screen.queryByText(/% match/)).toBeNull();
  });

  it("a row with no data is not drawn, and with nothing at all the page says one line and offers Tilly (F6)", () => {
    const onAsk = vi.fn();
    show(<TodayRowsView state="ready" onAsk={onAsk} data={data([{ key: "social", title: "Buzzing", cards: [], empty: "We have no social media numbers for this city yet, so there is nothing to show.", failed: false }])} />);
    expect(screen.queryByText("Buzzing")).toBeNull();
    expect(screen.queryByText(/no social media numbers/)).toBeNull();
    expect(screen.getByText("Quiet around here right now.")).toBeTruthy();
    fireEvent.click(screen.getByText("Ask Tilly"));
    expect(onAsk).toHaveBeenCalled();
  });

  it("when every row failed, the page says so once and what is safe (F19)", () => {
    show(<As who="signed in"><TodayRowsView state="ready" data={data([{ key: "whats_on", title: "What's on", cards: [], empty: null, failed: true }])} /></As>);
    expect(screen.getByText("We couldn't load Today")).toBeTruthy();
    expect(screen.getByText(/Your votes and plans are safe\./)).toBeTruthy();
    expect(screen.getAllByText("Try again")).toHaveLength(1);
  });

  it("an event is drawn once, in What's on, and a card for the chosen time keeps to its day (F6, F7)", () => {
    const event = (id: number, startsAt: string) => card({ kind: "event", id: `00000000-0000-4000-8000-00000000000${id}`, name: `Night ${id}`, startsAt });
    show(<TodayRowsView state="ready" data={data([
      { key: "picks", title: "Picks for you", cards: [event(1, "2026-12-10T17:00:00Z"), event(2, "2026-12-11T17:00:00Z"), card()], empty: null, failed: false },
      { key: "whats_on", title: "What's on", cards: [event(1, "2026-12-10T17:00:00Z")], empty: null, failed: false },
    ])} />);
    expect(screen.getAllByText("Night 1")).toHaveLength(1);
    expect(screen.getByTestId("today-row-whats_on").textContent).toContain("Night 1");
    expect(screen.queryByText("Night 2")).toBeNull();
    expect(screen.getByText("Test Rooftop")).toBeTruthy();
  });

  it.each([
    ["Friday", "2026-12-11T15:00:00Z", [11, 12, 13]],
    ["Saturday", "2026-12-12T15:00:00Z", [12, 13]],
    ["Sunday", "2026-12-13T15:00:00Z", [13]],
    ["Monday", "2026-12-14T15:00:00Z", [18, 19, 20]],
  ])("the weekend is this week's, never the next Friday too: on a %s", (_day, at, days) => {
    const cards = [11, 12, 13, 14, 18, 19, 20].map((d) => card({ kind: "event", id: `00000000-0000-4000-8000-0000000000${d}`, startsAt: `2026-12-${d}T17:00:00Z` }));
    const rows = rowsToDraw({ ...data([{ key: "picks", title: "Picks for you", cards, empty: null, failed: false }]), at, chip: "weekend" } as TodayData);
    expect(rows.flatMap((r) => r.cards.map((c) => new Date(c.startsAt!).getUTCDate()))).toEqual(days);
  });

  it("has loading and error states, and retry works", () => {
    const { unmount } = show(<TodayRowsView state="loading" />);
    expect(screen.getByTestId("today-loading")).toBeTruthy();
    unmount();
    const retry = vi.fn();
    show(<TodayRowsView state="error" onRetry={retry} />);
    fireEvent.click(screen.getByText("Try again"));
    expect(retry).toHaveBeenCalled();
  });

  it("says each card's warnings and its last check (U3)", () => {
    const row = (c: Record<string, unknown>) => { cleanup(); show(<TodayRowsView state="ready" data={data([{ key: "picks", title: "Picks", cards: [card(c)], empty: null, failed: false }])} />); };
    row({ flags: ["hours_unknown"], checkedAt: null });
    expect(screen.getByText("Hours not checked yet · Not checked yet")).toBeTruthy();
    row({ kind: "event", startsAt: "2026-12-10T17:00:00Z", flags: ["sold_out"], checkedAt: "2026-12-10T13:00:00Z" });
    expect(screen.getAllByText("Sold out")).toHaveLength(1);
    expect(screen.getByText(/^Checked /)).toBeTruthy();
    expect(screen.getByText(/Thu 10 Dec, 8/)).toBeTruthy();
  });

  it("words the meta from real fields only", () => {
    expect(metaOf(card() as never)).toBe("bar · Westlands · KSh 1,800 a head");
    expect(metaOf(card({ priceFromKes: null, area: null }) as never)).toBe("bar");
  });

  it("sends the device position only as device, and the area one as area", async () => {
    const call = vi.fn(async () => data([]));
    await loadToday({ api: { call } } as never, { lat: -1.28, lng: 36.8 }, "late");
    expect(call).toHaveBeenLastCalledWith("getToday", { query: { city: "nairobi", lat: -1.28, lng: 36.8, pointFrom: "device", chip: "late" } });
    await loadToday({ api: { call } } as never, { lat: -1.28, lng: 36.8, pointFrom: "area" });
    expect(call).toHaveBeenLastCalledWith("getToday", { query: { city: "nairobi", lat: -1.28, lng: 36.8, pointFrom: "area" } });
  });
});
