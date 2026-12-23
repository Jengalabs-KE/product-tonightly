// PF21: "Try again" after a failed pull must keep the rows it says you are looking at.
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RefreshProvider, useRefresh } from "../../explore/hub/refresh";
import { TodayRows } from "../today/TodayRows";

const loadToday = vi.hoisted(() => vi.fn());
vi.mock("../today/model", async (original) => ({ ...(await original<object>()), loadToday }));
vi.mock("../../explore/hub/location", () => ({ useHubLocation: () => ({ state: { kind: "city" }, where: {} }) }));
vi.mock("../../explore/hub/useHub", async (original) => ({ ...(await original<object>()), useHubSource: () => ({}), useWho: () => "out" }));

afterEach(cleanup);

const data = {
  at: "2026-12-10T14:40:00Z", chip: "tonight", chips: [], advisories: [], usedPosition: false, personal: false,
  rows: [{ key: "picks", title: "Picks", empty: null, failed: false, cards: [{ kind: "place", id: "00000000-0000-4000-8000-000000000001", name: "Made-up Bar", area: "Karen", category: "bar", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [] }] }],
};

function Pull() {
  const pull = useRefresh()!;
  return <button onClick={pull.refresh}>pull</button>;
}

describe("Try again after a failed refresh", () => {
  it("keeps the old rows on screen", async () => {
    loadToday.mockResolvedValueOnce(data).mockRejectedValue(new Error("offline"));
    render(<KitV2ThemeProvider theme="light"><RefreshProvider><Pull /><TodayRows /></RefreshProvider></KitV2ThemeProvider>);
    expect(await screen.findByText("Made-up Bar")).toBeTruthy();
    fireEvent.click(screen.getByText("pull"));
    expect(await screen.findByTestId("today-error-banner")).toBeTruthy();
    fireEvent.click(screen.getByText("Try again"));
    await vi.waitFor(() => expect(loadToday).toHaveBeenCalledTimes(3));
    expect(await screen.findByTestId("today-error-banner")).toBeTruthy();
    expect(screen.getByText("Made-up Bar")).toBeTruthy();
    expect(screen.queryByTestId("today-error")).toBeNull();
  });
});

// pf21-c1 minor 1: the reply came, but one row in it failed.
describe("Try again when only some rows failed", () => {
  const partly = { ...data, rows: [...data.rows, { key: "whats_on", title: "What's on", empty: null, failed: true, cards: [] }] };
  it.each([["the banner's", 0], ["the failed row's", 1]])("%s button keeps the other rows", async (_which, n) => {
    loadToday.mockReset();
    loadToday.mockResolvedValueOnce(partly).mockRejectedValue(new Error("offline"));
    render(<KitV2ThemeProvider theme="light"><RefreshProvider><TodayRows /></RefreshProvider></KitV2ThemeProvider>);
    expect(await screen.findByText("Made-up Bar")).toBeTruthy();
    fireEvent.click(screen.getAllByText("Try again")[n]!);
    await vi.waitFor(() => expect(loadToday).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/couldn.t refresh/i)).toBeTruthy();
    expect(screen.getByText("Made-up Bar")).toBeTruthy();
    expect(screen.queryByTestId("today-error")).toBeNull();
  });
});
