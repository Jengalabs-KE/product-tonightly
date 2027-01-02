import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useKeyboardRoom } from "./keyboardRoom";
import { fade, rubber, spring } from "./move";
import { PressTargetsProvider, TouchTakenProvider, useTouchTaken } from "./press";
import { sheetRest } from "./settle";

/*
 * The one moving sheet under both kits' `Sheet`. It follows the finger, can be caught mid-move, snaps, and closes at the
 * finger's speed. Its place is the distance of its top edge from the top of the screen, so it can grow or shrink at
 * the bottom without a jump. Reduce Motion: it still follows the finger, but opens and closes with a fade.
 */

/** The sheet moves itself. On the web the modal keeps its fade: without one it adds a second, nameless dialog at once. */
const MODAL_MOVE = Platform.OS === "web" ? "fade" : "none";
/**
 * How much of the bottom of the screen the phone keeps for itself (Android's own buttons, the iPhone's home line). The app
 * says it once, at its root; a sheet's window reaches down to the very edge, so without it the last button lies under them.
 */
const PhoneBottom = createContext(0);
export const PhoneBottomProvider = PhoneBottom.Provider;
/** Clear air between a sheet's last line and the phone's own buttons. */
const AIR = 8;
/** How much of itself a sheet has below the screen's edge. */
const BELOW = 400;
/** Space left above a tall sheet. */
const TOP = 0.06;
/** Asked to close by a drag and still open after this long: the screen said no, so it comes back. */
const REFUSED_MS = 250;
/** Given to what is inside a sheet on its way out: a second press there does nothing. */
const SHUT = { current: true };

/**
 * Sheets still on their way out. The phone cannot show a second modal while one is leaving, so a sheet that opens
 * ends them first.
 */
const leavers = new Set<() => void>();

export type SheetFrameProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  /** "fit": as tall as its content, up to 90%. "medium": about half, and pulls up to tall when there is more to read. "large": tall. */
  size: "fit" | "medium" | "large";
  reduced: boolean;
  dim: string;
  /** The panel's colour, corners, shadow and padding. */
  look: ViewStyle & { backgroundColor: string };
  /** The grab bar and the title row: always draggable. */
  header: ReactNode;
  /** Under the header, in a scroll view. */
  children?: ReactNode;
  /** Under the header as it is (loading, empty). */
  still?: ReactNode;
  /**
   * When the keyboard takes its room, scroll to the last line. For a short form whose button ends the sheet; not for
   * a long one, where it would carry the field being typed in out of sight.
   */
  endOnKeys?: boolean;
};

/** Keeps the sheet on screen while it leaves, with the content it had. */
export function SheetFrame(props: SheetFrameProps) {
  const { open } = props;
  const kept = useRef(props);
  if (open) kept.current = props;
  // However a sheet goes (its button, the dim area, a drag, or its screen taking it away), the keyboard goes too. A field
  // on the page behind keeps the focus of its own window while the sheet is up, and would bring the keyboard back once the
  // sheet has gone: it gives the focus up as the sheet opens. A browser gives the focus back itself, and should.
  // A field in the sheet that asks for the focus in an effect as it opens would lose it here: ask in a timer instead.
  useEffect(() => {
    if (!open) return undefined;
    if (Platform.OS !== "web") Keyboard.dismiss();
    return () => Keyboard.dismiss();
  }, [open]);
  const laid = useRef(false);
  const gone = useRef(false);
  const [was, setWas] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const [waits, setWaits] = useState(() => open && leavers.size > 0);
  if (was !== open) {
    setWas(open);
    // Nothing was measured, or the finger already took it off the screen: no closing move to play.
    setLeaving(!open && laid.current && !gone.current);
    setWaits(open && !leaving && leavers.size > 0);
  }
  const end = useCallback(() => setLeaving(false), []);
  useEffect(() => {
    if (!leaving) return undefined;
    leavers.add(end);
    return () => { leavers.delete(end); };
  }, [leaving, end]);
  useEffect(() => {
    if (!waits) return undefined;
    leavers.forEach((f) => f());
    const id = setTimeout(() => setWaits(false), 0);
    return () => clearTimeout(id);
  }, [waits]);
  const show = (open && !waits) || leaving;
  useEffect(() => { if (!show) { laid.current = false; gone.current = false; } }, [show]);
  if (!show) return null;
  return <Moving {...(open ? props : kept.current)} open={open} onLaid={() => { laid.current = true; }} onGone={(v) => { gone.current = v; }} onLeft={end} />;
}

