// Play and rewards for React Native (decision 43): prototype v2's "Play and rewards" screens
// (streak, stamp-earned, challenges, crew-board, drop, reactions, feed-live, level) and the motions of motion.html.
// Colours come from the theme and tokens only. The flame is the one warm colour (warning-300 to error-300).
// Every part reads correctly with motion off: animations are decoration, and Reduce Motion swaps each for a fade.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing as RNEasing, Pressable, View, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useHaptics } from "./haptics";
import { tokens } from "./tokens";
import { elevation, useTheme } from "./theme";
import { AvatarStack, Avatar, Button, Icon, Photo, Skeleton, Tag, Text, type IconName } from "./base";
import { EmptyState, GroupedList } from "./structure";
import type { Person } from "./feed";
import {
  PLAY_COPY, REACTIONS, clamp01, countdownText, levelProgress, motionPlan, playsOnMount, popShape, reactionLine, sortBoard,
  type BoardRow, type Challenge, type PopShape, type CrewStreak, type Drop, type Easing, type FriendsOut, type LevelData, type Reaction, type ReactionKey,
  type StampEarnedData, type StampKind, type StreakWeek, LEVELS,
} from "./play";

const S = tokens.color.status;
const FLAME = S["warning-300"];
const G = tokens.space.gutter;
const R = tokens.radius;

const Busy = ({ label = "Loading", style, children }: { label?: string; style?: ViewStyle; children: ReactNode }) => (
  <View role="progressbar" aria-label={label} aria-busy style={[{ gap: 8 }, style]}>{children}</View>
);

/* ---------------- motion ---------------- */

/** The app's own Reduce motion switch (Me, Appearance). On, it stops motion everywhere; off, the phone decides. */
const ReduceMotionCtx = createContext(false);

export function ReduceMotionProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <ReduceMotionCtx.Provider value={on}>{children}</ReduceMotionCtx.Provider>;
}

/**
 * Reduce Motion: iOS "Reduce Motion", Android "Remove animations". `override` forces it (stories, tests). The app's
 * switch (`ReduceMotionProvider`) turns it on whatever the phone says. Starts as false and follows the system once it answers.
 */
export function useReducedMotion(override?: boolean): boolean {
  const app = useContext(ReduceMotionCtx);
  const [system, setSystem] = useState(false);
  useEffect(() => {
    if (override !== undefined) return undefined;
    let live = true;
    try {
      AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (live) setSystem(!!v); }).catch(() => undefined);
    } catch {
      // Not available (tests, some web builds): motion stays on.
    }
    const sub = (() => {
      try {
        return AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => setSystem(!!v));
      } catch {
        return undefined;
      }
    })();
    return () => { live = false; sub?.remove?.(); };
  }, [override]);
  return override ?? (app || system);
}

const EASE: Record<Easing, (t: number) => number> = {
  standard: RNEasing.bezier(...(tokens.motion.easing.standard as unknown as [number, number, number, number])),
  enter: RNEasing.bezier(...(tokens.motion.easing.enter as unknown as [number, number, number, number])),
  exit: RNEasing.bezier(...(tokens.motion.easing.exit as unknown as [number, number, number, number])),
  bounce: RNEasing.bezier(...(tokens.motion.easing.bounce as unknown as [number, number, number, number])),
  linear: RNEasing.linear,
};

/**
 * Plays one of the 14 motions on its child (rule 10). It plays when `trigger` changes, and a Stamp also on mount
 * (it is shown on the next app open). The shape comes from `popShape`: a reaction goes 1 to 1.2 to 1, a vote
 * 1 to 1.12 to 1, a Stamp lands 1.12 to 1 with a fade, the flame grows 0.92 to 1, a count rolls, the rest rise.
 * Reduce Motion: a fade of the spec's length, no movement.
 */
