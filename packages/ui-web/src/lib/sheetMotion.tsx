// How a web sheet moves, the same for both kits: up on the `gentle` spring, down with the finger, away with
// a closing move. Under Reduce Motion it fades in and out instead (design/MOTION.md).
import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { canAnimate, FADE, prefersStill, Speed, SPRINGS, springPath } from "./spring";

/** Let go below this share of the sheet's height, or flick down faster than this (px per ms), and it closes. */
const CLOSE_AT = 0.35;
const FLICK = 0.5;
/** Where a drag can start: the grab bar and the title row, not the content (that scrolls) or its buttons. */
const HANDLE = ".tn-sheet-grab, .tn-sheet-head, .grab, .sheet-h";
const CONTROL = "button, a, input, select, textarea";

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const offsetOf = (el: HTMLElement) => {
  const t = getComputedStyle(el).transform;
  return t && t !== "none" ? new DOMMatrixReadOnly(t).m42 : 0;
};

/** Keeps what was on the sheet while it moves away: the page behind may already have cleared it. */
export const WhileOpen = memo(function WhileOpen({ children }: { open: boolean; children: ReactNode }) {
  return <>{children}</>;
}, (_before, now) => !now.open);

export function useSheetMotion({ open, inline, onClose }: { open: boolean; inline?: boolean; onClose: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // Still on the page while the closing move plays.
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const playing = useRef<Animation[]>([]);
  const drag = useRef<{ id: number; start: number; from: number; speed: Speed } | null>(null);
  const speed = useRef(0);
  const wasOpen = useRef(false);
  const isOpen = useRef(open);

  const stop = () => {
    for (const a of playing.current) a.cancel();
    playing.current = [];
  };
  /** Moves the sheet on its spring; the dim behind it keeps in step when asked. */
  const move = (el: HTMLElement, from: number, to: number, v: number, dim?: [number, number]) => {
    stop();
    const path = springPath(from, to, v, SPRINGS.gentle);
    const main = el.animate(path.points.map((y) => ({ transform: `translateY(${Math.max(0, y).toFixed(1)}px)` })), { duration: path.duration, fill: "both" });
    playing.current = [main];
    if (dim && wrap.current) playing.current.push(wrap.current.animate({ opacity: dim }, { duration: path.duration, fill: "both", pseudoElement: "::before" }));
    return main;
  };
  const fade = (from: number, to: number) => {
    stop();
    const a = wrap.current!.animate({ opacity: [from, to] }, { duration: FADE, fill: "both" });
    playing.current = [a];
    return a;
  };

  useBrowserLayoutEffect(() => {
    isOpen.current = open;
    const el = sheet.current;
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (open) {
      if (inline || !canAnimate(el) || !wrap.current) return;
      // Opened again on its way out: it turns round where it is.
      const from = playing.current.length ? offsetOf(el) : el.offsetHeight;
      el.style.transform = "";
      const a = prefersStill() ? fade(0, 1) : move(el, from, 0, 0, [0, 1]);
      a.onfinish = stop;
      return;
    }
    if (inline || !canAnimate(el) || !wrap.current) {
      setPresent(false);
      return;
    }
    const v = Math.max(0, speed.current);
    speed.current = 0;
    drag.current = null;
    const a = prefersStill() ? fade(1, 0) : move(el, offsetOf(el), el.offsetHeight, v, [1, 0]);
    a.onfinish = () => setPresent(false);
  }, [open, inline]);
  useEffect(() => () => {
    for (const a of playing.current) a.cancel();
  }, []);

  const settle = (el: HTMLElement, v: number) => {
    const from = offsetOf(el);
    el.style.transform = "";
    if (!canAnimate(el) || prefersStill()) return;
    move(el, from, 0, v).onfinish = stop;
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const t = e.target as Element;
    if (inline || !open || drag.current || e.button !== 0 || !t.closest?.(HANDLE) || t.closest(CONTROL)) return;
    const el = e.currentTarget;
    // A new touch catches a sheet that is still moving.
    const from = offsetOf(el);
    stop();
    el.style.transform = from ? `translateY(${from}px)` : "";
    el.setPointerCapture?.(e.pointerId);
    const s = new Speed();
    s.add(e.clientY, e.timeStamp);
    drag.current = { id: e.pointerId, start: e.clientY, from, speed: s };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.speed.add(e.clientY, e.timeStamp);
    e.currentTarget.style.transform = `translateY(${Math.max(0, d.from + e.clientY - d.start)}px)`;
  };
  const end = (e: PointerEvent<HTMLDivElement>, let_go: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const el = e.currentTarget;
    const v = d.speed.read(e.timeStamp);
    const y = Math.max(0, d.from + e.clientY - d.start);
    if (!let_go || !(v > FLICK || (y > el.offsetHeight * CLOSE_AT && v > -FLICK / 2)) || y <= 0) return settle(el, v);
    speed.current = v;
    onClose();
    // The page may keep it open (a form that is still sending): then it goes back up.
    requestAnimationFrame(() => {
      if (isOpen.current && !drag.current && sheet.current === el) settle(el, 0);
    });
  };
  return {
    wrap,
    sheet,
    present: open || present,
    /** On its way out: it no longer takes taps or focus. */
    leaving: present && !open,
    handlers: { onPointerDown, onPointerMove, onPointerUp: (e: PointerEvent<HTMLDivElement>) => end(e, true), onPointerCancel: (e: PointerEvent<HTMLDivElement>) => end(e, false) },
  };
}
