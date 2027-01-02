/**
 * No press on a page opens something else than was aimed at. Put `Steady` around a page: every box on it that takes a
 * press is measured where it really stands on the screen, and a place where something else stood less than a second ago
 * takes none (`stood.ts`). Nothing there is greyed or moved, and a screen reader is not held.
 * The page also keeps its height while it is scrolled, so that nothing slides down when it gets shorter. Only when that
 * would leave next to nothing in sight, or none of the ways to help that stood there, it slides: to its end, and further
 * up when no way to help stands there.
 */
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from "react-native";
import { PressTargetsProvider, type PressTarget, type PressTargets } from "@tonightly/ui-native/v2";
import { sameLook, waits, type Look, type Rect, type Stood } from "./stood";
import { TELLS_MS } from "./Settle";

/** Most moves are seen in the moment they are drawn. This finds the rest before a finger can come down on them. */
const LOOK_MS = 80;
/** A second, and a little for the time a drawing takes. */
const WAIT_MS = TELLS_MS + 50;

type Box = { left: number; top: number; width: number; height: number };
type Measured = { getBoundingClientRect?: () => Box; scrollTop?: number };
const rect = (n: unknown): Box | null => {
  const r = (n as Measured | null)?.getBoundingClientRect?.();
  return r && r.width > 0 && r.height > 0 ? r : null;
};
function standing(list: Iterable<PressTarget>, fixed?: boolean): Stood[] {
  const out: Stood[] = [];
  for (const t of list) {
    const r = rect(t.node());
    if (!r) continue;
    const s = typeof t.slop === "number" ? { top: t.slop, bottom: t.slop, left: t.slop, right: t.slop } : t.slop ?? {};
    const { top = 0, bottom = 0, left = 0, right = 0 } = s;
    out.push({ id: t.id ?? t, x: r.left - left, y: r.top - top, w: r.width + left + right, h: r.height + top + bottom, off: t.off, fixed });
  }
  return out;
}

/** The buttons in the lines above every page. They belong to no page, and a page moves when they come or go. */
const above = new Set<PressTarget>();
/** The last button pressed anywhere, where it stood: a second tap comes down there, also when another page has opened. */
let lastPress: (Rect & { at: number }) | null = null;
let down: Box | null = null;
/** Pressed, a button is drawn a little smaller, and a finger that is a little beside it still presses it. */
const AROUND = 5;
const pressed = (node: unknown, went: boolean) => {
  // Where it stood when the finger came down, where that was told; the time counts from the press itself.
  if (!went) return void (down = rect(node));
  const r = down ?? rect(node);
  down = null;
  if (r) lastPress = { x: r.left - AROUND, y: r.top - AROUND, w: r.width + 2 * AROUND, h: r.height + 2 * AROUND, at: performance.now() };
};
const ABOVE: PressTargets = { add: (t) => { above.add(t); return () => { above.delete(t); }; }, pressed };
const ANYWHERE: PressTargets = { pressed };
/** Around all pages: a page in `Steady` that opens knows which button opened it. */
export function PagesTargets({ children }: { children: ReactNode }) {
  return <PressTargetsProvider value={ANYWHERE}>{children}</PressTargetsProvider>;
}
export function LinesTargets({ children }: { children: ReactNode }) {
  return <PressTargetsProvider value={ABOVE}>{children}</PressTargetsProvider>;
}

/** Where a page is drawn: its scrolling body, and the view it scrolls in. */
type Drawn = { body: { current: unknown }; view: { current: unknown }; redraw: () => void; /** What is on it, without the room it keeps; and the room under that. */ words: { current: unknown }; pad: { current: number }; /** Scrolls it, without the finger. */ move: (to: number, high: number) => void };
/** Less than this part of the window with words on it is next to nothing. */
const LITTLE = 0.25;
/** So much of a way to help is in sight when it counts as seen. */
const SEEN = 24;
const sameRects = (a: Rect[], b: Rect[]) => a.length === b.length && a.every((r, i) => r.x === b[i]!.x && r.y === b[i]!.y && r.w === b[i]!.w && r.h === b[i]!.h);
/** What of a part can be seen: the rest has scrolled out of the view, and nobody aims at it there. */
function seenIn(s: Stood, v: Box): Stood[] {
  const top = Math.max(s.y, v.top);
  const h = Math.min(s.y + s.h, v.top + v.height) - top;
  return h > 0 ? [{ ...s, y: top, h }] : [];
}

class Ground implements PressTargets {
  constructor(private help?: RegExp) {}
  /** The ways to help that were in sight when they last were, how much of each, and how high the page was then. */
  private had: { px: Map<unknown, number>; high: number } | null = null;
  /** Where the page is being scrolled to by itself. */
  private goal: number | null = null;
  /** It is not on the screen, or has not been yet. */
  private away = true;
  pressed = pressed;
  private targets = new Set<PressTarget>();
  private looks: Look[] = [];
  /** How far it is scrolled, and how far it can be. */
  private page: { body: unknown; at: number; end: number } | null = null;
  private here: Drawn | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  // Kept here and not in the page's own state: a change is then drawn at once, before the next picture on the screen.
  private rects: Rect[] = [];
  private told: (() => void) | null = null;
  waiting = () => this.rects;
  listen = (f: () => void) => { this.told = f; return () => { this.told = null; }; };
  /** A browser tells at once when a box, the page or its window got another size without being drawn by us. */
  private sizes: ResizeObserver | null = null;
  private window: unknown = null;
  private see = (n: unknown) => { if (typeof Element !== "undefined" && n instanceof Element) this.sizes?.observe(n); return n; };

