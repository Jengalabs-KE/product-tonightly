<<<<<<< HEAD
import type { TabItem } from "@tonightly/ui-native";
import type { TabKey } from "@tonightly/ui-native/v2";

/**
 * The five tabs from the build plan (plan/04, B12) and docs/product/11: Tonight, Explore, Plan, Activity, Me.
 * The prototype's Plans and Seen tabs differ; Seen moves under Me (B17). Keys are the route names in app/(tabs)/.
 * This list names the routes. The bar itself is the kit's v2 TabBar, which labels them Today, Explore, Plans,
 * Activity, Me (decision 41).
 */
export const APP_TABS: TabItem[] = [
  { key: "tonight", label: "Tonight", icon: "moon-stars" },
  { key: "explore", label: "Explore", icon: "compass" },
  { key: "plans", label: "Plan", icon: "users-three" },
  { key: "activity", label: "Activity", icon: "bell" },
  { key: "me", label: "Me", icon: "user-circle" },
];

/** The kit's tab key for a route name (the kit says "today", the route is still "tonight"). */
export const tabForRoute = (route: string): TabKey => (route === "tonight" ? "today" : (route as TabKey));
/** The route name for a kit tab key. */
export const routeForTab = (key: TabKey): string => (key === "today" ? "tonight" : key);
=======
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
>>>>>>> origin/main
