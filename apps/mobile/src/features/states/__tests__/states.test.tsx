import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider as KitV2ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { liveLine } from "../../plan/ui/LiveLine";
import { offlineText, staleText, TAB_COPY, TabEmpty, TabError, TabStale, tabState, type TabKey } from "..";

afterEach(() => cleanup());
const wrap = (ui: ReactNode, theme: "light" | "dark" = "light") => <KitV2ThemeProvider theme={theme}>{ui}</KitV2ThemeProvider>;
const TABS: TabKey[] = ["today", "explore", "plans", "activity", "me"];
// 8:12pm on a fixed day, in the phone's own time.
const AT = new Date(2026, 11, 11, 20, 12).getTime();

describe("tabState: one rule for all five tabs", () => {
  it("shows a list we have, even when the refresh failed or the phone is offline", () => {
    expect(tabState({ loading: false, hasData: true, empty: false, error: false, offline: false })).toBe("ready");
    expect(tabState({ loading: true, hasData: true, empty: false, error: false, offline: false })).toBe("ready");
    expect(tabState({ loading: false, hasData: true, empty: false, error: true, offline: false })).toBe("stale");
    expect(tabState({ loading: false, hasData: true, empty: false, error: false, offline: true })).toBe("stale");
    expect(tabState({ loading: false, hasData: true, empty: true, error: false, offline: false })).toBe("empty");
  });
  it("with nothing to show: loading, then offline or error", () => {
    expect(tabState({ loading: true, hasData: false, empty: true, error: false, offline: false })).toBe("loading");
    expect(tabState({ loading: false, hasData: false, empty: true, error: true, offline: false })).toBe("error");
    expect(tabState({ loading: false, hasData: false, empty: true, error: true, offline: true })).toBe("offline");
    expect(tabState({ loading: false, hasData: false, empty: true, error: false, offline: true })).toBe("offline");
  });
});

describe("the words", () => {
  it("offline says when the list is from and that nothing is sent for you", () => {
    expect(offlineText("today", AT)).toBe("You're offline. Showing these lists from 8:12pm. Nothing is sent for you until you're back.");
    expect(offlineText("plans", null)).toBe("You're offline. Nothing is sent for you until you're back.");
  });
  it("a failed refresh keeps the list and says so", () => {
    expect(staleText("activity", AT)).toBe("This didn't update. Showing your activity from 8:12pm.");
    expect(staleText("me")).toBe("This didn't update. Showing what we had.");
  });
  it("every tab has an empty title, a body and one way forward, in plain sentence case", () => {
    for (const t of TABS) {
      const e = TAB_COPY[t].empty;
      expect(e.title.length).toBeGreaterThan(3);
      expect(e.body.endsWith(".")).toBe(true);
      expect(e.action).toMatch(/^[A-Z][a-z]/);
    }
    expect(TAB_COPY.plans.empty.title).toBe("Nothing planned. Yet.");
  });
  it("no state promises a vote was saved (that is only true on the Plan screens)", () => {
    for (const t of TABS) {
      render(wrap(<TabError tab={t} offline onRetry={() => undefined} />));
      expect(screen.getByTestId(`${t}-error`).textContent).not.toMatch(/vote is saved/);
      cleanup();
    }
  });
});

describe("the parts, light and dark", () => {
  it.each(["light", "dark"] as const)("empty, error and stale draw with one action each (%s)", (theme) => {
    const go = vi.fn();
    const retry = vi.fn();
    render(wrap(<><TabEmpty tab="plans" onAction={go} /><TabError tab="explore" message="Busy. Try again in a minute." onRetry={retry} /><TabStale tab="today" savedAt={AT} onRetry={retry} /></>, theme));
    expect(screen.getByTestId("plans-empty").textContent).toContain("Nothing planned. Yet.");
    fireEvent.click(screen.getByText("Start a plan"));
    expect(go).toHaveBeenCalledOnce();
    expect(screen.getByTestId("explore-error").textContent).toContain("Busy. Try again in a minute.");
    expect(screen.getByTestId("today-stale").textContent).toContain("Showing these lists from 8:12pm");
    for (const b of screen.getAllByText("Try again")) fireEvent.click(b);
    expect(retry).toHaveBeenCalledTimes(2);
  });
  it("an empty tab with no action draws no button", () => {
    render(wrap(<TabEmpty tab="activity" />));
    expect(screen.getByTestId("activity-empty").textContent).toContain("All quiet.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("liveLine: the Plan screens' live state", () => {
  it("live, polling, offline and a failed refresh each say what is true", () => {
    expect(liveLine({ live: true, offline: false, stale: false, at: AT })).toEqual({ kind: "live", text: "Live. Votes and changes show as they happen.", retry: false });
    expect(liveLine({ live: false, offline: false, stale: false, at: AT })).toEqual({ kind: "polling", text: "Updated 8:12pm. Checks again every 15 seconds.", retry: false });
    expect(liveLine({ live: false, offline: true, stale: true, at: AT })).toEqual({ kind: "offline", text: "You're offline. Showing the plan from 8:12pm.", retry: false });
    expect(liveLine({ live: true, offline: false, stale: true, at: AT })).toEqual({ kind: "stale", text: "This didn't update. Showing the plan from 8:12pm.", retry: true });
    expect(liveLine({ live: false, offline: true, stale: false, at: null }).text).toBe("You're offline. Showing the last copy of the plan.");
  });
});
