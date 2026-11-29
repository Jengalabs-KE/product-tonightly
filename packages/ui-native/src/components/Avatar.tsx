import { View } from "react-native";
import { fontFor, useTheme } from "../theme";
import { avatarColor, initialOf, stackColors } from "../lib/format";
import { Icon } from "./Icon";
import { Text } from "./Text";

export type Person = { name: string; color?: string; voted?: boolean; away?: boolean };

export type AvatarProps = { name: string; size?: number; color?: string; voted?: boolean; dim?: boolean; decorative?: boolean; ringColor?: string };

export function Avatar({ name, size = 32, color, voted, dim, decorative, ringColor }: AvatarProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      {...(decorative ? { "aria-hidden": true } : { accessible: true, role: "img" as const, "aria-label": `${name}${voted ? ", voted" : ""}` })}
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? avatarColor(name), alignItems: "center", justifyContent: "center", opacity: dim ? 0.4 : 1 }, ringColor ? { borderWidth: 2.5, borderColor: ringColor } : null]}
    >
      <Text variant="label" color="inherit" heading={false} style={[fontFor(theme, "display", 800), { color: "#FFFFFF", fontSize: Math.round(size * 0.42), lineHeight: Math.round(size * 0.5) }]}>{initialOf(name)}</Text>
      {voted ? (
        <View style={{ position: "absolute", right: -2, bottom: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: c.success, borderWidth: 2, borderColor: c.surface, alignItems: "center", justifyContent: "center" }}>
          <Icon name="check" weight="bold" size={8} color={c["on-success"]} />
        </View>
      ) : null}
    </View>
  );
}

/** Overlapping faces; up to `max`, then "+N". Read as one sentence. */
export function AvatarStack({ people, size = 28, max = 5, label, ringColor }: { people: Person[]; size?: number; max?: number; label?: string; ringColor?: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const ring = ringColor ?? c.surface;
  const shown = people.slice(0, max);
  const colors = stackColors(shown);
  const more = people.length - shown.length;
  const names = people.map((p) => p.name);
  const spoken = label ?? (names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);
  return (
    <View accessible role="img" aria-label={spoken} style={{ flexDirection: "row" }}>
      {shown.map((p, i) => (
        <View key={p.name} style={{ marginLeft: i ? -9 : 0 }}>
          <Avatar name={p.name} color={colors[i]} size={size} dim={p.away} decorative ringColor={ring} />
        </View>
      ))}
      {more > 0 ? (
        <View aria-hidden style={{ marginLeft: -9, width: size, height: size, borderRadius: size / 2, backgroundColor: c["surface-2"], borderWidth: 2.5, borderColor: ring, alignItems: "center", justifyContent: "center" }}>
          <Text variant="caption" color="text-2" weight={800} style={{ fontSize: Math.round(size * 0.38) }}>+{more}</Text>
        </View>
      ) : null}
    </View>
  );
}
