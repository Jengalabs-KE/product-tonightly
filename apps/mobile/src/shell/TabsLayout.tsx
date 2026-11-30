import { TabBar } from "@tonightly/ui-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_TABS } from "./tabs";

/** The bottom bar on the five main tabs, drawn by the UI kit's TabBar. */
export function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, emitter, navigateToTab }) => {
        const active = state.routes[state.index]?.name ?? "tonight";
        return (
          <TabBar
            items={APP_TABS}
            active={active}
            bottomInset={insets.bottom}
            onChange={(key) => {
              const route = state.routes.find((r) => r.name === key);
              if (!route) return;
              const ev = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (route.name !== active && !ev.defaultPrevented) navigateToTab(route.key);
            }}
          />
        );
      }}
    >
      {APP_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