  add = (t: PressTarget) => {
    this.targets.add(t);
    const n = this.see(t.node());
    return () => {
      this.targets.delete(t);
      if (n && typeof Element !== "undefined" && n instanceof Element) this.sizes?.unobserve(n);
      this.here?.redraw();
    };
  };
  drawn = () => this.here?.redraw();

  /** A page is drawn, until the answer is called. */
  draw(here: Drawn) {
    this.here = here;
    this.sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => this.look());
    this.see(here.body.current);
    this.see(here.words.current);
    for (const t of this.targets) this.see(t.node());
    const id = setInterval(this.look, LOOK_MS);
    return () => {
      clearInterval(id);
      clearTimeout(this.timer);
      this.sizes?.disconnect();
      this.sizes = null;
      this.window = null;
      this.here = null;
    };
  }

  /** Where the page has to go so that its words and a way to help stay in sight; null when it can stay. */
  private astray(all: Stood[], b: Box, v: Box, moved: boolean): number | null {
    const w = rect(this.here?.words.current);
    if (!w) return null;
    const high = w.top + w.height - b.top;
    const at = v.top - b.top;
    const ways = all.filter((s) => !s.off && typeof s.id === "string" && this.help?.test(s.id));
    const px = (s: Stood) => Math.min(s.y + s.h, v.top + v.height) - Math.max(s.y, v.top);
    if (moved) this.had = null;
    const { had } = this;
    const seen = ways.filter((s) => px(s) >= Math.min(s.h, v.height, had ? had.px.get(s.id) ?? Infinity : SEEN) - 1);
    if (seen.length) this.had = { px: new Map(ways.filter((s) => px(s) > 0).map((s) => [s.id, px(s)])), high };
    const little = w.top + w.height - v.top < v.height * LITTLE;
    const lost = had !== null && !seen.length && high < had.high - 1;
    // At the top its first words are in sight.
    if (at <= 8 || !(little || lost)) return null;
    const end = Math.max(0, high + this.here!.pad.current - v.height);
    const to = Math.min(at, end);
    const from = (s: Stood) => s.y - b.top;
    if (ways.some((s) => from(s) >= to - 1 && from(s) + s.h <= to + v.height + 1)) return to;
    const stood = ways.filter((s) => had?.px.has(s.id));
    const near = (stood.length ? stood : ways).map((s) => Math.min(end, Math.max(0, from(s) < to ? from(s) - 8 : from(s) + s.h + 8 - v.height)));
    return near.length ? near.reduce((x, y) => (Math.abs(y - to) < Math.abs(x - to) ? y : x)) : 0;
  }

  /** Looks at the page as it stands, and tells which places wait, counted from the top of the page's body. */
  look = (): void => {
    const here = this.here;
    const b = rect(here?.body.current);
    const v = rect(here?.view.current);
    if (!here || !b || !v) {
      // Drawn, and no room on the screen: another page is over it. While its window is not known yet it is only being drawn.
      if (here?.view.current) this.away = true;
      return;
    }
    // A line above slides open and shut, and takes room from the page: each drawing of that counts, not one in five.
    if (this.window !== here.view.current) this.see((this.window = here.view.current));
    const now = performance.now();
    const at = (here.view.current as Measured).scrollTop ?? 0;
    const page = { body: here.body.current, at, end: b.height - v.height };
    const was = this.page;
    this.page = page;
    // The person scrolled: everything moved with the finger, so what stood somewhere stands there still. A page that slid
    // because it got shorter, or the room for it longer, is another matter: there the finger did not know.
    const slid = !!was && at < was.at && page.end < was.at - 0.5 && at >= page.end - 1;
    // And one that we slid ourselves.
    const ours = this.goal !== null && !!was && was.at !== at;
    if (ours) this.goal = null;
    const by = was && was.body === page.body && !slid && !ours ? was.at - at : 0;
    if (by) for (const l of this.looks) l.boxes = l.boxes.map((x) => (x.fixed ? x : { ...x, y: x.y + by }));
    const stand = standing(this.targets);
    const to = this.astray(stand, b, v, by !== 0 || ours || was?.body !== page.body);
    if (to !== null && to !== this.goal && Math.abs(to - (v.top - b.top)) > 1) {
      this.goal = to;
      here.move(to, v.height);
      // A browser has moved it already; a phone does it with its next drawing.
      if (rect(here.body.current)?.top !== b.top) return this.look();
    }
    if (this.away) {
      this.away = false;
      // The page before was on the screen until now, and a second tap on its button may be on its way.
      if (lastPress && now - lastPress.at < WAIT_MS) {
        const { x, y, w, h } = lastPress;
        this.looks.push({ boxes: [{ id: lastPress, x, y, w, h, fixed: true }], until: now, seen: true });
      }
    }
    const boxes = [...stand.flatMap((s) => seenIn(s, v)), ...standing(above, true)];
    let last = this.looks.at(-1);
    if (last && !sameLook(last.boxes, boxes) && !last.seen) {
      // Drawn and drawn again before the screen showed it: nobody saw it, so nobody aimed at it.
      this.looks.pop();
      last = this.looks.at(-1);
    }
    // Until this moment the last look was so.
    if (last) last.until = now;
    if (!last || !sameLook(last.boxes, boxes)) {
      const next: Look = { boxes, until: now };
      this.looks.push(next);
      requestAnimationFrame(() => {
        if (this.looks.at(-1) !== next) return;
        next.seen = true;
        // Until the new one is on the screen the finger aims at what was there.
        requestAnimationFrame(() => { if (last) last.until = performance.now(); });
      });
    }
    this.looks = this.looks.filter((l, i) => i === this.looks.length - 1 || l.until > now - WAIT_MS);
    const before = this.looks.slice(0, -1);
    const rects = waits(boxes, before).map((r) => ({ x: Math.round(r.x - b.left), y: Math.round(r.y - b.top), w: Math.ceil(r.w), h: Math.ceil(r.h) }));
    if (!sameRects(this.rects, rects)) {
      this.rects = rects;
      this.told?.();
    }
    clearTimeout(this.timer);
    if (before.length) this.timer = setTimeout(this.look, Math.max(16, before[0]!.until + WAIT_MS - now + 1));
  };
}