export function Pop({ motionId, trigger, reduceMotion, style, shape: shapeProp, children }: { motionId: string; trigger: unknown; reduceMotion?: boolean; style?: ViewStyle; shape?: PopShape; children: ReactNode }) {
  const reduced = useReducedMotion(reduceMotion);
  const shape = shapeProp ?? popShape(motionId);
  const onMount = playsOnMount(motionId);
  const v = useRef(new Animated.Value(onMount ? 0 : 1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (!onMount) return undefined;
    }
    const plan = motionPlan(motionId, reduced);
    v.setValue(0);
    const springy = !plan.fadeOnly && (shape.kind === "pop" || shape.kind === "land" || shape.kind === "grow");
    const anim = springy
      ? Animated.spring(v, { toValue: 1, ...tokens.motion.spring.pop, useNativeDriver: true })
      : Animated.timing(v, { toValue: 1, duration: shape.kind === "roll" && !plan.fadeOnly ? 180 : plan.duration, easing: EASE[plan.easing], useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [trigger, motionId, reduced, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const lerp = (out: number[], inp: number[] = [0, 1]) => v.interpolate({ inputRange: inp, outputRange: out });
  let opacity: Animated.AnimatedInterpolation<number> | Animated.Value | number = 1;
  let transform: ViewStyle["transform"] = [];
  if (reduced) opacity = v;
  else if (shape.kind === "pop") transform = [{ scale: lerp([1, shape.peak, 1], [0, 0.5, 1]) }];
  else if (shape.kind === "grow") transform = [{ scale: lerp([shape.from, 1]) }];
  else if (shape.kind === "land") { opacity = v; transform = [{ scale: lerp([shape.from, 1]) }]; }
  else { opacity = v; transform = [{ translateY: lerp([shape.kind === "roll" ? 6 : 8, 0]) }]; }
  return <Animated.View style={[style, { opacity, transform }]}>{children}</Animated.View>;
}

/* ---------------- small parts ---------------- */

export type ProgressRingProps = { value: number; size?: number; stroke?: number; color?: string; track?: string; label: string; children?: ReactNode };

/** Progress ring (XP, challenges, the level). `label` is spoken: "1 of 3 rooftops". */
export function ProgressRing({ value, size = 56, stroke = 6, color, track, label, children }: ProgressRingProps) {
  const c = useTheme().colors;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const f = clamp01(value);
  return (
    <View role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", top: 0, left: 0 }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c["fill-2"]} strokeWidth={stroke} fill="none" />
        {f > 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color ?? c.primary} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${len.toFixed(1)}`} strokeDashoffset={(len * (1 - f)).toFixed(1)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </Svg>
      <View aria-hidden style={{ alignItems: "center" }}>{children}</View>
    </View>
  );
}

/** The streak flame, the one warm icon in the app. Muted when the streak is paused or not started. */
export function Flame({ size = 20, muted }: { size?: number; muted?: boolean }) {
  const c = useTheme().colors;
  return <Icon name="fire" size={size} fill={!muted} color={muted ? c["text-muted"] : FLAME} />;
}

export function XPChip({ children, glass }: { children: string; glass?: boolean }) {
  const c = useTheme().colors;
  const fg = glass ? c["on-photo"] : c["primary-text"];
  return (
    <View aria-label={children.replace(/^\+/, "plus ")} style={{ flexDirection: "row", alignItems: "center", gap: 3, height: 24, paddingHorizontal: 9, borderRadius: R.pill, backgroundColor: glass ? c["photo-glass"] : c["primary-soft"], alignSelf: "flex-start" }}>
      <Text variant="caption" color="inherit" weight={700} style={{ color: fg }}>{children}</Text>
    </View>
  );
}

/** A round Stamp: earned (prim), earned dark (ink) or still to earn (lock). */
export function StampBadge({ icon, size = 56, kind = "prim", label }: { icon: IconName; size?: number; kind?: StampKind; label?: string }) {
  const c = useTheme().colors;
  const bg = kind === "prim" ? c.primary : kind === "ink" ? c.text : c.fill;
  const fg = kind === "prim" ? c["on-primary"] : kind === "ink" ? c.bg : c["text-muted"];
  return (
    <View role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <View aria-hidden style={{ position: "absolute", top: size * 0.07, left: size * 0.07, right: size * 0.07, bottom: size * 0.07, borderRadius: size, borderWidth: 1.5, borderStyle: "dotted", borderColor: fg, opacity: 0.55 }} />
      <Icon name={icon} size={Math.round(size * 0.42)} fill color={fg} />
    </View>
  );
}

/** A thin progress bar (challenges, streak steps). */
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const c = useTheme().colors;
  const f = clamp01(value);
  return (
    <View role="progressbar" aria-label={label ?? `${Math.round(f * 100)}%`} aria-valuenow={Math.round(f * 100)} aria-valuemin={0} aria-valuemax={100}
      style={{ height: 6, borderRadius: 3, backgroundColor: c["fill-2"], overflow: "hidden" }}>
      <View style={{ width: `${Math.max(2, f * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.primary }} />
    </View>
  );
}

/** Weeks of a crew streak: flame for a week that counted, a dot for a missed week, a ring for this week. */
export function WeekDots({ weeks }: { weeks: StreakWeek[] }) {
  const c = useTheme().colors;
  const counted = weeks.filter((w) => w.state === "done").length;
  return (
    <View role="img" aria-label={`${counted} of the last ${weeks.length} weeks counted`} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16, paddingTop: 14, borderTopWidth: 0.5, borderTopColor: c.hair }}>
      {weeks.map((w, i) => (
        <View key={`${w.label}-${i}`} aria-hidden style={{ alignItems: "center", gap: 5 }}>
          <View style={{
            width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center",
            backgroundColor: w.state === "done" ? FLAME : w.state === "now" ? "transparent" : c.fill,
            borderWidth: w.state === "now" ? 2 : 0, borderColor: c.primary,
          }}>
            {w.state === "done" ? <Icon name="fire" size={16} fill color={tokens.color.neutral["grey-950"]} />
              : w.state === "now" ? <Icon name="hourglass-medium" size={15} color={c["primary-text"]} />
              : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c["fill-2"] }} />}
          </View>
          <Text variant="caption" color={w.state === "now" ? "primary-text" : "text-muted"} weight={w.state === "now" ? 700 : undefined} style={{ fontSize: 10, lineHeight: 12 }}>{w.label}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Confetti is retired (Nilay, 4 Dec: no confetti; design fix spec rule 10). Kept as a no-op so screens that
 * still place it keep compiling; the celebration is the tick and the title, once.
 */
export function Confetti(_props: { count?: number; seed?: number; height?: number; reduceMotion?: boolean }) {
  return null;
}

const Card = ({ children, style, soft }: { children: ReactNode; style?: ViewStyle; soft?: boolean }) => {
  const theme = useTheme();
  return <View style={[{ backgroundColor: soft ? theme.colors["primary-soft"] : theme.colors.card, borderRadius: R.lg, padding: 14, marginHorizontal: G }, soft ? null : elevation(theme, "md"), style]}>{children}</View>;
};

/* ---------------- crew streak (streak) ---------------- */

export type StreakCardProps = { streak: CrewStreak | null; loading?: boolean; reduceMotion?: boolean; onPlan?: () => void };

/** The crew streak hero: the count, the flame, who's in it, the best streak and the weeks. */
export function StreakCard({ streak, loading, reduceMotion, onPlan }: StreakCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const box: ViewStyle = { backgroundColor: theme.name === "dark" ? c["surface-2"] : c.surface, borderRadius: R.xl, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 14, marginHorizontal: G };
  if (loading) {
    return <Busy label="Loading the streak" style={box}><Skeleton width={140} height={14} radius={7} /><Skeleton width={180} height={56} /><Skeleton height={44} /></Busy>;
  }
  if (!streak || streak.count === 0) {
    return (
      <View style={[box, elevation(theme, "md")]}>
        <EmptyState compact icon="fire" title={streak ? `${streak.crew}: no streak yet` : "No streak yet"} body={PLAY_COPY.streakEmpty} action={onPlan ? "Start a plan" : undefined} onAction={onPlan} />
      </View>
    );
  }
  const paused = !!streak.paused;
  return (
    <View style={[box, elevation(theme, "md")]} role="group" aria-label={`${streak.crew} streak: ${streak.count} ${streak.unit} in a row${paused ? ", paused" : ""}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <View>
          <Text variant="footnote" color="text-muted">{streak.crew} · {paused ? "paused" : "streak"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
            <Pop motionId="streak-grow" shape={{ kind: "roll" }} trigger={streak.count} reduceMotion={reduceMotion}>
              <Text variant="display" style={{ fontSize: 56, lineHeight: 56 }}>{streak.count}</Text>
            </Pop>
            <Text variant="title-3" heading={false}>{streak.unit}{"\n"}in a row</Text>
          </View>
        </View>
        <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", backgroundColor: paused ? c.fill : `${FLAME}2E` }}>
          <Pop motionId="streak-grow" trigger={streak.count} reduceMotion={reduceMotion}><Flame size={64} muted={paused} /></Pop>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        <AvatarStack people={streak.people} size={26} />
        <Text variant="footnote" color="text-2" style={{ flex: 1 }}>
          {paused ? `Paused by ${streak.paused!.by} till ${streak.paused!.until}` : `${streak.people.length} in the crew${streak.best ? ` · best streak ${streak.best.count} ${streak.unit} (${streak.best.when})` : ""}`}
        </Text>
      </View>
      <WeekDots weeks={streak.weeks} />
    </View>
  );
}

/* ---------------- Stamp earned (full-screen moment) ---------------- */

export type StampEarnedProps = {
  stamp: StampEarnedData | null;
  loading?: boolean;
  reduceMotion?: boolean;
  /** Earned Stamps of all, for "See all Stamps · 7 of 24". */
  total?: { earned: number; of: number };
  onShare?: () => void;
  onSeeAll?: () => void;
};

export function StampEarned({ stamp, loading, reduceMotion, total, onShare, onSeeAll }: StampEarnedProps) {
  const c = useTheme().colors;
  const play = useHaptics();
  useEffect(() => { if (stamp && !loading) play("success"); }, [stamp?.name, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading) {
    return <Busy label="Loading your Stamp" style={{ alignItems: "center", paddingVertical: 40 }}><Skeleton width={132} height={132} radius={66} /><Skeleton width={200} height={28} radius={8} /><Skeleton width={260} height={14} radius={7} /></Busy>;
  }
  if (!stamp) {
    return <EmptyState icon="seal-check" title="No new Stamps" body={PLAY_COPY.stampRule} action={onSeeAll ? "See your Stamps" : undefined} onAction={onSeeAll} />;
  }
  return (
    <View>
      <Confetti seed={11} reduceMotion={reduceMotion} />
      <View style={{ alignItems: "center", paddingTop: 24 }}>
        <Pop motionId="stamp-earned" trigger={stamp.name} reduceMotion={reduceMotion}>
          <View style={{ width: 190, height: 170, alignItems: "center", justifyContent: "center" }}>
            <View aria-hidden style={{ position: "absolute", width: 170, height: 170, borderRadius: 85, borderWidth: 1.5, borderStyle: "dashed", borderColor: `${c.primary}59` }} />
            <StampBadge icon={stamp.icon} size={132} label={`${stamp.name} Stamp`} />
          </View>
        </Pop>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 18 }}>
          <Tag kind="new">New Stamp</Tag>
          <XPChip>{stamp.xp}</XPChip>
        </View>
        <Text variant="display" style={{ marginTop: 8, textAlign: "center" }}>{stamp.name}</Text>
        <Text variant="body" color="text-2" style={{ marginTop: 4, maxWidth: 300, textAlign: "center" }}>{stamp.detail}</Text>
      </View>
      {stamp.places.length ? (
        <View role="list" aria-label="Places that earned it" style={{ flexDirection: "row", gap: 10, marginTop: 18, paddingHorizontal: G }}>
          {stamp.places.map((p) => (
            <View key={p.title} role="listitem" style={{ flex: 1 }}>
              <Photo uri={p.photo} height={78} radius={R.md}>
                <View aria-hidden style={{ position: "absolute", right: 6, top: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: c.success, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="check" size={12} color={tokens.color.neutral.white} />
                </View>
              </Photo>
              <Text variant="footnote" weight={600} lines={1} style={{ marginTop: 6 }}>{p.title}</Text>
              <Text variant="caption" color="text-muted" lines={1}>{p.when} · {p.how}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ marginTop: 14 }}>
        <GroupedList inset={16}>
          {stamp.next ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text variant="body-lg" weight={600}>{stamp.next.name}</Text>
                <Text variant="footnote" color="text-muted">{stamp.next.done} of {stamp.next.of} {stamp.next.unit}</Text>
                <ProgressBar value={stamp.next.done / stamp.next.of} label={`${stamp.next.done} of ${stamp.next.of} ${stamp.next.unit}`} />
              </View>
              <StampBadge icon={stamp.next.icon} size={40} kind="lock" />
            </View>
          ) : null}
          {stamp.others?.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
              <AvatarStack people={stamp.others} size={22} />
              <Text variant="footnote" color="text-2" style={{ flex: 1 }}>{namesLine(stamp.others)} {stamp.others.length === 1 ? "has" : "have"} this Stamp too</Text>
            </View>
          ) : null}
        </GroupedList>
      </View>
      <Text variant="footnote" color="text-muted" style={{ marginTop: 12, paddingHorizontal: G, textAlign: "center" }}>{PLAY_COPY.stampRule}</Text>
      <View style={{ gap: 4, marginTop: 16, paddingHorizontal: G }}>
        {onShare ? <Button full icon="export" onPress={onShare}>Share your Stamp</Button> : null}
        {onSeeAll ? <Button full kind="plain" onPress={onSeeAll}>{total ? `See all Stamps · ${total.earned} of ${total.of}` : "See all Stamps"}</Button> : null}
      </View>
    </View>
  );
}

function namesLine(people: Person[]): string {
  const n = people.map((p) => p.name);
  return n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

/* ---------------- challenges ---------------- */

export type ChallengeCardProps = { challenge: Challenge | null; loading?: boolean; onPress?: () => void };

/** The month's big challenge as a photo card: progress ring, reward and who joined. */
export function ChallengeCard({ challenge, loading, onPress }: ChallengeCardProps) {
  const c = useTheme().colors;
  if (loading) return <Busy label="Loading the challenge" style={{ marginHorizontal: G }}><Skeleton height={236} radius={R.xl} /></Busy>;
  if (!challenge) return null;
  const ch = challenge;
  const onPhoto = !!ch.photo;
  const fg = onPhoto ? "on-photo" : "text";
  const fg2 = onPhoto ? "on-photo-2" : "text-muted";
  return (
    <Pressable role="button" aria-label={`${ch.title}. ${ch.done} of ${ch.of} done. Reward: ${ch.reward.label}`} onPress={onPress} style={{ marginHorizontal: G }}>
      <Photo uri={ch.photo} height={236} radius={R.xl} scrim quiet>
        <View style={{ position: "absolute", top: 12, left: 12 }}><Tag kind="glass">This month's big one</Tag></View>
        {ch.xp ? <View style={{ position: "absolute", top: 12, right: 12 }}><XPChip glass>{ch.xp}</XPChip></View> : null}
        <View style={{ position: "absolute", left: 16, right: 16, bottom: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text variant="title-2" color={fg}>{ch.title}</Text>
              <Text variant="footnote" color={fg2}>{ch.sub} · {ch.done} of {ch.of} done</Text>
            </View>
            <ProgressRing value={ch.done / ch.of} size={58} label={`${ch.done} of ${ch.of}`} color={onPhoto ? c["on-photo"] : c.primary} track={onPhoto ? "#FFFFFF40" : undefined}>
              <Text variant="label" color={fg}>{ch.done}/{ch.of}</Text>
            </ProgressRing>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
            <AvatarStack people={ch.friends} size={22} ring="transparent" />
            <Text variant="footnote" color={fg2} style={{ flex: 1 }} lines={2}>{ch.joined} · reward: {ch.reward.label}</Text>
          </View>
        </View>
      </Photo>
    </Pressable>
  );
}

export type ChallengeListProps = { challenges: Challenge[]; done?: Challenge[]; loading?: boolean; onPress?: (id: string) => void };

/** "Yours this month" and "Done" as grouped rows with a photo, progress bar, reward and who joined. */
export function ChallengeList({ challenges, done = [], loading, onPress }: ChallengeListProps) {
  const c = useTheme().colors;
  if (loading) {
    return <Busy label="Loading challenges" style={{ marginHorizontal: G }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={84} />)}</Busy>;
  }
  if (!challenges.length && !done.length) return <EmptyState compact icon="flag-banner" title="Challenges" body={PLAY_COPY.challengesEmpty} />;
  return (
    <View style={{ gap: 8 }}>
      {challenges.length ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: G + 16, textTransform: "uppercase" }}>Yours this month</Text> : null}
      {challenges.length ? (
        <GroupedList inset={80}>
          {challenges.map((ch) => (
            <Pressable key={ch.id} role="button" aria-label={`${ch.title}. ${ch.done} of ${ch.of}. Reward: ${ch.reward.label}`} onPress={() => onPress?.(ch.id)} style={{ flexDirection: "row", gap: 12, padding: 14, alignItems: "flex-start" }}>
              <Photo uri={ch.photo} width={52} height={52} radius={R.md} quiet>
                <View aria-hidden style={{ position: "absolute", right: 0, bottom: 0, width: 22, height: 22, borderTopLeftRadius: 7, borderBottomRightRadius: 12, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={ch.icon} size={13} fill color={c["on-primary"]} />
                </View>
              </Photo>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text variant="body-lg" weight={600} lines={1} style={{ flexShrink: 1 }}>{ch.title}</Text>
                  <Text variant="footnote" color="text-muted" lines={1} style={{ flexShrink: 0 }}>{ch.done} of {ch.of}</Text>
                </View>
                <Text variant="footnote" color="text-muted" lines={1}>{ch.sub}</Text>
                <ProgressBar value={ch.done / ch.of} label={`${ch.title}: ${ch.done} of ${ch.of}`} />
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Icon name={ch.reward.icon} size={14} fill color={c["accent-text"]} />
                    <Text variant="caption" color="accent-text" weight={600}>{ch.reward.label}</Text>
                  </View>
                  <Text variant="caption" color="text-muted">{ch.joined}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </GroupedList>
      ) : null}
      {done.length ? <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: G + 16, marginTop: 16, textTransform: "uppercase" }}>Done</Text> : null}
      {done.length ? (
        <GroupedList inset={16}>
          {done.map((ch) => (
            <View key={ch.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
              <View style={{ flex: 1 }}>
                <Text variant="body-lg"><Text variant="body-lg" weight={600}>{ch.title}</Text> · {ch.sub}</Text>
                <Text variant="footnote" color="text-muted">{ch.done} of {ch.of}{ch.earned ? ` · earned ${ch.earned}` : ""}</Text>
              </View>
              <StampBadge icon={ch.reward.icon} size={36} label={ch.reward.label} />
            </View>
          ))}
        </GroupedList>
      ) : null}
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: G, marginTop: 6 }}>{PLAY_COPY.challengeRule}</Text>
    </View>
  );
}

/* ---------------- crew board ---------------- */

export type CrewBoardProps = { rows: BoardRow[]; loading?: boolean; reduceMotion?: boolean };

const moveText = (n: number) => (n > 0 ? `up ${n}` : n < 0 ? `down ${-n}` : "no change");

/** The crew's month: a podium of the top 3, then everyone. No shame: a drop is grey, never red, and nobody is called last. */
export function CrewBoard({ rows, loading, reduceMotion }: CrewBoardProps) {
  const theme = useTheme();
  const c = theme.colors;
  if (loading) {
    return <Busy label="Loading the crew board" style={{ marginHorizontal: G }}><Skeleton height={150} /><Skeleton height={60} /><Skeleton height={60} /></Busy>;
  }
  const sorted = sortBoard(rows);
  if (!sorted.length || sorted.every((r) => r.xp === 0)) return <EmptyState compact icon="crown-simple" title="Crew board" body={PLAY_COPY.boardEmpty} />;
  const top = sorted.slice(0, 3);
  const podium = top.length === 3 ? [top[1]!, top[0]!, top[2]!] : top;
  const name = (r: BoardRow) => (r.me ? "You" : r.person.name);
  return (
    <View>
      <View role="list" aria-label="Top of the board" style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: G }}>
        {podium.map((r) => {
          const place = sorted.indexOf(r) + 1;
          const first = place === 1;
          return (
            <View key={r.person.name} role="listitem" aria-label={`${place}. ${name(r)}, ${r.xp} XP`} style={{ flex: first ? 1.15 : 1, alignItems: "center" }}>
              {first ? <Icon name="crown-simple" size={26} fill color={FLAME} /> : null}
              <View>
                <Avatar person={r.person} size={first ? 72 : 56} ring={first ? FLAME : place === 2 ? c.primary : c["fill-2"]} />
                <View aria-hidden style={{ position: "absolute", bottom: -6, alignSelf: "center", minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: first ? FLAME : c.text }}>
                  <Text variant="caption" color="inherit" weight={700} style={{ color: first ? tokens.color.neutral["grey-950"] : c.bg }}>{place}</Text>
                </View>
              </View>
              <Text variant="footnote" weight={600} style={{ marginTop: 8 }}>{name(r)}</Text>
              <Text variant="caption" color="text-muted">{r.xp} XP</Text>
              <View aria-hidden style={{ alignSelf: "stretch", marginTop: 8, height: first ? 58 : place === 2 ? 40 : 26, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: first ? `${FLAME}2E` : theme.name === "dark" ? c["surface-2"] : c.surface }} />
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: 16 }}>
        <GroupedList inset={86}>
          {sorted.map((r, i) => (
            <Pop key={r.person.name} motionId="rank-up" trigger={i} reduceMotion={reduceMotion}>
              <View aria-label={`${i + 1}. ${name(r)}, ${r.xp} XP, ${moveText(r.move)}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: r.me ? c["primary-soft"] : "transparent" }}>
                <Text variant="body" weight={700} color={r.me ? "primary-text" : "text-muted"} style={{ width: 18, textAlign: "center" }}>{i + 1}</Text>
                <Avatar person={r.person} size={40} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text variant="body-lg" weight={r.me ? 600 : undefined}>{name(r)}</Text>
                    {r.streak ? <><Flame size={14} /><Text variant="caption" color="text-muted">{r.streak}</Text></> : null}
                  </View>
                  <Text variant="footnote" color="text-muted" lines={1}>{r.sub}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text variant="headline">{r.xp}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 1, opacity: r.move === 0 ? 0.6 : 1 }}>
                    <Icon name={r.move > 0 ? "caret-up" : r.move < 0 ? "caret-down" : "minus"} size={11} fill={r.move !== 0} color={r.move > 0 ? c.success : c["text-muted"]} />
                    {r.move ? <Text variant="caption" weight={700} color="inherit" style={{ color: r.move > 0 ? c.success : c["text-muted"] }}>{Math.abs(r.move)}</Text> : null}
                  </View>
                </View>
              </View>
            </Pop>
          ))}
        </GroupedList>
      </View>
      <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: G, marginTop: 14 }}>{PLAY_COPY.boardRule}</Text>
    </View>
  );
}

