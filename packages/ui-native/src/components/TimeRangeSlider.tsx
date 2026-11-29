import { useRef, useState } from "react";
import { PanResponder, View, type LayoutChangeEvent } from "react-native";
import { useTheme } from "../theme";
import { shadow } from "../lib/util";
import { formatClock } from "../lib/format";
import { Text } from "./Text";

export type TimeRangeSliderProps = {
  /** Minutes after midnight; past 1440 runs into the next day. */
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onChange?: (v: [number, number]) => void;
  /** Crew availability per slot, 0..1, drawn in Flare above the track. */
  histogram?: number[];
  label?: string;
  format?: (minutes: number) => string;
};

const THUMB = 22;
const HIT = 44;

/** Clamp a handle so the two never cross and stay a step apart. Exported for tests. */
export function clampRange(which: 0 | 1, v: number, [a, b]: [number, number], min: number, max: number, step: number): [number, number] {
  const snapped = Math.round((v - min) / step) * step + min;
  const x = Math.min(max, Math.max(min, snapped));
  return which === 0 ? [Math.min(x, b - step), b] : [a, Math.max(x, a + step)];
}

/**
 * Two-handle time window over the crew's availability. Each handle has role "slider" (adjustable on iOS):
 * screen readers swipe up and down to move it by one step, and hear "7:30pm".
 */
export function TimeRangeSlider({ min, max, step = 15, value, onChange, histogram, label = "Time window", format = formatClock }: TimeRangeSliderProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [width, setWidth] = useState(300);
  // Gesture handlers are built once; read the latest props through refs so drags never use stale values.
  const valRef = useRef(value);
  valRef.current = value;
  const live = useRef({ min, max, step, onChange });
  live.current = { min, max, step, onChange };
  const track = width - THUMB;
  const trackRef = useRef(track);
  trackRef.current = track;
  const toX = (v: number) => ((v - min) / (max - min)) * track;
  const set = (i: 0 | 1, v: number) => {
    const l = live.current;
    l.onChange?.(clampRange(i, v, valRef.current, l.min, l.max, l.step));
  };

  const makePan = (i: 0 | 1) => {
    let startX = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        const l = live.current;
        startX = ((valRef.current[i] - l.min) / (l.max - l.min)) * trackRef.current;
      },
      onPanResponderMove: (_, g) => {
        const l = live.current;
        set(i, l.min + ((startX + g.dx) / trackRef.current) * (l.max - l.min));
      },
    });
  };
  const pans = useRef([makePan(0), makePan(1)]);

  const [a, b] = value;
  const thumb = (i: 0 | 1) => (
    <View
      key={i}
      {...pans.current[i]!.panHandlers}
      accessible
      role="slider"
      aria-label={i === 0 ? "Earliest start" : "Latest start"}
      accessibilityValue={{ min, max, now: value[i], text: format(value[i]) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => set(i, value[i] + (e.nativeEvent.actionName === "increment" ? step : -step))}
      style={{ position: "absolute", left: toX(value[i]) + THUMB / 2 - HIT / 2, top: 0, width: HIT, height: HIT, alignItems: "center", justifyContent: "center" }}
    >
      <View style={[{ width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: c.surface, borderWidth: 2.5, borderColor: c.primary }, shadow(theme, "md")]} />
    </View>
  );
  return (
    <View role="group" aria-label={label}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text variant="label" color="muted">{label}</Text>
        <View aria-live="polite"><Text variant="label">{format(a)} – {format(b)}</Text></View>
      </View>
      {histogram?.length ? (
        <View aria-hidden style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 48, paddingHorizontal: THUMB / 2, marginTop: 4 }}>
          {histogram.map((h, i) => {
            const t = min + ((i + 0.5) / histogram.length) * (max - min);
            return <View key={i} style={{ flex: 1, height: `${Math.max(6, h * 100)}%`, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: c.accent, opacity: t >= a && t <= b ? 1 : 0.35 }} />;
          })}
        </View>
      ) : null}
      <View style={{ height: HIT }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        <View style={{ position: "absolute", left: THUMB / 2, right: THUMB / 2, top: HIT / 2 - 3, height: 6, borderRadius: 3, backgroundColor: c["surface-2"] }}>
          <View style={{ position: "absolute", top: 0, bottom: 0, left: toX(a), width: toX(b) - toX(a), borderRadius: 3, backgroundColor: c.primary }} />
        </View>
        {thumb(0)}
        {thumb(1)}
      </View>
      <View aria-hidden style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text variant="caption" color="muted">{format(min)}</Text>
        <Text variant="caption" color="muted">{format(max)}</Text>
      </View>
    </View>
  );
}
