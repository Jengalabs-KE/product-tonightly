// M9-02: while Today loads, one row-shaped place is held for each row the server will send.
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayPlan } from "../../../../../../packages/ranking/src/today";
import { expectedRows } from "../today/model";
import { TodayRows } from "../today/TodayRows";
import { TillyPicksView } from "../picks/TillyPicksView";

vi.mock("../today/model", async (original) => ({ ...(await original<object>()), loadToday: () => new Promise<never>(() => undefined) }));
vi.mock("../../explore/hub/location", () => ({ useHubLocation: () => ({ state: { kind: "city" }, where: {} }) }));
vi.mock("../../explore/hub/useHub", async (original) => ({ ...(await original<object>()), useHubSource: () => ({}), useWho: () => "out" }));

afterEach(() => { cleanup(); vi.useRealTimers(); });

/** As the API builds its rows: the plan's rows, "right_now" only late or on Right now (apps/api places/today.ts). */
const serverRows = (at: Date, chip?: Parameters<typeof todayPlan>[1]) => {
  const plan = todayPlan(at, chip);
  return plan.rows.filter((r) => r !== "right_now" || plan.chip === "late" || plan.chip === "right_now").length;
};

describe("Today's skeleton (M9-02)", () => {
  it("counts the rows as the server does, at every hour, on a weekday and a weekend, for every chip", () => {
    for (const day of ["2026-12-23", "2026-12-26"]) {
      for (let hour = 0; hour < 24; hour++) {
        const at = new Date(`${day}T${String(hour).padStart(2, "0")}:30:00+03:00`);
        for (const chip of [undefined, "right_now", "tonight", "tomorrow", "weekend", "late"] as const) {
          expect(`${day} ${hour} ${chip}: ${expectedRows(chip, at)}`).toBe(`${day} ${hour} ${chip}: ${serverRows(at, chip)}`);
        }
      }
    }
  });
  it("draws that many row shapes, says Loading once, and holds the time chips' room", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T19:00:00+03:00"));
    render(<ThemeProvider theme="light"><TodayRows /></ThemeProvider>);
    expect(screen.getAllByTestId(/^today-(loading|skeleton)$/)).toHaveLength(8);
    expect(screen.getAllByRole("progressbar", { name: "Loading Today" })).toHaveLength(1);
    expect(screen.getByTestId("time-chips-hold")).toBeTruthy();
  });
  it("the picks shelf holds Tilly's line while its cards load", () => {
    render(<ThemeProvider theme="light"><TillyPicksView now={new Date("2026-12-23T19:00:00+03:00")} state="loading" /></ThemeProvider>);
    expect(screen.getByTestId("picks-line-hold").style.height).toBe("28px");
  });
});
