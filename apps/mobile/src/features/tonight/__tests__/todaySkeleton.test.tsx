// M9-02: while Today loads, the places held are row-shaped, no more of them than Today will fill (F20): empty rows are not drawn.
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HELD_ROWS } from "../today/model";
import { TodayRows } from "../today/TodayRows";
import { TillyPicksView } from "../picks/TillyPicksView";

vi.mock("../today/model", async (original) => ({ ...(await original<object>()), loadToday: () => new Promise<never>(() => undefined) }));
vi.mock("../../explore/hub/location", () => ({ useHubLocation: () => ({ state: { kind: "city" }, where: {} }) }));
vi.mock("../../explore/hub/useHub", async (original) => ({ ...(await original<object>()), useHubSource: () => ({}), useWho: () => "out" }));

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Today's skeleton (M9-02)", () => {
  it("draws two row shapes, says Loading once, and holds the time chips' room", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T19:00:00+03:00"));
    render(<ThemeProvider theme="light"><TodayRows /></ThemeProvider>);
    expect(screen.getAllByTestId(/^today-(loading|skeleton)$/)).toHaveLength(HELD_ROWS);
    expect(HELD_ROWS).toBe(2);
    expect(screen.getAllByRole("progressbar", { name: "Loading Today" })).toHaveLength(1);
    expect(screen.getByTestId("time-chips-hold")).toBeTruthy();
  });
  it("the picks shelf holds Tilly's line while its cards load", () => {
    render(<ThemeProvider theme="light"><TillyPicksView now={new Date("2026-12-23T19:00:00+03:00")} state="loading" /></ThemeProvider>);
    expect(screen.getByTestId("picks-line-hold").style.height).toBe("28px");
  });
});