/* ---------------- Tonight's drop ---------------- */

/** The wrapped present (before 5pm): Cobalt with a Jacaranda ribbon. */
export function WrappedDrop({ width = 76, height = 92, label = "5pm" }: { width?: number; height?: number; label?: string }) {
  const c = useTheme().colors;
  const white = tokens.color.neutral.white;
  return (
    <View aria-hidden style={{ width, height, borderRadius: 14, backgroundColor: c.primary, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      <View style={{ position: "absolute", top: 0, bottom: 0, left: "44%", width: "12%", backgroundColor: c.accent }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: "42%", height: "10%", backgroundColor: c.accent }} />
      <Icon name="gift" size={Math.min(22, width / 3)} fill color={white} />
      {label ? <Text variant="label" color="inherit" weight={700} style={{ position: "absolute", bottom: 8, color: white, fontFamily: undefined }}>{label}</Text> : null}
    </View>
  );
}

export type DropCardProps = {
  drop: Drop | null;
  loading?: boolean;
  /** Inline on Today (compact), or the drop screen (full). */
  variant?: "inline" | "full";
  reduceMotion?: boolean;
  onUnwrap?: () => void;
  onAddToPlan?: () => void;
  onSend?: () => void;
  onNotForMe?: () => void;
};

/** Tonight's drop: wrapped with a real countdown before 5pm, then one surprise pick with why Tilly picked it. */
export function DropCard({ drop, loading, variant = "inline", reduceMotion, onUnwrap, onAddToPlan, onSend, onNotForMe }: DropCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  if (loading) return <Busy label="Loading tonight's drop" style={{ marginHorizontal: G }}><Skeleton height={variant === "full" ? 320 : 120} radius={R.xl} /></Busy>;
  if (!drop) return <Card><EmptyState compact icon="gift" title="Tonight's drop" body={PLAY_COPY.dropEmpty} /></Card>;
  if (drop.state === "wrapped" || !drop.pick) {
    return (
      <Card style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <WrappedDrop />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="gift" size={13} fill color={c["primary-text"]} /><Text variant="footnote" color="primary-text" weight={600}>Tonight's drop</Text></View>
          <Text variant="headline" style={{ marginTop: 2 }}>A surprise pick, just for you</Text>
          <Text variant="footnote" color="text-muted">{drop.when}{drop.streak ? ` · you've opened ${drop.streak} in a row` : ""}</Text>
          {drop.countdown ? (
            <Text variant="title-3" heading={false} aria-label={`Opens in ${drop.countdown[0]} hours ${drop.countdown[1]} minutes`} style={{ marginTop: 8, fontVariant: ["tabular-nums"] }}>{countdownText(drop.countdown)}</Text>
          ) : onUnwrap ? (
            <View style={{ marginTop: 8 }}><Button size="sm" onPress={() => { play("medium"); onUnwrap(); }}>Unwrap</Button></View>
          ) : null}
        </View>
      </Card>
    );
  }
  const p = drop.pick;
  return (
    <Pop motionId="drop-reveal" trigger={drop.state} reduceMotion={reduceMotion} style={{ marginHorizontal: G }}>
      <View style={[{ borderRadius: R.xl, overflow: "hidden", backgroundColor: theme.name === "dark" ? tokens.color.neutral["grey-800"] : c.surface }, elevation(theme, "lg")]}>
        <Photo uri={p.photo} height={variant === "full" ? 220 : 176} radius={0} scrim quiet>
          <View style={{ position: "absolute", top: 12, left: 12 }}><Tag kind="glass">Picked for you</Tag></View>
          <View style={{ position: "absolute", left: 16, right: 16, bottom: 14 }}>
            <Text variant="title-2" color={p.photo ? "on-photo" : "text"}>{p.title}</Text>
            <Text variant="footnote" color={p.photo ? "on-photo-2" : "text-muted"}>{p.meta}</Text>
          </View>
        </Photo>
        <View style={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}><Icon name="sparkle" size={13} fill color={c["on-accent"]} /></View>
            <Text variant="body" color="text-2" style={{ flex: 1 }}>{p.why}</Text>
          </View>
          {p.facts.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{p.facts.map((f) => <Tag key={f}>{f}</Tag>)}</View> : null}
          {p.going ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><AvatarStack people={p.going.people} size={22} /><Text variant="footnote" color="text-2" style={{ flex: 1 }}>{p.going.label}</Text></View> : null}
          {variant === "full" ? (
            <View style={{ gap: 6 }}>
              {onAddToPlan ? <Button full onPress={onAddToPlan}>Add to a plan</Button> : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {onSend ? <Button kind="tinted" icon="paper-plane-tilt" onPress={onSend}>Send to crew</Button> : null}
                {onNotForMe ? <Button kind="tinted" icon="x" onPress={onNotForMe}>Not for me</Button> : null}
              </View>
              <Text variant="footnote" color="text-muted">{PLAY_COPY.dropRule}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pop>
  );
}

/** Drop streak badge ("6 days"). */
export function DropStreak({ days }: { days: number }) {
  const c = useTheme().colors;
  return (
    <View aria-label={`Drop opened ${days} days in a row`} style={{ alignItems: "center", paddingVertical: 8, paddingHorizontal: 12, borderRadius: R.lg, backgroundColor: c["accent-soft"] }}>
      <Icon name="gift" size={18} fill color={c["accent-text"]} />
      <Text variant="title-3" heading={false} color="accent-text">{days}</Text>
      <Text variant="caption" color="accent-text" weight={600} style={{ fontSize: 10, lineHeight: 12 }}>days</Text>
    </View>
  );
}

/* ---------------- reactions ---------------- */

export type ReactionBarProps = {
  reactions: Reaction[];
  onToggle?: (key: ReactionKey, on: boolean) => void;
  /** Extra "Want to go" pill (Take cards on Today). */
  onWantToGo?: () => void;
  size?: "md" | "sm";
  loading?: boolean;
  reduceMotion?: boolean;
};

/** Yummy, Helpful, Found it. A tap fills the icon, pops it and ticks the count (light haptic). Real counts only. */
export function ReactionBar({ reactions, onToggle, onWantToGo, size = "md", loading, reduceMotion }: ReactionBarProps) {
  const c = useTheme().colors;
  const play = useHaptics();
  const [state, setState] = useState(reactions);
  const [burst, setBurst] = useState<{ key: ReactionKey; n: number } | null>(null);
  // New counts from the server replace the local ones (the "adjust state on prop change" pattern, no effect).
  const [seen, setSeen] = useState(reactions);
  if (seen !== reactions) {
    setSeen(reactions);
    setState(reactions);
  }
  const h = size === "sm" ? 30 : 36;
  if (loading) return <Busy label="Loading reactions" style={{ flexDirection: "row" }}>{[72, 84, 84].map((w, i) => <Skeleton key={i} width={w} height={h} radius={h / 2} />)}</Busy>;
  return (
    <View role="group" aria-label="Reactions" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {REACTIONS.map((def) => {
        const r = state.find((x) => x.key === def.key) ?? { key: def.key, count: 0 };
        const on = !!r.on;
        const fg = on ? c["primary-text"] : c["text-2"];
        return (
          <Pressable key={def.key} role="button" aria-pressed={on} aria-label={`${def.label}, ${r.count}`}
            onPress={() => {
              const next = !on;
              play("light");
              setState((s) => {
                const has = s.some((x) => x.key === def.key);
                const upd = { key: def.key, on: next, count: Math.max(0, r.count + (next ? 1 : -1)) };
                return has ? s.map((x) => (x.key === def.key ? upd : x)) : [...s, upd];
              });
              if (next) setBurst((b) => ({ key: def.key, n: (b?.n ?? 0) + 1 }));
              onToggle?.(def.key, next);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 5, height: h, paddingHorizontal: size === "sm" ? 10 : 12, borderRadius: R.pill, backgroundColor: on ? c["primary-soft"] : c.fill }}>
            <Pop motionId="reaction-burst" trigger={burst?.key === def.key ? burst.n : 0} reduceMotion={reduceMotion}>
              <Icon name={def.icon} size={size === "sm" ? 16 : 18} fill={on} color={fg} />
            </Pop>
            <Text variant={size === "sm" ? "footnote" : "body"} weight={600} color="inherit" style={{ color: fg }}>{def.label}</Text>
            {r.count > 0 ? <Pop motionId="count-tick" trigger={r.count} reduceMotion={reduceMotion}><Text variant={size === "sm" ? "footnote" : "body"} weight={700} color="inherit" style={{ color: on ? c["primary-text"] : c.text, fontVariant: ["tabular-nums"] }}>{r.count}</Text></Pop> : null}
          </Pressable>
        );
      })}
      {onWantToGo ? (
        <Pressable role="button" aria-label="Want to go" onPress={onWantToGo} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: h, paddingHorizontal: 10, borderRadius: R.pill, backgroundColor: c.fill }}>
          <Icon name="bookmark-simple" size={16} color={c["text-2"]} /><Text variant="footnote" weight={600} color="text-2">Want to go</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Wanjiru and 11 others found this yummy", with faces. Nothing when there are no reactions. */
export function ReactionSummary({ people, count, kind = "yummy" }: { people: Person[]; count: number; kind?: ReactionKey }) {
  if (count <= 0) return <Text variant="footnote" color="text-muted">{PLAY_COPY.reactionsEmpty}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {people.length ? <AvatarStack people={people} size={24} /> : null}
      <Text variant="footnote" color="text-2" style={{ flex: 1 }}>{reactionLine(people[0]?.name, count, kind)}</Text>
    </View>
  );
}

/* ---------------- live feed parts (feed-live) ---------------- */

/** "3 new from friends": floats over the feed; the feed never moves under your thumb. Nothing at 0. */
export function NewFromFriendsPill({ count, people = [], onPress, reduceMotion }: { count: number; people?: Person[]; onPress?: () => void; reduceMotion?: boolean }) {
  const c = useTheme().colors;
  const play = useHaptics();
  if (count <= 0) return null;
  return (
    <Pop motionId="new-pill" trigger={count} reduceMotion={reduceMotion} style={{ alignSelf: "center" }}>
      <Pressable role="button" aria-label={`${count} new from friends. Show`} onPress={() => { play("selection"); onPress?.(); }}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingLeft: 6, paddingRight: 14, borderRadius: R.pill, backgroundColor: c.primary }}>
        {people.length ? <AvatarStack people={people} size={22} max={3} ring={c.primary} /> : null}
        <Text variant="body" weight={600} color="inherit" style={{ color: c["on-primary"] }}>{count} new from friends</Text>
        <Icon name="arrow-up" size={15} color={c["on-primary"]} />
      </Pressable>
    </Pop>
  );
}

/** "12 friends out tonight" with a live dot. By area, never an exact spot; only friends who share it. */
export function FriendsOutCard({ data, loading, reduceMotion }: { data: FriendsOut | null; loading?: boolean; reduceMotion?: boolean }) {
  const c = useTheme().colors;
  if (loading) return <Busy label="Loading friends out tonight" style={{ marginHorizontal: G }}><Skeleton height={68} radius={R.lg} /></Busy>;
  if (!data || data.count <= 0) {
    return <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c["fill-2"] }} /><Text variant="body" color="text-muted" style={{ flex: 1 }}>{PLAY_COPY.friendsOutEmpty}</Text></Card>;
  }
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View aria-hidden style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.success }} />
      <View style={{ flex: 1 }}>
        <Pop motionId="count-tick" trigger={data.count} reduceMotion={reduceMotion}>
          <Text variant="headline">{data.count} {data.count === 1 ? "friend" : "friends"} out tonight</Text>
        </Pop>
        <Text variant="footnote" color="text-muted" lines={1}>{data.areas} · only friends who share it</Text>
      </View>
      <AvatarStack people={data.people} size={26} max={4} />
    </Card>
  );
}

