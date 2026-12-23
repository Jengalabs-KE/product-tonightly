// PF21: the four states of Today on the phone, from what GET /today sent. Light and dark.
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodayData } from "../today/model";
import { TodayRowsView, type TodayRowsViewProps } from "../today/TodayRowsView";

afterEach(cleanup);

/** Thu 10 Dec 2026, 6pm in Nairobi. */
const NOW = new Date("2026-12-10T15:00:00Z");
const card = (n: number) => ({ kind: "place", id: `00000000-0000-4000-8000-00000000000${n}`, name: `Made-up Bar ${n}`, area: "Karen", category: "bar", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [`${n} saved on Plansy`] });
const row = (key: string, title: string, cards: unknown[] = [], failed = false) => ({ key, title, cards, empty: cards.length || failed ? null : `${title}: nothing here.`, failed });
const data = (over: Record<string, unknown> = {}) => ({
  at: "2026-12-10T14:40:00Z", chip: "tonight", chips: [], advisories: [], usedPosition: false, personal: false,
  rows: [row("trending_near", "Trending near you", [card(1), card(2), card(3)]), row("whats_on", "What's on", [card(4)])],
  trends: { countedAt: "2026-12-10T14:00:00Z", paused: false },
  ...over,
}) as unknown as TodayData;

describe.each(["light", "dark"] as const)("Today states (phone, %s)", (theme) => {
  const show = (d: TodayData, props: Partial<TodayRowsViewProps> = {}) =>
    render(<KitV2ThemeProvider theme={theme}><TodayRowsView state="ready" data={d} now={NOW} {...props} /></KitV2ThemeProvider>);

  it("fresh counts carry their hour and source, with no warning", () => {
    show(data());
    expect(screen.getByText("Counted today at 5pm from activity on Plansy.")).toBeTruthy();
    for (const id of ["today-stale", "today-paused", "today-error-banner", "today-empty"]) expect(screen.queryByTestId(id)).toBeNull();
  });

  it("today-stale: the hour, the age, and the cards stay", () => {
    show(data({ trends: { countedAt: "2026-12-10T11:00:00Z", paused: false } }));
    expect(screen.getByTestId("today-stale")).toBeTruthy();
    expect(screen.getByText("Counts from 4 hours ago")).toBeTruthy();
    expect(screen.getByText(/^Counts from 2pm\. Trends refresh every hour\./)).toBeTruthy();
    expect(screen.getByText("Made-up Bar 1")).toBeTruthy();
  });

  it("with mention cards, names public mentions and marks every trend row as old", () => {
    const rows = [row("trending_near", "Trending near you", [card(1)]), row("social", "Buzzing online", [card(1)]), row("new_rising", "New and rising", [card(2)])];
    show(data({ rows, trends: { countedAt: "2026-12-10T11:00:00Z", paused: false } }));
    expect(screen.getAllByText(/From activity on Plansy and public mentions\./)).toHaveLength(1);
    expect(screen.getAllByText("Counts from 4 hours ago")).toHaveLength(3);
  });

  it("today-paused: the card, a way to places, and no trend count", () => {
    const onExplore = vi.fn();
    show(data({ rows: [row("trending_near", "Trending near you"), row("social", "Buzzing online"), row("whats_on", "What's on", [card(4)])], trends: { countedAt: null, paused: true } }), { onExplore });
    expect(screen.getByText("Trends are paused")).toBeTruthy();
    expect(screen.queryByText("Buzzing online")).toBeNull();
    expect(screen.queryByText(/Counted|Counts from/)).toBeNull();
    fireEvent.click(screen.getByText("See places instead"));
    expect(onExplore).toHaveBeenCalled();
  });

  it("today-error: a banner with the time of what is shown and a retry on the failed row", () => {
    const onRetry = vi.fn();
    show(data({ rows: [row("trending_near", "Trending near you", [card(1)]), row("whats_on", "What's on", [], true)] }), { onRetry });
    expect(screen.getByText("Some rows didn't load. What you see is from 5:40pm.")).toBeTruthy();
    expect(screen.getByText("Events didn't load.")).toBeTruthy();
    expect(screen.getAllByText("Try again")).toHaveLength(2);
    fireEvent.click(screen.getAllByText("Try again")[1]!);
    expect(onRetry).toHaveBeenCalled();
  });

  it("a failed refresh keeps the old rows and says when they are from", () => {
    show(data({ at: "2026-12-09T18:00:00Z" }), { refreshFailed: true });
    expect(screen.getByText("We couldn't refresh. What you see is from yesterday at 9pm.")).toBeTruthy();
    expect(screen.getByText("Made-up Bar 1")).toBeTruthy();
  });

  it("today-empty: a quiet area hides empty rows and offers a way out", () => {
    const onExplore = vi.fn();
    show(data({ rows: [row("right_now", "Open right now", [card(1)]), row("trending_near", "Trending near you"), row("whats_on", "What's on")] }), { areaName: "Karen", onExplore });
    expect(screen.getByText("Not much listed near Karen for this time")).toBeTruthy();
    expect(screen.getByText("Open right now")).toBeTruthy();
    expect(screen.queryByText(/nothing here\./)).toBeNull();
    fireEvent.click(screen.getByText("Explore places"));
    expect(onExplore).toHaveBeenCalled();
  });

  it("missing data: no trend run in the reply means no hour, stale or paused claim", () => {
    show(data({ trends: undefined }));
    expect(screen.getByText("Made-up Bar 1")).toBeTruthy();
    expect(screen.queryByText(/Counted|Counts from|Trends are paused/)).toBeNull();
  });
});
