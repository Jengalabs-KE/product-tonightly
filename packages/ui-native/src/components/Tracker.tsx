import { ActivityIndicator, View } from "react-native";
import { useTheme } from "../theme";
import { Icon } from "./Icon";
import { Text } from "./Text";

export type TrackerStep = { label: string; detail?: string; state: "done" | "now" | "next" };

/** Booking tracker: done (success), now (Dusk with spinner), next (outline). */
export function TrackerSteps({ steps, label = "Booking progress" }: { steps: TrackerStep[]; label?: string }) {
  const c = useTheme().colors;
  return (
    <View role="list" aria-label={label} style={{ paddingLeft: 28 }}>
      <View aria-hidden style={{ position: "absolute", left: 9, top: 8, bottom: 8, width: 2, backgroundColor: c.line }} />
      {steps.map((s) => (
        <View key={s.label} accessible role="listitem" aria-label={`${s.state === "done" ? "Done" : s.state === "now" ? "In progress" : "Next"}: ${s.label}${s.detail ? `. ${s.detail}` : ""}`}
          style={{ paddingTop: 6, paddingBottom: 14 }}>
          <View aria-hidden style={[{ position: "absolute", left: -28, top: 6, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
            s.state === "done" ? { backgroundColor: c.success } : s.state === "now" ? { backgroundColor: c.primary, boxShadow: `0 0 0 5px ${c["primary-soft"]}` } : { backgroundColor: c.surface, borderWidth: 2, borderColor: c.line }] as object}>
            {s.state === "done" ? <Icon name="check" weight="bold" size={12} color={c["on-success"]} /> : s.state === "now" ? <ActivityIndicator size="small" color={c["on-primary"]} style={{ transform: [{ scale: 0.6 }] }} /> : null}
          </View>
          <Text variant="label" color={s.state === "next" ? "muted" : "text"}>{s.label}</Text>
          {s.detail ? <Text variant="caption" color="muted">{s.detail}</Text> : null}
        </View>
      ))}
    </View>
  );
}