function Moving({ open, title, onClose, size, reduced, dim, look, header, children, still, endOnKeys, onLaid, onGone, onLeft }: SheetFrameProps & { onLaid: () => void; onGone: (v: boolean) => void; onLeft: () => void }) {
  const win = useWindowDimensions();
  // A modal is its own window: the room the app makes for the keyboard does not reach it.
  const keys = useKeyboardRoom();
  const phoneBottom = useContext(PhoneBottom);
  // The keyboard covers the phone's own buttons, so over it only the sheet's own padding is left.
  const bottom = keys.room ? 0 : phoneBottom && phoneBottom + AIR;
  const paddingBottom = Math.max(Number(look.paddingBottom ?? 0), bottom);
  const [tall, setTall] = useState(size === "large");
  const [more, setMore] = useState(false);
  /** A medium sheet at rest is at most this much of the room it has. Over a keyboard there is little, so it takes nearly all. */
  const cap = keys.room ? 1 - TOP : 0.55;
  const H = useRef(win.height);
  const panel = useRef(0);
  const rooted = useRef(false);
  const view = useRef(0);
  const content = useRef(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Asked after each new measure: the room for the keyboard reaches the scrolling part a layout later. */
  const toEnd = () => { if (endOnKeys && keys.room) scroll.current?.scrollToEnd(); };
  /** The height changed under a finger, so the rest is out of date. */
  const missed = useRef(false);
  const live = useRef({ open, onClose, tall });
  live.current = { open, onClose, tall };

  const full = useSharedValue(win.height);
  const y = useSharedValue(win.height);
  const shown = useSharedValue(reduced ? 0 : 1);
  /** Where the sheet rests now, and where it rests when short. */
  const rest = useSharedValue(win.height);
  const short = useSharedValue(win.height);
  const start = useSharedValue(0);
  const held = useSharedValue(false);
  const ended = useSharedValue(false);
  /**
   * Closed and on its way out. Turning the gestures off cancels a finger that is still down, and that must not send
   * the sheet back to its rest.
   */
  const going = useSharedValue(!open);
  const canGrow = useSharedValue(false);
  const grown = useSharedValue(size === "large");

  const put = (first: boolean) => {
    if (!panel.current) return;
    // Pulled up, it is not measured short, and the keyboard changes the room: its short rest follows, also under a finger.
    if (live.current.tall && size === "medium") short.set(H.current * (1 - cap));
    if (held.value) { missed.current = true; return; }
    const to = live.current.tall && size !== "fit" ? H.current * TOP : H.current - panel.current;
    if (!live.current.tall || size === "fit") short.set(to);
    if (!first && to === rest.value) return;
    rest.set(to);
    if (reduced) { y.set(to); if (first) shown.set(fade(1)); } else y.set(spring(to, "gentle"));
  };
  const onPanel = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (!h) return;
    const first = !panel.current;
    panel.current = h;
    onLaid();
    if (live.current.open) put(first);
  };
  const onRoot = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (!h) return;
    if (h === H.current) { rooted.current = true; return; }
    const first = !rooted.current;
    rooted.current = true;
    H.current = h;
    full.set(h);
    // The room is not what the window said (an Android status bar): start the way in again from the real bottom.
    if (first) { y.set(h); rest.set(-1); }
    if (live.current.open) put(first);
  };
  const fits = () => {
    // Measured while short only: tall, the content may fit, and it still needs the room.
    if (live.current.tall && size !== "large") return;
    const over = content.current > view.current + 1;
    setMore(over);
    canGrow.set(size === "medium" && over);
  };

  // A new size asked for while open. The box's new height then moves it (onPanel).
  const sized = useRef(size);
  useEffect(() => {
    if (sized.current === size) return;
    sized.current = size;
    setTall(size === "large");
    grown.set(size === "large");
    canGrow.set(false);
  }, [size, grown, canGrow]);

  // Closed by its screen (a button, the dim area, Android back), or opened again while it was leaving.
  const wasOpen = useRef(open);
  useLayoutEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    going.set(!open);
    if (open) {
      shown.set(1);
      rest.set(-1);
      put(true);
      return;
    }
    const done = (finished?: boolean) => { "worklet"; if (finished) scheduleOnRN(onLeft); };
    if (reduced) shown.set(fade(0, undefined, done));
    else y.set(spring(full.value, "gentle", 0, done, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const back = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(back.current), []);
  /** The finger took it off the screen. */
  const dragged = () => {
    onGone(true);
    live.current.onClose();
    back.current = setTimeout(() => {
      if (!live.current.open) return;
      onGone(false);
      rest.set(-1);
      shown.set(reduced ? 0 : 1);
      put(true);
    }, REFUSED_MS);
  };
  const { taken, take, free } = useTouchTaken();
  const grow = () => setTall(true);
  const shrink = () => setTall(false);

  const caughtUp = () => {
    if (!missed.current) return;
    missed.current = false;
    if (live.current.open) put(false);
  };
  const release = (velocity: number) => {
    "worklet";
    held.set(false);
    if (going.value) return;
    const rests = canGrow.value ? [full.value * TOP, short.value] : [rest.value];
    const to = sheetRest(y.value, velocity, rests, full.value);
    if (to >= full.value) {
      const done = (finished?: boolean) => { "worklet"; if (finished) scheduleOnRN(dragged); };
      if (reduced) shown.set(fade(0, undefined, done));
      else y.set(spring(full.value, "gentle", velocity, done, true));
      return;
    }
    rest.set(to);
    // Short again: hand back the room below the screen's edge once it has landed, where no one sees it.
    const landed = canGrow.value && to === short.value ? (finished?: boolean) => { "worklet"; if (finished) { grown.set(false); scheduleOnRN(shrink); } } : undefined;
    if (reduced) { y.set(to); landed?.(true); } else y.set(spring(to, "gentle", velocity, landed));
    // A sheet that can grow has already chosen between its two rests.
    if (!canGrow.value) scheduleOnRN(caughtUp);
  };
  const onBegin = () => { "worklet"; if (going.value) return; cancelAnimation(y); start.set(y.value); held.set(true); ended.set(false); };
  const onActivate = () => { "worklet"; scheduleOnRN(take); if (canGrow.value && !grown.value) { grown.set(true); scheduleOnRN(grow); } };
  const onUpdate = (e: { translationY: number }) => {
    "worklet";
    if (going.value) return;
    const to = start.value + e.translationY;
    const top = canGrow.value ? full.value * TOP : rest.value;
    y.set(to < top ? top + rubber(to - top) : to);
  };
  const onDeactivate = (e: { velocityY: number; canceled: boolean }) => { "worklet"; ended.set(true); release(e.canceled ? 0 : e.velocityY); };
  // A touch that caught the sheet and did not drag it: let it go on.
  const onFinalize = () => { "worklet"; if (!ended.value) release(0); scheduleOnRN(free); };
  const bar = usePanGesture({ onBegin, onActivate, onUpdate, onDeactivate, onFinalize, enabled: open, activeOffsetY: [-4, 4] });
  // Content that fits has nothing to scroll, so the whole sheet can be dragged by it.
  const body = usePanGesture({ onBegin, onActivate, onUpdate, onDeactivate, onFinalize, enabled: open && !more, activeOffsetY: [-10, 10], failOffsetX: [-12, 12] });

  const move = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: y.value }] }), [shown, y]);
  const shade = useAnimatedStyle(() => ({
    opacity: shown.value * interpolate(y.value, [Math.min(rest.value < 0 ? 0 : rest.value, full.value - 1), full.value], [1, 0], "clamp"),
  }), [shown, y, rest, full]);
  const height: ViewStyle = size === "fit" ? { maxHeight: "90%" } : tall ? { height: `${(1 - TOP) * 100}%` } : { minHeight: "50%", maxHeight: `${Math.round(cap * 100)}%` };

  return (
    <Modal visible transparent animationType={MODAL_MOVE} onRequestClose={onClose} statusBarTranslucent>
      {/* A window of its own: what stands in it is not on the page. */}
      <PressTargetsProvider value={null}>
      {/* A modal is its own window on Android, so gestures need their own root in it. */}
      <GestureHandlerRootView onLayout={keys.onLayout} style={keys.room ? { flex: 1, paddingBottom: keys.room } : { flex: 1 }}>
        <View testID="sheet-room" style={{ flex: 1, overflow: "hidden" }} onLayout={onRoot} pointerEvents={open ? "auto" : "none"} aria-hidden={open ? undefined : true}>
          <Animated.View aria-hidden pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: dim }, shade]} />
          <Pressable style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} aria-label="Close" role="button" />
          <Animated.View role="dialog" aria-modal aria-label={title} testID="sheet" onLayout={onPanel} style={[{ position: "absolute", left: 0, right: 0, top: 0 }, height, look, { paddingBottom }, move]}>
            <TouchTakenProvider value={open ? taken : SHUT}>
            <GestureDetector gesture={bar}>
              <View collapsable={false} testID="sheet-bar">{header}</View>
            </GestureDetector>
            <GestureDetector gesture={body}>
              <View collapsable={false} style={{ flexGrow: 1, flexShrink: 1 }}>
                {still ?? (
                  <ScrollView ref={scroll} testID="sheet-scroll" bounces={false} onLayout={(e) => { view.current = e.nativeEvent.layout.height; fits(); toEnd(); }} onContentSizeChange={(_, h) => { content.current = h; fits(); toEnd(); }}>
                    {children}
                  </ScrollView>
                )}
              </View>
            </GestureDetector>
            </TouchTakenProvider>
            {/* Pulled past its top, the sheet shows more of itself and not the page. Placed from the bottom: on a phone
                "100%" from the top leaves out the panel's padding, and this then covered the end of the last button. */}
            <View aria-hidden testID="sheet-below" pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: -BELOW, height: BELOW, backgroundColor: look.backgroundColor }} />
          </Animated.View>
        </View>
      </GestureHandlerRootView>
      </PressTargetsProvider>
    </Modal>
  );
}
