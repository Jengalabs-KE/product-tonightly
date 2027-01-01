// No button or link of the page takes a press meant for what stood there a moment ago. The page keeps the places of its
// buttons as they are where it can. Where it can't (the night starts, a line of words comes in), one that lands where
// another one was in the last second is drawn pale and takes no press until that second is over. One that stays where
// it is is never held. What counts is the place on the screen: when the page is moved down, the browser can move it once
// more right after a change (to keep a line in view, or because the page got shorter). The keyboard and a screen reader
// are not held: they do not go by place.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

export const STILL_MS = 1000;
/** The page moves up or down this soon after a change: that was the browser, not the person. */
const SHIFT_MS = 200;

export interface Spot {
  /** The same button before and after: its `data-tells` or `data-same`, a link's address, else the element itself. */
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

/** It stands where it stood. */
export const stayed = (at: Spot, others: readonly Spot[]) => others.some((o) => o.id === at.id && same(o, at));
/** What stood somewhere until now, and does no longer. */
export const left = (before: readonly Spot[], after: readonly Spot[], now: number): Past[] =>
  before.filter((b) => !stayed(b, after)).map((spot) => ({ spot, until: now + STILL_MS }));
/** Until when a button that stands at `at` takes no press; 0: it takes one now. */
export const heldUntil = (at: Spot, past: readonly Past[]): number =>
  past.reduce((t, p) => (p.spot.id !== at.id && meet(p.spot, at) ? Math.max(t, p.until) : t), 0);

const PRESSED = "a, button, summary, input, label";
/** A link that the page uses for another address is another link. */
const idOf = (el: HTMLElement): unknown => el.dataset.tells ?? el.dataset.same ?? el.getAttribute("href") ?? el;
/** A screen reader's press has no size. Android says so of a finger too, and its screen reader sends no `detail`. */
const noFinger = (e: PointerEvent) => e.width === 0 && e.height === 0 && !/android/i.test(navigator.userAgent);

function createSteady() {
  let root: HTMLElement | null = null;
  let last: Spot[] = [];
  let past: Past[] = [];
  /** The press began on a button that was held. */
  let began = false;
  /** The press is a screen reader's. */
  let reader = false;
  let sizes: ResizeObserver | null = null;
  let parts: MutationObserver | null = null;
  const seen = new WeakSet<Element>();
  const timers = new Map<Element, ReturnType<typeof setTimeout>>();
  /** What is held, by its id: the page can draw the same button anew. */
  let holds = new Set<unknown>();
  /** How far the browser has moved the page by itself, and where the page was when last heard of. */
  let shifted = 0;
  let scrolled = 0;
  /** Before the last change: when it was, and what was known then. */
  let was = { at: -SHIFT_MS, last, past, holds };

  const free = (el: Element) => {
    el.removeAttribute("data-hold");
    clearTimeout(timers.get(el));
    timers.delete(el);
  };
  /** Reads where everything stands. After each change of the page, before it is drawn. */
  const look = () => {
    if (!root) return;
    const now = performance.now();
    // Moved, and no word of it yet: the change itself did that.
    shifted += scrollY - scrolled;
    scrolled = scrollY;
    const here: Array<[HTMLElement, Spot]> = [];
    // The foot of the website moves with the page's height.
    for (const el of [...root.querySelectorAll<HTMLElement>(PRESSED), ...document.querySelectorAll<HTMLElement>("footer a, footer button")]) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
      const spot: Spot = { id: idOf(el), x: r.x + scrollX, y: r.y + scrollY - shifted, w: r.width, h: r.height };
      here.push([el, spot]);
    }
    const [before, were] = [last, holds];
    last = here.map(([, spot]) => spot);
    const gone = left(before, last, now);
    if (gone.length && now - was.at > SHIFT_MS) was = { at: now, last: before, past, holds: were };
    past = [...past.filter((p) => p.until > now), ...gone];
    for (const el of [...timers.keys()]) free(el);
    holds = new Set();
    for (const [el, spot] of here) {
      const until = stayed(spot, before) && !were.has(spot.id) ? 0 : heldUntil(spot, past);
      if (until <= now) continue;
      holds.add(spot.id);
      el.setAttribute("data-hold", "");
      timers.set(el, setTimeout(() => free(el), until - now));
    }
    // What changes its size by itself (pictures that come in) moves what is under it.
    if (sizes) for (const el of root.querySelectorAll(".nt-page, .nt-col, .nt-col > *")) if (!seen.has(el)) { seen.add(el); sizes.observe(el); }
  };
  /** The page has moved. Right after a change: what was read in between was never to be seen. Else it was the person. */
  const shift = () => {
    if (scrollY === scrolled) return;
    if (performance.now() - was.at > SHIFT_MS) { scrolled = scrollY; return; }
    ({ last, past, holds } = was);
    look();
  };
  const held = (e: Event) => !!(e.target as Element | null)?.closest?.("[data-hold]");
  const onDown = (e: PointerEvent) => { shift(); began = held(e); reader = noFinger(e); };
  const onClick = (e: MouseEvent) => {
    shift();
    // 0: from the keyboard.
    if (e.detail === 0 || reader || !(began || held(e))) return;
    began = false;
    e.preventDefault();
    e.stopPropagation();
  };
  return {
    look,
    start(el: HTMLElement) {
      root = el;
      scrolled = scrollY;
      if (typeof ResizeObserver !== "undefined") sizes = new ResizeObserver(look);
      // A part of the page that draws itself anew (the album) does not come by useSteady.
      if (typeof MutationObserver !== "undefined") { parts = new MutationObserver(look); parts.observe(el, { childList: true, subtree: true }); }
      window.addEventListener("scroll", shift, { passive: true });
      document.addEventListener("pointerdown", onDown, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("auxclick", onClick, true);
      look();
      return () => {
        window.removeEventListener("scroll", shift);
        document.removeEventListener("pointerdown", onDown, true);
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("auxclick", onClick, true);
        parts?.disconnect();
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