/** A friend's crew streak inline on Today, with cheers. */
export function FriendStreakCard({ person, title, sub, cheers, cheered, onCheer, loading }: { person: Person; title: string; sub: string; cheers: number; cheered?: boolean; onCheer?: () => void; loading?: boolean }) {
  const c = useTheme().colors;
  const play = useHaptics();
  if (loading) return <Busy label="Loading" style={{ marginHorizontal: G }}><Skeleton height={72} radius={R.lg} /></Busy>;
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View>
        <Avatar person={person} size={44} />
        <View aria-hidden style={{ position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: FLAME, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: c.card }}>
          <Icon name="fire" size={11} fill color={tokens.color.neutral["grey-950"]} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="footnote" color="text-muted">{sub}</Text>
      </View>
      <Pressable role="button" aria-pressed={!!cheered} aria-label={`Cheer, ${cheers}`} onPress={() => { play("light"); onCheer?.(); }}
        style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 10, borderRadius: R.pill, backgroundColor: cheered ? c["primary-soft"] : c.fill }}>
        <Icon name="hands-clapping" size={16} fill={cheered} color={cheered ? c["primary-text"] : c["text-2"]} />
        <Text variant="footnote" weight={700}>{cheers}</Text>
      </Pressable>
    </Card>
  );
}

