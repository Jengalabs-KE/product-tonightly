import { TABS, type TabItem, type TabKey } from "@tonightly/ui-native/v2";

/** A route file in app/(tabs)/. The names stay as they were, so every "/tonight" link keeps working. */
export type TabRoute = "tonight" | "explore" | "plans" | "activity" | "me";

/**
 * The one map between a kit tab key and its route name. Only Today differs: its screen still lives
 * at "/tonight". Read it both ways with routeForTab and tabForRoute.
 */
export const TAB_ROUTES: Readonly<Record<TabKey, TabRoute>> = {
  today: "tonight",
  explore: "explore",
  plans: "plans",
  activity: "activity",
  me: "me",
};

export function routeForTab(key: TabKey): TabRoute {
  return TAB_ROUTES[key];
}

/** The tab that owns a route name. A name that is no tab (or none at all) is Today, the home tab. */
export function tabForRoute(route: string | null | undefined): TabKey {
  return TABS.find((t) => TAB_ROUTES[t.key] === route)?.key ?? "today";
}

export type AppTab = TabItem & { route: TabRoute };

/**
 * The five tabs of decision 41 (Today, Explore, Plans, Activity, Me), in the kit's order. Keys,
 * labels and icons come from the v2 kit's TABS; the app adds only the route name.
 */
export const APP_TABS: readonly AppTab[] = TABS.map((t) => ({ ...t, route: TAB_ROUTES[t.key] }));
