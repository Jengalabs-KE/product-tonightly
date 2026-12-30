// A button that tells the crew something ("We're here", "I'm home safe", "Ask the crew") never takes a press meant for
// what stood there a moment ago. The page keeps the places of its buttons as they are where it can. Where it can't (the
// night starts, a line of words comes in), such a button that lands where another one was in the last second is drawn
// pale and takes no press until that second is over. The keyboard is not held: it does not go by place.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

export const STILL_MS = 1000;

export interface Spot {
  /** The same button before and after: its `data-tells`, else the element itself. */
  id: unknown;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Past { spot: Spot; until: number }

const SLACK = 1;
const meet = (a: Spot, b: Spot) => a.x + SLACK < b.x + b.w && b.x + SLACK < a.x + a.w && a.y + SLACK < b.y + b.h && b.y + SLACK < a.y + a.h;
const same = (a: Spot, b: Spot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) <= SLACK;

/** What stood somewhere until now, and does no longer. */
export const left = (before: readonly Spot[], after: readonly Spot[], now: number): Past[] =>
  before.filter((b) => !after.some((a) => a.id === b.id && same(a, b))).map((spot) => ({ spot, until: now + STILL_MS }));
/** Until when a button that stands at `at` takes no press; 0: it takes one now. */
export const heldUntil = (at: Spot, past: readonly Past[]): number =>
  past.reduce((t, p) => (p.spot.id !== at.id && meet(p.spot, at) ? Math.max(t, p.until) : t), 0);

function createSteady() {
  let root: HTMLElement | null = null;
  let last: Spot[] = [];
  let past: Past[] = [];
  /** The press began on a button that was held. */
  let began = false;
  let sizes: ResizeObserver | null = null;
  const seen = new WeakSet<Element>();
  const timers = new Map<Element, ReturnType<typeof setTimeout>>();

  const free = (el: Element) => {
    el.removeAttribute("data-hold");
    clearTimeout(timers.get(el));
    timers.delete(el);
  };
  /** Reads where everything stands. After each change of the page, before it is drawn. */
  const look = () => {
    if (!root) return;
    const now = performance.now();
    const tells: Array<[HTMLElement, Spot]> = [];
    const spots: Spot[] = [];
    for (const el of root.querySelectorAll<HTMLElement>("a, button, summary, input, label")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
      const spot: Spot = { id: el.dataset.tells ?? el, x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
      spots.push(spot);
      if (el.dataset.tells) tells.push([el, spot]);
    }
    past = [...past.filter((p) => p.until > now), ...left(last, spots, now)];
    last = spots;
    for (const [el, spot] of tells) {
      const until = heldUntil(spot, past);
      free(el);
      if (until <= now) continue;
      el.setAttribute("data-hold", "");
      timers.set(el, setTimeout(() => free(el), until - now));
    }
    // What changes its size by itself (pictures that come in) moves what is under it.
    if (sizes) for (const el of root.querySelectorAll(".nt-page, .nt-col, .nt-col > *")) if (!seen.has(el)) { seen.add(el); sizes.observe(el); }
  };
  const held = (e: Event) => !!(e.target as Element | null)?.closest?.("[data-hold]");
  const onDown = (e: Event) => { began = held(e); };
  const onClick = (e: MouseEvent) => {
    // 0: from the keyboard.
    if (e.detail === 0 || !(began || held(e))) return;
    began = false;
    e.preventDefault();
    e.stopPropagation();
  };
  return {
    look,
    start(el: HTMLElement) {
      root = el;
      if (typeof ResizeObserver !== "undefined") sizes = new ResizeObserver(look);
      el.addEventListener("pointerdown", onDown, true);
      el.addEventListener("click", onClick, true);
      look();
      return () => {
        el.removeEventListener("pointerdown", onDown, true);
        el.removeEventListener("click", onClick, true);
        sizes?.disconnect();
        for (const b of [...timers.keys()]) free(b);
        root = null;
      };
    },
  };
}

/** For the box that holds the whole page, in the part that draws it: it looks after every drawing. */
export function useSteady<T extends HTMLElement>(): RefObject<T | null> {
  const box = useRef<T>(null);
  const [steady] = useState(createSteady);
  useEffect(() => (box.current ? steady.start(box.current) : undefined), [steady]);
  useLayoutEffect(() => steady.look());
  return box;
}
