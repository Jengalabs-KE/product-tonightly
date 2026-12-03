import { TABS } from "@tonightly/ui-native/v2";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_TABS, TAB_ROUTES, routeForTab, tabForRoute } from "../tabs";

describe("the map between a kit tab and its route", () => {
  it("Today lives at the tonight route; the other four keep their own name", () => {
    expect(routeForTab("today")).toBe("tonight");
    expect(routeForTab("explore")).toBe("explore");
    expect(routeForTab("plans")).toBe("plans");
    expect(routeForTab("activity")).toBe("activity");
    expect(routeForTab("me")).toBe("me");
  });

  it("reads the other way too: the tonight route is the Today tab", () => {
    expect(tabForRoute("tonight")).toBe("today");
    expect(tabForRoute("explore")).toBe("explore");
    expect(tabForRoute("plans")).toBe("plans");
    expect(tabForRoute("activity")).toBe("activity");
    expect(tabForRoute("me")).toBe("me");
  });

  it("both ways agree for every tab of the kit", () => {
    for (const t of TABS) expect(tabForRoute(routeForTab(t.key))).toBe(t.key);
    expect(Object.keys(TAB_ROUTES).sort()).toEqual(TABS.map((t) => t.key).sort());
    expect(new Set(Object.values(TAB_ROUTES)).size).toBe(TABS.length);
  });

  it("a route that is no tab falls back to Today", () => {
    for (const r of ["today", "seen", "", "Tonight", "plan", "toString", "constructor", undefined, null]) expect(tabForRoute(r)).toBe("today");
  });

  it("the app's tab list is the kit's list plus the route, in the kit's order", () => {
    expect(APP_TABS.map((t) => t.key)).toEqual(TABS.map((t) => t.key));
    expect(APP_TABS.map((t) => t.label)).toEqual(TABS.map((t) => t.label));
    expect(APP_TABS.map((t) => t.icon)).toEqual(TABS.map((t) => t.icon));
    expect(APP_TABS.map((t) => t.route)).toEqual(["tonight", "explore", "plans", "activity", "me"]);
  });

  it("every route has its file in app/(tabs)/, so /tonight and the rest still open", () => {
    // Package tests run from apps/mobile.
    for (const t of APP_TABS) expect(existsSync(join(process.cwd(), "app", "(tabs)", `${t.route}.tsx`))).toBe(true);
  });
});
