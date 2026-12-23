import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { ArtKind } from "../art/svg";
import { tokens } from "../tokens/generated";
import { fontFor, useTheme } from "../theme";
import { shadow } from "../lib/util";
import { useHaptics } from "../v2/haptics";
import { useReducedMotion } from "../v2/motion";
import { fade, spring } from "../v2/move";
import { Pressable } from "../v2/press";
import { voteOnRelease, voteSide } from "../v2/settle";
import { SCROLLS_PAGE } from "../v2/webTouch";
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

function VoteOption({ o, on, onPress }: { o: (typeof OPTIONS)[number]; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const reduced = useReducedMotion(theme.reduceMotion || undefined);
  const scale = useSharedValue(on ? 1.03 : 1);
  // A selected vote is one-shot joy: one small overshoot, never a loop.
  useEffect(() => {
    const to = on ? 1.03 : 1;
    if (scale.value !== to) scale.set(reduced ? to : spring(to, "pop"));
  }, [on, scale, reduced]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }), [scale]);
  const look = !on
    ? { bg: c["surface-2"], fg: c.text }
    : o.v === "in" ? { bg: c.accent, fg: c["on-accent"] }
    : o.v === "maybe" ? { bg: tokens.color.brand["glow-300"], fg: tokens.color.neutral.ink }
    : { bg: c.text, fg: c.bg };
  return (
    <Animated.View style={[{ flex: 1 }, grow]}>
      <Pressable role="radio" aria-checked={on} aria-label={o.label} onPress={onPress} haptic="selection" reduceMotion={theme.reduceMotion || undefined}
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

/**
 * Places whose swiped card is on its way off the screen. It already has its vote, so the round buttons under it
 * leave it alone.
 */
const flying = new Set<string>();

export function RoundVoteButtons({ onVote, placeName }: { onVote?: (v: Vote) => void; placeName: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const btn = (v: Vote, size: number, icon: IconName, weight: "bold" | "fill", bg: string, fg: string, label: string) => (
    <Pressable role="button" aria-label={label} onPress={() => { if (!flying.has(placeName)) onVote?.(v); }} haptic="selection" reduceMotion={theme.reduceMotion || undefined}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: v === "in" ? 0 : 1, borderColor: c.line }, shadow(theme, "lg")]}>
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
 * Top card of the Huddle swipe stack. Drag right for In, left for Pass. Let go past 30% and it flies off at the
 * finger's speed; `onVote` runs as soon as it is past the screen's edge, or when the card is taken down first. A new
 * touch catches it on the way. If the same card is still the one to vote on, it fades back in.
 * Screen readers get In, Maybe and Pass as actions on the card.
 */
export function SwipeCard({ name, meta, rating, art, artVariant, badge, reasons, onVote, stamp, width: fixed }: SwipeCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [w, setW] = useState(fixed ?? 320);
  const play = useHaptics();
  const reduced = useReducedMotion(theme.reduceMotion || undefined);
  const live = useRef({ onVote });
  live.current = { onVote };
  const x = useSharedValue(0);
  const seen = useSharedValue(1);
  const start = useSharedValue(0);
  const side = useSharedValue(0);
  const ended = useSharedValue(false);
  const [dragStamp, setStamp] = useState<"in" | "pass" | null>(null);
  const [votes, setVotes] = useState(0);
  const win = useWindowDimensions();
  /** How far the middle of the card goes before none of it is on the screen. */
  const edge = Math.min((Math.max(win.width, w) + w) / 2, w * 1.2);
  const going = useSharedValue(0);
  /** The vote of a card that is on its way and not yet sent. */
  const pending = useRef(0);
  const place = useRef(name);
  place.current = name;

  const cross = (s: number) => {
    setStamp(s > 0 ? "in" : s < 0 ? "pass" : null);
    if (s) play("medium");
  };
  /** The card has been taken down. */
  const gone = useRef(false);
  const leaving = (s: number) => {
    // Taken down between the release and this note of it: nothing is left to fly or to send it later.
    if (gone.current) { live.current.onVote?.(s > 0 ? "in" : "pass"); return; }
    pending.current = s;
    flying.add(place.current);
  };
  const caught = () => {
    pending.current = 0;
    flying.delete(place.current);
  };
  const send = () => {
    const s = pending.current;
    if (!s) return;
    caught();
    live.current.onVote?.(s > 0 ? "in" : "pass");
  };
  const flown = () => {
    if (!pending.current) return;
    setStamp(null);
    setVotes((n) => n + 1);
    send();
  };
  // Taken down on the way (the list, another screen): the swipe still counts.
  const last = useRef(send);
  last.current = send;
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; last.current(); };
  }, []);
  useAnimatedReaction(
    () => going.value !== 0 && Math.abs(x.value) >= edge,
    (gone) => { "worklet"; if (gone) { going.set(0); scheduleOnRN(flown); } },
    [going, x, edge],
  );
  // After the screen has drawn what comes next: back in the middle, faded in.
  useEffect(() => {
    if (!votes) return;
    x.set(0);
    side.set(0);
    seen.set(0);
    seen.set(fade(1));
  }, [votes, x, side, seen]);

  const release = (velocity: number) => {
    "worklet";
    const vote = voteOnRelease(x.value, velocity, w);
    if (vote) {
      const done = (finished?: boolean) => { "worklet"; if (finished) { going.set(0); scheduleOnRN(flown); } };
      scheduleOnRN(leaving, vote);
      going.set(vote);
      if (reduced) seen.set(fade(0, undefined, done));
      else x.set(spring(vote * w * 1.5, "smooth", velocity, done, true));
      return;
    }
    if (side.value !== 0) { side.set(0); scheduleOnRN(cross, 0); }
    seen.set(1);
    x.set(reduced ? 0 : spring(0, "smooth", velocity));
  };
  const pan = usePanGesture({
    ...SCROLLS_PAGE,
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onBegin: () => {
      "worklet";
      going.set(0);
      cancelAnimation(x);
      cancelAnimation(seen);
      seen.set(1);
      start.set(x.value);
      ended.set(false);
      scheduleOnRN(caught);
    },
    onUpdate: (e) => {
      "worklet";
      x.set(start.value + e.translationX);
      const now = voteSide(x.value, w);
      if (now !== side.value) { side.set(now); scheduleOnRN(cross, now); }
    },
    onDeactivate: (e) => {
      "worklet";
      ended.set(true);
      if (!e.canceled) { release(e.velocityX); return; }
      side.set(0);
      scheduleOnRN(cross, 0);
      x.set(reduced ? 0 : spring(0, "smooth"));
    },
    onFinalize: () => { "worklet"; if (!ended.value) release(0); },
  });
  // 1.5 degrees to the left at rest, and 5 more for each 100 points of drag.
  const follow = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateX: x.value }, { rotate: `${reduced ? -1.5 : -1.5 + Math.max(-15, Math.min(15, x.value / 20))}deg` }],
  }), [seen, x, reduced]);
  const shown = stamp ?? dragStamp;
  const tone = (t?: Reason["tone"]) => (t === "primary" ? c["primary-text"] : t === "warning" ? c.warning : c.success);
  return (
    <View style={{ width: fixed ?? "100%", aspectRatio: 353 / 500 }} onLayout={(e: LayoutChangeEvent) => !fixed && setW(e.nativeEvent.layout.width)}>
      <Card style={{ position: "absolute", top: 18, left: 18, right: 18, height: "92%", opacity: 0.5, transform: [{ rotate: "-4deg" }] }}>{null}</Card>
      <Card style={{ position: "absolute", top: 8, left: 8, right: 8, height: "96%", opacity: 0.8, transform: [{ rotate: "3deg" }] }}>{null}</Card>
      <GestureDetector gesture={pan} touchAction="pan-y">
      <Animated.View
        testID="swipe-card"
        accessible
        role="group"
        aria-label={[name, a11yText(badge), meta, ...reasons.map((r) => r.text)].filter(Boolean).join(". ")}
        accessibilityActions={[{ name: "in", label: "In" }, { name: "maybe", label: "Maybe" }, { name: "pass", label: "Pass" }]}
        onAccessibilityAction={(e) => { if (!pending.current) live.current.onVote?.(e.nativeEvent.actionName as Vote); }}
        style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, follow]}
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
      </GestureDetector>
    </View>
  );
}