/** The month's challenge inline on Today: ring, title, a nudge and the XP. */
export function ChallengeFeedCard({ challenge, note, onPress, loading }: { challenge: Challenge | null; note?: string; onPress?: () => void; loading?: boolean }) {
  const c = useTheme().colors;
  if (loading) return <Busy label="Loading the challenge" style={{ marginHorizontal: G }}><Skeleton height={84} radius={R.lg} /></Busy>;
  if (!challenge) return null;
  return (
    <Pressable role="button" aria-label={`${challenge.title}. ${challenge.done} of ${challenge.of}`} onPress={onPress}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <ProgressRing value={challenge.done / challenge.of} size={56} label={`${challenge.done} of ${challenge.of}`}><Icon name={challenge.icon} size={22} fill color={c["primary-text"]} /></ProgressRing>
        <View style={{ flex: 1 }}>
          <Text variant="footnote" color="text-muted">Challenge · {challenge.done} of {challenge.of}</Text>
          <Text variant="headline">{challenge.title}</Text>
          {note ? <Text variant="footnote" color="text-2">{note}</Text> : null}
        </View>
        {challenge.xp ? <XPChip>{challenge.xp.replace(/ XP$/, "")}</XPChip> : null}
      </Card>
    </Pressable>
  );
}

/* ---------------- level ---------------- */

