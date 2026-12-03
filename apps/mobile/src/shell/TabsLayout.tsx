import { TabBar, useTheme } from "@tonightly/ui-native/v2";
import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OnTabProvider } from "./frame";
import { APP_TABS, routeForTab, tabForRoute } from "./tabs";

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
          <Tabs.Screen key={t.key} name={t.route} options={{ title: t.label }} />
        ))}
      </Tabs>
    </OnTabProvider>
  );
}
