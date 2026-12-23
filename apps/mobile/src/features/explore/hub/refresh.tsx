/**
 * Pull to refresh for the hub screens. One provider per screen; every `useAsync` under it loads again
 * in place when the person pulls (the old list stays on screen until the new one arrives), and the
 * spinner stops when the last of them has answered.
 */
import { MOTION, useHaptics, useReducedMotion, useTheme } from "@tonightly/ui-native/v2";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Platform, RefreshControl, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { fadeTo } from "@/src/ui/motion";

export interface RefreshApi {
  /** Goes up on every pull. A loader that sees it change loads again, keeping what it shows. */
  epoch: number;
  refreshing: boolean;
  refresh: () => void;
  /** A loader tells the provider when it starts and stops loading for a pull. */
  begin: () => void;
  end: () => void;
}

export const RefreshContext = createContext<RefreshApi | null>(null);

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [epoch, setEpoch] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(0);
  const begin = useCallback(() => void (pending.current += 1), []);
  const end = useCallback(() => {
    pending.current = Math.max(0, pending.current - 1);
    if (pending.current === 0) setRefreshing(false);
  }, []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setEpoch((e) => e + 1);
  }, []);
  // Children's effects run first, so by now every loader that is going to load has called begin().
  useEffect(() => {
    if (epoch > 0 && pending.current === 0) setRefreshing(false);
  }, [epoch]);
  const value = useMemo(() => ({ epoch, refreshing, refresh, begin, end }), [epoch, refreshing, refresh, begin, end]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh(): RefreshApi | null {
  return useContext(RefreshContext);
}

/** How far a pull goes, in points, before the drawn ring is whole. */
export const PULL_POINT = 64;
const RING = 24;
const EDGE = 2.5;
const ROUND = 2 * Math.PI * ((RING - EDGE) / 2);
/** One turn of the ring while the lists load: unhurried. */
const TURN_MS = 1100;

/**
 * The one pull indicator (M5-05): a quiet ring that fades in, grows and turns with the finger, then turns slowly
 * until the lists are back. Reduce Motion: it only fades.
 */
function PullRing({ pulled, refreshing, top }: { pulled: SharedValue<number>; refreshing: boolean; top: number }) {
  const c = useTheme().colors;
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  const held = useSharedValue(refreshing ? 1 : 0);
  useEffect(() => {
    held.set(fadeTo(refreshing ? 1 : 0, MOTION.state));
    if (refreshing && !reduced) turn.set(withRepeat(withTiming(1, { duration: TURN_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }), -1));
    else {
      cancelAnimation(turn);
      turn.set(0);
    }
  }, [refreshing, reduced, held, turn]);
  const moving = useAnimatedStyle(() => {
    const p = Math.max(pulled.get(), held.get());
    return { opacity: p, transform: reduced ? [] : [{ scale: 0.6 + 0.4 * p }, { rotate: `${Math.round((p * 0.75 + turn.get()) * 360)}deg` }] };
  }, [pulled, held, turn, reduced]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top, left: 0, right: 0, alignItems: "center", zIndex: 1 }}>
      <Animated.View testID="pull-ring" aria-hidden={!refreshing} accessibilityRole="progressbar" aria-label="Refreshing" style={[{ width: RING, height: RING }, moving]}>
        <Svg width={RING} height={RING}>
          <Circle cx={RING / 2} cy={RING / 2} r={(RING - EDGE) / 2} stroke={c["text-muted"]} strokeWidth={EDGE} strokeLinecap="round" fill="none" strokeDasharray={`${ROUND * 0.7} ${ROUND}`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

export interface PullRefresh {
  /** The `refreshControl` prop of the screen's list; nothing outside a provider. */
  control: ReactElement | undefined;
  /** Call from the list's `onScroll`, so the ring follows the pull. */
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Draw this over the top of the list. */
  ring: ReactElement | null;
}

/**
 * Pull to refresh for a screen's list. An iPhone says how far the person has pulled, so there the system spinner is
 * hidden and the ring is drawn. Android gives no pull distance: its own puller, which already follows the finger,
 * stays and takes the theme's colours. A browser has no pull.
 */
export function usePullRefresh(top = 0): PullRefresh {
  const r = useRefresh();
  const c = useTheme().colors;
  const play = useHaptics();
  const pulled = useSharedValue(0);
  const drawn = !!r && Platform.OS === "ios";
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    pulled.set(Math.min(1, Math.max(0, -e.nativeEvent.contentOffset.y / PULL_POINT)));
  }, [pulled]);
  if (!r) return { control: undefined, onScroll, ring: null };
  const refresh = () => {
    play("light");
    r.refresh();
  };
  return {
    control: <RefreshControl testID="pull-refresh" refreshing={r.refreshing} onRefresh={refresh}
      tintColor={drawn ? "transparent" : c["text-muted"]} colors={[c.primary]} progressBackgroundColor={c.card} />,
    onScroll,
    ring: drawn ? <PullRing pulled={pulled} refreshing={r.refreshing} top={top} /> : null,
  };
}