/** The level chip on Today: a small ring with the level, then the crew streak. */
export function LevelChip({ level, progress, streak, onPress }: { level: number; progress: number; streak?: number; onPress?: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={`Level ${level}${streak ? `, ${streak}-week streak` : ""}`} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingLeft: 3, paddingRight: 10, borderRadius: R.pill, backgroundColor: c.glass, borderWidth: 0.5, borderColor: c["glass-edge"] }}>
      <ProgressRing value={progress} size={30} stroke={4} label={`Level ${level}`}><Text variant="caption" weight={700}>{level}</Text></ProgressRing>
      {streak ? <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}><Flame size={15} /><Text variant="footnote" weight={700}>{streak}</Text></View> : null}
    </Pressable>
  );
}

/** Your level in your area: big ring, name, XP to the next, the ladder and the last 7 days. */
export function LevelCard({ level, loading, reduceMotion }: { level: LevelData | null; loading?: boolean; reduceMotion?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  if (loading) return <Busy label="Loading your level" style={{ alignItems: "center" }}><Skeleton width={176} height={176} radius={88} /><Skeleton width={200} height={22} radius={8} /></Busy>;
  if (!level) return <EmptyState icon="lightning" title="No level yet" body="Your level starts with your first night out or Take in your area." />;
  const f = levelProgress(level);
  const now = LEVELS.findIndex((l) => level.level >= l.from && (l.to === null || level.level <= l.to));
  const max = Math.max(1, ...(level.week ?? []).map((d) => d.xp));
  const weekTotal = (level.week ?? []).reduce((a, d) => a + d.xp, 0);
  return (
    <View>
      <View style={{ alignItems: "center" }}>
        <Pop motionId="xp-fill" trigger={level.xp} reduceMotion={reduceMotion}>
          <ProgressRing value={f} size={176} stroke={14} label={`Level ${level.level}, ${level.xp} of ${level.nextAt} XP`}>
            <Text variant="footnote" color="text-muted">Level</Text>
            <Text variant="display-xl" heading={false} style={{ lineHeight: 48 }}>{level.level}</Text>
            <Text variant="caption" color="text-muted">{level.xp.toLocaleString("en-GB")} / {level.nextAt.toLocaleString("en-GB")} XP</Text>
          </ProgressRing>
        </Pop>
        <Text variant="title-2" style={{ marginTop: 14 }}>{level.title}</Text>
        <Text variant="body" color="text-2" style={{ marginTop: 2, textAlign: "center" }}>{Math.max(0, level.nextAt - level.xp)} XP to {level.nextTitle}{level.rank ? ` · ${level.rank}` : ""}</Text>
      </View>
      <View role="list" aria-label="Levels" style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 18, paddingHorizontal: G }}>
        {LEVELS.map((l, i) => {
          const st = i < now ? "done" : i === now ? "now" : "lock";
          return (
            <View key={l.name} role="listitem" aria-label={`${l.name}${st === "done" ? ", done" : st === "now" ? ", you are here" : ""}`} style={{ alignItems: "center", gap: 4, flex: 1 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: st === "done" ? c.success : st === "now" ? c.primary : c.fill }}>
                {st === "done" ? <Icon name="check" size={14} color={c.bg} /> : st === "now" ? <Text variant="caption" weight={700} color="on-primary">{level.level}</Text> : <Icon name="lock-simple" size={13} color={c["text-muted"]} />}
              </View>
              <Text variant="caption" color={st === "now" ? "primary-text" : "text-muted"} weight={st === "now" ? 700 : undefined} style={{ fontSize: 10, lineHeight: 12, textAlign: "center" }}>{l.name}</Text>
            </View>
          );
        })}
      </View>
      {level.week?.length ? (
        <View style={[{ marginTop: 18, marginHorizontal: G, padding: 14, borderRadius: R.lg, backgroundColor: theme.name === "dark" ? c["surface-2"] : c.surface }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="headline">Last 7 days</Text>
            <XPChip>{`+${weekTotal} XP`}</XPChip>
          </View>
          <View role="img" aria-label={`XP in the last 7 days: ${level.week.map((d) => `${d.day} ${d.xp}`).join(", ")}`} style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 100, marginTop: 10 }}>
            {level.week.map((d, i) => (
              <View key={`${d.day}-${i}`} aria-hidden style={{ alignItems: "center", gap: 4, flex: 1 }}>
                <View style={{ width: 18, height: Math.max(4, (d.xp / max) * 80), borderRadius: 6, backgroundColor: i === level.week!.length - 1 ? c.primary : c["fill-2"] }} />
                <Text variant="caption" color="text-muted" style={{ fontSize: 10, lineHeight: 12 }}>{d.day}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <Text variant="footnote" color="text-muted" style={{ marginTop: 14, paddingHorizontal: G }}>{PLAY_COPY.levelRule}</Text>
    </View>
  );
}

/* ---------------- tip card (streak, crew board) ---------------- */

export function PlayTip({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  const c = useTheme().colors;
  return (
    <Card soft style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View aria-hidden style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={19} fill color={c["on-primary"]} /></View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="footnote" color="text-2" style={{ marginTop: 2 }}>{body}</Text>
        {children}
      </View>
    </Card>
  );
}
