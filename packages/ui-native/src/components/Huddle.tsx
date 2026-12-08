import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Pressable, View, type LayoutChangeEvent } from "react-native";
import type { ArtKind } from "../art/svg";
import { tokens } from "../tokens/generated";
import { fontFor, useTheme } from "../theme";
import { shadow } from "../lib/util";
import { Illustration } from "./Art";
import { a11yText } from "../lib/a11yText";
import { Card } from "./Cards";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type Vote = "in" | "maybe" | "pass";

const OPTIONS: Array<{ v: Vote; label: string; icon: IconName }> = [
  { v: "in", label: "In", icon: "heart" },
  { v: "maybe", label: "Maybe", icon: "hand-palm" },
  { v: "pass", label: "Pass", icon: "x" },
];
const bounce = Easing.bezier(...(tokens.motion.easing.bounce as unknown as [number, number, number, number]));

function VoteOption({ o, on, onPress }: { o: (typeof OPTIONS)[number]; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const scale = useRef(new Animated.Value(on ? 1.03 : 1)).current;
  useEffect(() => {
    const to = on ? 1.03 : 1;
    if (theme.reduceMotion) scale.setValue(to);
    // A selected vote is a state change: 180 ms on the pop curve (one-shot joy), never a loop.
    else Animated.timing(scale, { toValue: to, duration: 180, easing: bounce, useNativeDriver: true }).start();
  }, [on, scale, theme.reduceMotion]);
  const look = !on
    ? { bg: c["surface-2"], fg: c.text }
    : o.v === "in" ? { bg: c.accent, fg: c["on-accent"] }
    : o.v === "maybe" ? { bg: tokens.color.brand["glow-300"], fg: tokens.color.neutral.ink }
    : { bg: c.text, fg: c.bg };
  return (
    <Animated.View style={{ flex: 1, transform: [{ scale }] }}>
      <Pressable role="radio" aria-checked={on} aria-label={o.label} onPress={onPress}
        style={{ minHeight: 44, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: look.bg }}>
        <Icon name={o.icon} size={18} weight={on && o.v === "in" ? "fill" : "regular"} color={look.fg} />
        <Text variant="label" color="inherit" style={[fontFor(theme, "body", 700), { color: look.fg }]}>{o.label}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** In (Flare, heart), Maybe (Glow, palm), Pass (ink), as a radio group. The chosen one bounces to 1.03. */
export function HuddleVote({ value, onChange, placeName }: { value: Vote | null; onChange?: (v: Vote) => void; placeName: string }) {
  return (
    <View role="radiogroup" aria-label={`Your vote for ${placeName}`} style={{ flexDirection: "row", gap: 8 }}>
      {OPTIONS.map((o) => <VoteOption key={o.v} o={o} on={value === o.v} onPress={() => onChange?.(o.v)} />)}
    </View>
  );
}

export function RoundVoteButtons({ onVote, placeName }: { onVote?: (v: Vote) => void; placeName: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const btn = (v: Vote, size: number, icon: IconName, weight: "bold" | "fill", bg: string, fg: string, label: string) => (
    <Pressable role="button" aria-label={label} onPress={() => onVote?.(v)}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: v === "in" ? 0 : 1, borderColor: c.line }, shadow(theme, "lg"), pressed && { transform: [{ scale: 0.95 }] }]}>
      <Icon name={icon} weight={weight} size={Math.round(size * 0.44)} color={fg} />
    </Pressable>
  );
  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 22 }}>
        {btn("pass", 64, "x", "bold", c.surface, c["text-2"], `Pass on ${placeName}`)}
        {btn("maybe", 56, "hand-palm", "bold", c.surface, c["glow-text"], `Maybe ${placeName}`)}
        {btn("in", 78, "heart", "fill", c.accent, c["on-accent"], `In for ${placeName}`)}
      </View>
      <View aria-hidden style={{ flexDirection: "row", gap: 34 }}>
        <Text variant="caption" color="muted">Pass</Text><Text variant="caption" color="muted">Maybe</Text><Text variant="caption" color="muted">In</Text>
      </View>
    </View>
  );
}

export type Reason = { icon: IconName; text: string; tone?: "success" | "primary" | "warning" };

export type SwipeCardProps = {
  name: string; meta: string; rating?: number; art: ArtKind; artVariant?: number; badge?: ReactNode; reasons: Reason[];
  onVote?: (v: Vote) => void;
  /** Force the IN / PASS stamp (gallery). */
  stamp?: "in" | "pass" | null;
  width?: number;
};