const GroundCtx = createContext<Ground | null>(null);
/** Around one page in all its states: what stood while it was read counts when it is there. `help`: the names of its ways to help. */
export function Steady({ children, help }: { children: ReactNode; help?: RegExp }) {
  const [g] = useState(() => new Ground(help));
  return <GroundCtx.Provider value={g}><PressTargetsProvider value={g}>{children}</PressTargetsProvider></GroundCtx.Provider>;
}
export const useSteady = () => useContext(GroundCtx) !== null;

/** A browser scrolls by itself when something above grows, and a phone does not. The page moves the same way in both. */
const AS_ON_A_PHONE = Platform.OS === "web" ? ({ overflowAnchor: "none" } as object) : null;
/** The scrolling body of a page inside `Steady`. */
export function SteadyScroll({ children, onScroll, onLayout, contentContainerStyle, ...rest }: ScrollViewProps & { children?: ReactNode }) {
  const ground = useContext(GroundCtx)!;
  const view = useRef<ComponentRef<typeof ScrollView> | null>(null);
  // As high as what has been scrolled to: a page that gets shorter then leaves room at its end instead of sliding down
  // under the finger. Scrolling up gives the room back.
  const [floor, setFloor] = useState(0);
  const words = useRef<ComponentRef<typeof View> | null>(null);
  const { paddingBottom } = StyleSheet.flatten(contentContainerStyle) ?? {};
  const pad = useRef(0);
  useLayoutEffect(() => { pad.current = typeof paddingBottom === "number" ? paddingBottom : 0; }, [paddingBottom]);
  const move = useCallback((to: number, high: number) => {
    view.current?.scrollTo({ y: to, animated: false });
    setFloor(to > 0 ? Math.floor(to + high) : 0);
  }, []);
  // The first drawing: what is in the page looks too early for that, while its window is not known.
  useLayoutEffect(() => ground.look(), [ground]);
  const scrolled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    setFloor(contentOffset.y > 0 ? Math.floor(Math.min(contentOffset.y + layoutMeasurement.height, contentSize.height)) : 0);
    ground.look();
    onScroll?.(e);
  };
  return (
    <ScrollView ref={view} {...rest} style={AS_ON_A_PHONE} onScroll={scrolled} onLayout={(e) => { ground.look(); onLayout?.(e); }} scrollEventThrottle={16} contentContainerStyle={[contentContainerStyle, floor ? { minHeight: floor } : null]}>
      {/* Its height is the page's own, whatever room is kept under it. */}
      <View ref={words} collapsable={false} onLayout={ground.look} testID="steady-words">{children}</View>
      <Shields view={view} words={words} pad={pad} move={move} />
    </ScrollView>
  );
}

/** The places that take no press now: nothing to see, over what stands there. */
function Shields({ view, words, pad, move }: Pick<Drawn, "view" | "words" | "pad" | "move">) {
  const ground = useContext(GroundCtx)!;
  const body = useRef<ComponentRef<typeof View> | null>(null);
  const [, draw] = useState(0);
  const rects = useSyncExternalStore(ground.listen, ground.waiting, ground.waiting);
  useLayoutEffect(() => ground.draw({ body, view, words, pad, move, redraw: () => draw((n) => n + 1) }), [ground, view, words, pad, move]);
  // After every drawing, before it is on the screen.
  useLayoutEffect(() => ground.look());
  return (
    <View ref={body} pointerEvents="box-none" onLayout={ground.look} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      {rects.map((r, i) => <View key={i} testID="steady-wait" collapsable={false} aria-hidden style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h }} />)}
    </View>
  );
}
