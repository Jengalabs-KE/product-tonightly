/**
 * The composer's two rating inputs, drawn with the UI kit's Icon and theme. Both are "adjustable"
 * for screen readers (swipe up or down to change), and every tap area is at least 44 px.
 */
import { Icon, radius, space, TAP, Text, useTheme } from "../me/kit";
import { Pressable, View, type AccessibilityActionEvent } from "react-native";
import { halfStep, overallLabel, starTap } from "./model";

/** Five big stars in half steps: the left half of a star gives n - 0.5, the right half n. */
export function StarInput({ value, onChange, size = 44 }: { value: number | null; onChange: (v: number) => void; size?: number }) {
  const c = useTheme().colors;
  const onAction = (e: AccessibilityActionEvent) => {
    const now = value ?? 0;
    if (e.nativeEvent.actionName === "increment") onChange(halfStep(now + 0.5));
    if (e.nativeEvent.actionName === "decrement" && now > 1) onChange(halfStep(now - 0.5));
  };
  return (
    <View style={{ alignItems: "center", gap: space[1] }}>
      <View
        accessible
        role="slider"
        aria-label="Overall"
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? "Not rated" : `${value} out of 5, ${overallLabel(value)}`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onAction}
        style={{ flexDirection: "row", gap: space[2] }}
        testID="stars"
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const full = value !== null && value >= n;
          const half = value !== null && !full && value >= n - 0.5;
          return (
            <View key={n} style={{ width: size, height: size }}>
              <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }} pointerEvents="none">
                <Icon name="star" weight="fill" size={size - 4} color={c["fill-2"]} />
                {full || half ? (
                  <View style={{ position: "absolute", left: 2, top: 0, bottom: 0, width: full ? size - 4 : (size - 4) / 2, overflow: "hidden", justifyContent: "center" }}>
                    <Icon name="star" weight="fill" size={size - 4} color={c.text} />
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: "row", flex: 1 }}>
                <Pressable style={{ flex: 1 }} onPress={() => onChange(starTap(n, true))} testID={`star-${n - 0.5}`} aria-hidden />
                <Pressable style={{ flex: 1 }} onPress={() => onChange(starTap(n, false))} testID={`star-${n}`} aria-hidden />
              </View>
            </View>
          );
        })}
      </View>
      <Text variant="label" testID="stars-label">{overallLabel(value)}</Text>
    </View>
  );
}

/** One criterion: five dots, whole steps; tapping the chosen dot again clears it. */
export function DotsInput({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: TAP }}>
      <Text variant="label">{label}</Text>
      <View
        accessible
        role="slider"
        aria-label={label}
        aria-valuetext={value === undefined ? "Not rated" : `${value} out of 5`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const now = value ?? 0;
          if (e.nativeEvent.actionName === "increment") onChange(Math.min(5, Math.floor(now) + 1));
          if (e.nativeEvent.actionName === "decrement") onChange(now <= 1 ? undefined : Math.ceil(now) - 1);
        }}
        style={{ flexDirection: "row" }}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} aria-hidden onPress={() => onChange(value === n ? undefined : n)} testID={`dot-${label}-${n}`}
            style={{ width: TAP, height: TAP, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: space[5], height: space[5], borderRadius: radius.pill, backgroundColor: value !== undefined && n <= value ? c.primary : c["fill-2"] }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