/**
 * Top card of the Huddle swipe stack. Drag right for In, left for Pass; past 30% it votes.
 * Screen readers get In, Maybe and Pass as actions on the card.
 */
export function SwipeCard({ name, meta, rating, art, artVariant, badge, reasons, onVote, stamp, width: fixed }: SwipeCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [w, setW] = useState(fixed ?? 320);
  // The pan handlers are built once; read the latest width and onVote through refs.
  const live = useRef({ w, onVote });
  live.current = { w, onVote };
  const x = useRef(new Animated.Value(0)).current;
  const [dragStamp, setStamp] = useState<"in" | "pass" | null>(null);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        x.setValue(g.dx);
        const t = live.current.w * 0.3;
        setStamp(g.dx > t ? "in" : g.dx < -t ? "pass" : null);
      },
      onPanResponderRelease: (_, g) => {
        const t = live.current.w * 0.3;
        const vote: Vote | null = g.dx > t ? "in" : g.dx < -t ? "pass" : null;
        setStamp(null);
        if (vote) live.current.onVote?.(vote);
        Animated.timing(x, { toValue: 0, duration: 240, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }).start();
      },
    }),
  ).current;
  const rotate = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ["-16.5deg", "-1.5deg", "13.5deg"] });
  const shown = stamp ?? dragStamp;
  const tone = (t?: Reason["tone"]) => (t === "primary" ? c["primary-text"] : t === "warning" ? c.warning : c.success);
  return (
    <View style={{ width: fixed ?? "100%", aspectRatio: 353 / 500 }} onLayout={(e: LayoutChangeEvent) => !fixed && setW(e.nativeEvent.layout.width)}>
      <Card style={{ position: "absolute", top: 18, left: 18, right: 18, height: "92%", opacity: 0.5, transform: [{ rotate: "-4deg" }] }}>{null}</Card>
      <Card style={{ position: "absolute", top: 8, left: 8, right: 8, height: "96%", opacity: 0.8, transform: [{ rotate: "3deg" }] }}>{null}</Card>
      <Animated.View
        {...pan.panHandlers}
        accessible
        role="group"
        aria-label={[name, a11yText(badge), meta, ...reasons.map((r) => r.text)].filter(Boolean).join(". ")}
        accessibilityActions={[{ name: "in", label: "In" }, { name: "maybe", label: "Maybe" }, { name: "pass", label: "Pass" }]}
        onAccessibilityAction={(e) => live.current.onVote?.(e.nativeEvent.actionName as Vote)}
        style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, transform: [{ translateX: x }, { rotate }] }]}
      >
        <Card style={[{ flex: 1 }, shadow(theme, "lg")]}>
          <Illustration kind={art} variant={artVariant} style={{ height: "60%" }} topLeft={badge} />
          {shown ? (
            <View aria-hidden style={{ position: "absolute", top: 52, [shown === "in" ? "left" : "right"]: 18, transform: [{ rotate: shown === "in" ? "-12deg" : "12deg" }], borderWidth: 3, borderColor: shown === "in" ? tokens.color.brand["flare-300"] : "#FFFFFF", borderRadius: 12, paddingVertical: 4, paddingHorizontal: 12, backgroundColor: "#1C1A2166" }}>
              <Text variant="title-2" color="inherit" heading={false} style={[fontFor(theme, "display", 800), { color: shown === "in" ? tokens.color.brand["flare-300"] : "#FFFFFF", fontSize: 24, lineHeight: 26 }]}>{shown === "in" ? "IN" : "PASS"}</Text>
            </View>
          ) : null}
          <View style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text variant="title-2">{name}</Text>
              {rating !== undefined ? (
                <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 4 }} aria-label={`${rating.toFixed(1)} stars`}>
                  <Icon name="star" weight="fill" size={16} color={c["glow-text"]} />
                  <Text variant="label">{rating.toFixed(1)}</Text>
                </View>
              ) : null}
            </View>
            <Text variant="caption" color="muted" style={{ marginTop: 2 }}>{meta}</Text>
            <View style={{ gap: 6, marginTop: 12 }}>
              {reasons.map((r) => (
                <View key={r.text} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <Icon name={r.icon} weight="fill" size={16} color={tone(r.tone)} />
                  <Text variant="caption" weight={500} style={{ fontSize: 13, lineHeight: 18, flex: 1 }}>{r.text}</Text>
                </View>
              ))}
            </View>
          </View>
        </Card>
      </Animated.View>
    </View>
  );
}
