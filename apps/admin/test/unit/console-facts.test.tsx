/**
 * The console says only what really happened (pwalk15 M3 and M5): no page or clock claims that
 * somebody was alerted, and the 14-day total holds every service in the daily budget.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// This project's test build turns JSX into React.createElement calls, so React must be in scope.
(globalThis as { React?: unknown }).React = React;

const state = vi.hoisted(() => ({
  now: new Date(),
  cost: { budgets: [] as Record<string, unknown>[], spend: [] as Record<string, unknown>[], stage: "build", breaker: null },
}));

// The clock reads the viewer's time after mount; a server render never gets there, so the time is stood in.
vi.mock("react", async (original) => ({ ...(await original<typeof React>()), useState: () => [state.now, () => {}], useEffect: () => {} }));
vi.mock("../../src/server/session.ts", () => ({ requireStaff: async () => ({ roles: ["ops"] }) }));
vi.mock("../../src/server/data.ts", () => ({
  costOverview: async () => state.cost,
  takedownList: async () => ({ open: [], closed: [], rule: null }),
}));
vi.mock("../../src/components/ActionForm.tsx", () => ({ ActionForm: () => null }));

const { Countdown } = await import("../../src/components/Countdown.tsx");
const { default: CostPage } = await import("../../app/(console)/cost/page.tsx");
const { default: TakedownsPage } = await import("../../app/(console)/takedowns/page.tsx");
const { nairobiToday } = await import("../../src/lib/format.ts");

const HOUR = 3_600_000;
const clock = (hoursOpen: number) => {
  state.now = new Date("2026-12-23T12:00:00Z");
  const received = new Date(state.now.getTime() - hoursOpen * HOUR);
  return renderToStaticMarkup(
    <Countdown receivedAt={received.toISOString()} dueAt={new Date(received.getTime() + 24 * HOUR).toISOString()} state="received" />,
  );
};
const daysAgo = (n: number) => nairobiToday(new Date(Date.now() - n * 24 * HOUR));

describe("M3: nobody is said to be alerted when no alert went out", () => {
  it("asks the reader to tell the founder at 20 hours", () => {
    const html = clock(21);
    expect(html).not.toContain("alerted");
    expect(html).toContain("tell the founder");
  });

  it("does not call an earlier mark an alert", () => {
    expect(clock(5)).not.toContain("· alert");
  });

  it("does not promise alerts on the cost page", async () => {
    const html = renderToStaticMarkup(await CostPage());
    expect(html).not.toContain("are alerted");
    expect(html).toContain("sends no message");
    expect(renderToStaticMarkup(await TakedownsPage())).toContain("The app sends no alert");
  });
});

describe("M5: the 14-day total holds all spend in the daily budget", () => {
  it("adds up every service, run log or not, for 14 days, and says what is left out", async () => {
    const budget = (day: string, service: string, usd: number) => ({ day, service, spend_micro_usd: usd * 1e6, cap_micro_usd: 20e6, breaker_state: "ok" });
    state.cost.budgets = [budget(daysAgo(0), "whatsapp", 8), budget(daysAgo(0), "model_large", 3), budget(daysAgo(13), "discovery_extraction", 2), budget(daysAgo(14), "whatsapp", 100)];
    state.cost.spend = [{ day: daysAgo(0), service: "agent:finder", runs: 2, failed: 0, cost_micro_usd: 50_000 }];
    const html = renderToStaticMarkup(await CostPage());
    expect(html).toContain("Total in the last 14 days: $13.00");
    expect(html).toContain("It leaves out bills the app does not record");
  });
  it("the table and the breaker history hold the same 14 days as the total", async () => {
    const day15 = daysAgo(14);
    state.cost.budgets = [{ day: day15, service: "old_breaker", spend_micro_usd: 7e6, cap_micro_usd: 5e6, breaker_state: "tripped" }];
    state.cost.spend = [{ day: day15, service: "agent:old", runs: 1, failed: 0, cost_micro_usd: 7e6 }, { day: daysAgo(13), service: "agent:kept", runs: 1, failed: 0, cost_micro_usd: 1e6 }];
    const html = renderToStaticMarkup(await CostPage());
    expect(html).toContain("agent:kept");
    expect(html).not.toContain("agent:old");
    expect(html).not.toContain("old_breaker");
    expect(html).toContain("agent, finder and discovery source runs only");
    expect(html).toContain("the model that reads venue replies");
  });
});
