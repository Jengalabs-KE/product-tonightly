import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_TABS, routeForTab, tabForRoute } from "./tabs";
import { TabBar, useTheme } from "./ui";

/**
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
  );
}
