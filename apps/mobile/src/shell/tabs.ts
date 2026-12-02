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
