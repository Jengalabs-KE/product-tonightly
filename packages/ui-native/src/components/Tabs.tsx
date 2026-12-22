import { View } from "react-native";
import { useHaptics } from "../v2/haptics";
import { Pressable } from "../v2/press";
import { SegmentThumb, useTrack } from "../v2/slide";
import { fontFor, useTheme } from "../theme";
import { shadow } from "../lib/util";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type TabItem = { key: string; label: string; icon: IconName; dot?: boolean };

export const MAIN_TABS: TabItem[] = [
  { key: "tonight", label: "Tonight", icon: "moon-stars" },
  { key: "explore", label: "Explore", icon: "compass" },
  { key: "plans", label: "Plans", icon: "users-three" },
  { key: "seen", label: "Seen", icon: "eyes" },
  { key: "me", label: "Me", icon: "user-circle" },
];

/**
 * The bottom tab bar look. In the app, expo-router's Tabs can render this as its tabBar.
 * Pass `bottomInset` from react-native-safe-area-context.
 */
export function TabBar({ items = MAIN_TABS, active, onChange, bottomInset = 0, label = "Main" }: { items?: TabItem[]; active: string; onChange?: (key: string) => void; bottomInset?: number; label?: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  return (
    <View role="tablist" aria-label={label} style={{ flexDirection: "row", justifyContent: "space-around", paddingTop: 8, paddingBottom: 12 + bottomInset, paddingHorizontal: 10, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line }}>
      {items.map((t) => {
        const on = t.key === active;
        const col = on ? c["primary-text"] : c["text-muted"];
        return (
          <Pressable key={t.key} role="tab" aria-selected={on} aria-label={t.dot && !on ? `${t.label}, new activity` : t.label} onPress={() => { if (!on) play("selection"); onChange?.(t.key); }} reduceMotion={theme.reduceMotion || undefined}
            style={{ alignItems: "center", gap: 3, minWidth: 64, minHeight: 44 }}>
            <Icon name={t.icon} weight={on ? "fill" : "regular"} size={26} color={col} />
            {t.dot && !on ? <View aria-hidden style={{ position: "absolute", top: -2, left: 40, width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent, borderWidth: 2, borderColor: c.surface }} /> : null}
            <Text variant="caption" color="inherit" style={[fontFor(theme, "body", 600), { color: col, fontSize: 11, lineHeight: 14 }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SegmentedControl({ options, value, onChange, label }: { options: Array<{ value: string; label: string }>; value: string; onChange?: (v: string) => void; label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  const track = useTrack();
  const thumb = [{ borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }, shadow(theme, "sm")];
  const at = options.findIndex((o) => o.value === value);
  const slides = track.width > 0 && at >= 0;
  return (
    <View role="tablist" aria-label={label} onLayout={track.onLayout} style={{ flexDirection: "row", backgroundColor: c["surface-2"], borderRadius: 999, padding: 4 }}>
      {slides ? <SegmentThumb index={at} count={options.length} width={track.width} pad={4} style={thumb} reduceMotion={theme.reduceMotion || undefined} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} role="tab" aria-selected={on} onPress={() => { if (!on) play("selection"); onChange?.(o.value); }} hitSlop={{ top: 6, bottom: 6 }} reduceMotion={theme.reduceMotion || undefined}
            style={[{ flex: 1, minHeight: 34, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: "transparent" }, on && !slides && thumb]}>
            <Text variant="label" color={on ? "text" : "muted"} weight={700}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
