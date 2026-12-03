import { useTheme as useScreenTheme } from "@tonightly/ui-native";
import { TabBar } from "@tonightly/ui-native/v2";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_TABS, routeForTab, tabForRoute } from "./tabs";

/** The bottom bar on the five main tabs, drawn by the v2 kit's glass TabBar. */
export function TabsLayout() {
  const insets = useSafeAreaInsets();
  // The navigator paints each scene light grey unless told otherwise. The tab screens still draw
  // with the old kit, so a scene takes that theme's page colour (the one RootLayout gives the
  // stack): a screen that leaves part of itself unpainted, like the party buttons under Plans,
  // stays readable in dark.
  const page = useScreenTheme().colors.bg;
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: page } }}
      tabBar={({ state, emitter, navigateToTab }) => {
        const activeRoute = state.routes[state.index]?.name;
        const active = tabForRoute(activeRoute);
        return (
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
        );
      }}
    >
      {APP_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.route} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
