import type { TabItem } from "@tonightly/ui-native";

/**
 * The five tabs from the build plan (plan/04, B12) and docs/product/11: Tonight, Explore, Plan,
 * Activity, Me. The prototype's Plans and Seen tabs differ; Seen moves under Me (B17).
 * Keys are the route names in app/(tabs)/.
 */
export const APP_TABS: TabItem[] = [
  { key: "tonight", label: "Tonight", icon: "moon-stars" },
  { key: "explore", label: "Explore", icon: "compass" },
  { key: "plans", label: "Plan", icon: "users-three" },
  { key: "activity", label: "Activity", icon: "bell" },
  { key: "me", label: "Me", icon: "user-circle" },
];
