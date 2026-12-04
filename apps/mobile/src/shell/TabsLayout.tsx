<<<<<<< HEAD
=======
import { TabBar, useTheme } from "@tonightly/ui-native/v2";
>>>>>>> origin/main
import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OnTabProvider, TAB_BAR_HEIGHT, TAB_BAR_MIN_GAP } from "./frame";
import { APP_TABS, routeForTab, tabForRoute } from "./tabs";
import { TabBar, useTheme } from "./ui";

/**
<<<<<<< HEAD
 * The bottom bar on the five main tabs, drawn by the kit's v2 TabBar (decision 41: Today, Explore, Plans, Activity, Me).
 * The routes keep their names (tonight, explore, plans, activity, me); only the labels and the look change.
 */
export function TabsLayout() {
  const insets = useSafeAreaInsets();
  // The navigator paints each scene light grey unless told otherwise, so each scene takes the page colour:
  // a screen that leaves part of itself unpainted (the party buttons under Plans) stays readable in dark.
  const bg = useTheme().colors.bg;
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: bg } }}
      tabBar={({ state, emitter, navigateToTab }) => {
        const activeRoute = state.routes[state.index]?.name;
        const active = tabForRoute(activeRoute);
        return (
          // In the layout flow under the screens, on the page colour, so it never covers the last row of a list.
          <View style={{ backgroundColor: bg }}>
            <TabBar
              active={active}
              bottomInset={insets.bottom}
              onChange={(key) => {
                const route = state.routes.find((r) => r.name === routeForTab(key));
                if (!route) return;
                const ev = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (route.name !== activeRoute && !ev.defaultPrevented) navigateToTab(route.key);
              }}
            />
          </View>
        );
      }}
    >
      {APP_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.route} options={{ title: t.label }} />
      ))}
    </Tabs>
=======
 * Tabs whose screens draw their own scroll view and floating buttons in `features/**` (Today: TonightScreen; Explore:
 * ExploreScreen and the search button, SearchEntry, at `bottom: 24`). Until their groups apply `useTabBarInset`, their
 * scene stops above the bar, as before, so nothing of theirs sits under it. Remove a route here when its screen does.
 */
export const OWN_SCROLL_TABS: ReadonlySet<string> = new Set(["tonight", "explore"]);

/**
 * The bottom bar on the five main tabs, drawn by the v2 kit's glass TabBar (decision 41: Today, Explore, Plans,
 * Activity, Me). The bar floats over the page: pages scroll under it, and `Screen` (or `useTabBarInset`) keeps their
 * last row clear of it at rest. The routes keep their names (tonight, explore, plans, activity, me).
 */
export function TabsLayout() {
  const insets = useSafeAreaInsets();
  const page = useTheme().colors.bg;
  return (
    <OnTabProvider>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: page } }}
        tabBar={({ state, emitter, navigateToTab }) => {
          const activeRoute = state.routes[state.index]?.name;
          const active = tabForRoute(activeRoute);
          return (
            // Out of the layout flow, so each page runs to the bottom edge and scrolls under the bar.
            <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} testID="tab-bar">
              <TabBar
                active={active}
                bottomInset={insets.bottom}
                onChange={(key) => {
                  const route = state.routes.find((r) => r.name === routeForTab(key));
                  if (!route) return;
                  const ev = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                  if (route.name !== activeRoute && !ev.defaultPrevented) navigateToTab(route.key);
                }}
              />
            </View>
          );
        }}
      >
        {APP_TABS.map((t) => (
          <Tabs.Screen
            key={t.key}
            name={t.route}
            options={OWN_SCROLL_TABS.has(t.route)
              ? { title: t.label, sceneStyle: { backgroundColor: page, paddingBottom: TAB_BAR_HEIGHT + Math.max(insets.bottom, TAB_BAR_MIN_GAP) } }
              : { title: t.label }}
          />
        ))}
      </Tabs>
    </OnTabProvider>
>>>>>>> origin/main
  );
}
