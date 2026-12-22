// Sheets and the swipe card carry on at the finger's speed (design/MOTION.md). jsdom has no animations, so
// Element.animate is stood in for here; test pages in a real browser were looked at by hand.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import * as v1 from "../src/index";
import * as v2 from "../src/v2";
import { Speed, SPRINGS, springPath } from "../src/lib/spring";

type Played = { frames: Array<Record<string, unknown>> | Record<string, unknown>; options: KeyframeAnimationOptions; onfinish: (() => void) | null; cancel: () => void; on: Element };
let played: Played[] = [];
const last = () => played.filter((p) => !p.options.pseudoElement).at(-1)!;
const ys = (p: Played) => (p.frames as Array<{ transform: string }>).map((f) => Number(/\((-?[\d.]+)px/.exec(f.transform)![1]));
const still = (on: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: on && q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  played = [];
  still(false);
  vi.stubGlobal("DOMMatrixReadOnly", class { m41: number; m42: number; constructor(t: string) { this.m41 = Number(/translateX\((-?[\d.]+)/.exec(t)?.[1] ?? 0); this.m42 = Number(/translateY\((-?[\d.]+)/.exec(t)?.[1] ?? 0); } });
  Element.prototype.animate = function (this: Element, frames: never, options: never) {
    const p: Played = { frames, options, onfinish: null, cancel: vi.fn(), on: this };
    played.push(p);
    return p as never;
  } as never;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
});
afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** jsdom has no PointerEvent: a mouse event with the fields the kit reads. */
function point(el: Element, type: string, at: { x?: number; y?: number; t: number }) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: at.x ?? 0, clientY: at.y ?? 0, button: 0 });
  Object.defineProperties(e, { pointerId: { value: 1 }, timeStamp: { value: 1000 + at.t } });
  fireEvent(el, e);
}

describe("the spring from where the finger let go", () => {
  it("uses the token numbers", () => {
    const { smooth, gentle } = v2.tokens.motion.spring;
    expect(SPRINGS).toEqual({ smooth, gentle });
  });
  it("starts where it is, ends exactly on target, and never takes longer than 350 ms", () => {
    for (const [from, to, v] of [[0, 600, 0], [120, 600, 3], [200, 0, 1], [-260, 0, -2], [3, 0, 0]] as const) {
      const p = springPath(from, to, v, SPRINGS.gentle);
      expect(p.points[0]).toBe(from);
      expect(p.points.at(-1)).toBe(to);
      expect(p.duration).toBeLessThanOrEqual(350);
      expect(Math.abs(p.points.at(-1)! - p.points.at(-2)!)).toBeLessThan(Math.max(6, Math.abs(to - from) * 0.03));
    }
  });
  it("the first frame goes at the finger's speed", () => {
    const p = springPath(100, 600, 2, SPRINGS.gentle);
    expect((p.points[1]! - p.points[0]!) / (1000 / 60)).toBeGreaterThan(1.9);
  });
  it("a finger that stopped before letting go has no speed", () => {
    const s = new Speed();
    s.add(0, 0); s.add(50, 25); s.add(100, 50);
    expect(s.read(50)).toBeCloseTo(2);
    expect(s.read(400)).toBe(0);
  });
});

describe.each([["first kit", v1.Sheet, ".tn-sheet-head"], ["newer kit", v2.Sheet, ".sheet-h"]] as const)("%s sheet", (_n, Sheet, handle) => {
  const onClose = vi.fn();
  function Demo({ stays = false }: { stays?: boolean }) {
    const [title, setTitle] = useState<string | null>("Pick a plan");
    return <Sheet open={title !== null} title={title ?? "Nothing"} onClose={() => { onClose(); if (!stays) setTitle(null); }}><p>{title ? "Saturday dinner" : "cleared"}</p></Sheet>;
  }
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  beforeEach(() => onClose.mockClear());

  it("comes up from its own height, and the dim fades in", () => {
    render(<Demo />);
    expect(ys(last())[0]).toBe(400);
    expect(ys(last()).at(-1)).toBe(0);
    expect(played.some((p) => p.options.pseudoElement === "::before")).toBe(true);
  });
  it("has a closing move, keeps its words during it, takes no taps, then goes", () => {
    render(<Demo />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog()!.textContent).toContain("Pick a plan");
    expect(dialog()!.textContent).toContain("Saturday dinner");
    expect(dialog()!.parentElement!.hasAttribute("inert")).toBe(true);
    expect(ys(last()).at(-1)).toBe(400);
    act(() => last().onfinish!());
    expect(dialog()).toBeNull();
  });
  it("follows the finger exactly, and a short slow drag goes back up", () => {
    render(<Demo />);
    const h = document.querySelector(handle)!;
    point(h, "pointerdown", { y: 100, t: 0 });
    point(h, "pointermove", { y: 160, t: 100 });
    expect(dialog()!.style.transform).toBe("translateY(60px)");
    point(h, "pointerup", { y: 160, t: 400 });
    expect(onClose).not.toHaveBeenCalled();
    expect(ys(last())[0]).toBe(60);
    expect(ys(last()).at(-1)).toBe(0);
  });
  it("closes past a third of its height, or on a flick, from where the finger left it", () => {
    render(<Demo />);
    const h = document.querySelector(handle)!;
    point(h, "pointerdown", { y: 100, t: 0 });
    point(h, "pointermove", { y: 130, t: 15 });
    point(h, "pointermove", { y: 160, t: 30 });
    point(h, "pointerup", { y: 160, t: 30 });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(ys(last())[0]).toBe(60);
    expect(ys(last())[1]! - 60).toBeGreaterThan(25);
  });
  it("goes back up when the page keeps it open", async () => {
    render(<Demo stays />);
    const h = document.querySelector(handle)!;
    point(h, "pointerdown", { y: 0, t: 0 });
    point(h, "pointermove", { y: 300, t: 200 });
    point(h, "pointerup", { y: 300, t: 500 });
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(ys(last())[0]).toBe(300);
    expect(ys(last()).at(-1)).toBe(0);
  });
  it("a drag does not start on the close button or on the content", () => {
    render(<Demo />);
    for (const el of [screen.getAllByRole("button", { name: "Close" }).at(-1)!, screen.getByText("Saturday dinner")]) {
      point(el, "pointerdown", { y: 0, t: 0 });
      point(el, "pointermove", { y: 200, t: 50 });
      expect(dialog()!.style.transform).toBe("");
    }
  });
  it("Reduce Motion: a 150 ms fade in and out, nothing slides", () => {
    still(true);
    render(<Demo />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(played.map((p) => [p.frames, p.options.duration])).toEqual([[{ opacity: [0, 1] }, 150], [{ opacity: [1, 0] }, 150]]);
  });
});

describe("swipe card", () => {
  const onVote = vi.fn();
  const xs = () => (last().frames as Array<{ transform: string }>).map((f) => Number(/\((-?[\d.]+)px/.exec(f.transform)![1]));
  const props = { meta: "Rooftop", art: "rooftop", reasons: [] as v1.Reason[], onVote } as const;
  const show = () => {
    const r = render(<v1.SwipeCard name="Lantern House" {...props} />);
    return { ...r, card: screen.getByRole("group", { name: /Lantern House/ }) };
  };
  const swipe = (card: Element, to: number, type = "pointerup") => {
    point(card, "pointerdown", { x: 0, t: 0 });
    point(card, "pointermove", { x: to / 2, t: 20 });
    point(card, "pointermove", { x: to, t: 40 });
    point(card, type, { x: to, t: 40 });
  };
  beforeEach(() => onVote.mockClear());

  it("follows the finger, and shows the stamp exactly when letting go would vote", () => {
    const { card } = show();
    point(card, "pointerdown", { x: 0, t: 0 });
    point(card, "pointermove", { x: 90, t: 20 });
    expect(card.style.transform).toContain("translateX(90px)");
    expect(card.textContent).not.toContain("IN");
    point(card, "pointermove", { x: 91, t: 40 });
    expect(card.textContent).toContain("IN");
  });
  it("leaves at the finger's speed and votes once it has left", () => {
    const { card } = show();
    swipe(card, -120);
    expect(xs()[0]).toBe(-120);
    expect(xs()[1]! + 120).toBeLessThan(-40);
    expect(onVote).not.toHaveBeenCalled();
    act(() => last().onfinish!());
    expect(onVote.mock.calls).toEqual([["pass"]]);
    expect(card.style.transform).toContain("translateX(0px)");
    expect(card.textContent).not.toContain("PASS");
  });
  it("a short drag springs back from where it was, with no vote", () => {
    const { card } = show();
    swipe(card, 60);
    expect(xs()[0]).toBe(60);
    expect(xs().at(-1)).toBe(0);
    expect(onVote).not.toHaveBeenCalled();
  });
  it("a new touch catches it on its way out and takes the vote back", () => {
    const { card } = show();
    swipe(card, 120);
    card.style.transform = "translateX(200px)";
    point(card, "pointerdown", { x: 300, t: 100 });
    expect(last().cancel).toHaveBeenCalled();
    expect(card.style.transform).toContain("translateX(200px)");
    point(card, "pointermove", { x: 120, t: 200 });
    point(card, "pointerup", { x: 120, t: 400 });
    expect(xs()[0]).toBe(20);
    expect(onVote).not.toHaveBeenCalled();
  });
  it("the vote is never lost: a press elsewhere, or leaving the page, casts it at once and once only", () => {
    const { card, unmount } = show();
    swipe(card, 120);
    act(() => point(document.body, "pointerdown", { t: 60 }));
    expect(onVote.mock.calls).toEqual([["in"]]);
    swipe(card, -120);
    unmount();
    expect(onVote.mock.calls).toEqual([["in"], ["pass"]]);
  });
  it("a reload or a closed tab while it is leaving sends the vote, once", () => {
    const { card } = show();
    swipe(card, 120);
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(onVote.mock.calls).toEqual([["in"]]);
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(onVote).toHaveBeenCalledTimes(1);
  });
  // A keyboard or a screen reader presses with no pointerdown: the swipe still goes first, so the press is the newer choice.
  it.each(["click", "keydown"])("a %s on a button elsewhere comes after the swipe's vote", (type) => {
    const order: string[] = [];
    onVote.mockImplementationOnce((v) => order.push(v));
    const { card } = show();
    render(<button onClick={() => order.push("button")} onKeyDown={() => order.push("button")}>Maybe</button>);
    swipe(card, 120);
    const button = screen.getByRole("button", { name: "Maybe" });
    act(() => void (type === "click" ? fireEvent.click(button) : fireEvent.keyDown(button, { key: "Enter" })));
    expect(order).toEqual(["in", "button"]);
  });
  it("switching to another app while it is leaving sends the vote, once", () => {
    const { card } = show();
    swipe(card, 120);
    const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(onVote).not.toHaveBeenCalled();
    state.mockReturnValue("hidden");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(onVote.mock.calls).toEqual([["in"]]);
  });
  describe("its own round buttons, which change place with the card", () => {
    const saved: string[] = [];
    function Deck() {
      const [left, setLeft] = useState(["Saffron Yard", "Blue Door Bar"]);
      const vote = (v: v1.Vote) => { saved.push(`${left[0]} ${v}`); setLeft(left.slice(1)); };
      return left[0] ? <div><v1.SwipeCard {...props} name={left[0]} onVote={vote} /><v1.RoundVoteButtons placeName={left[0]} onVote={vote} /></div> : null;
    }
    const start = () => {
      saved.length = 0;
      render(<Deck />);
      const card = screen.getByRole("group", { name: /Saffron Yard/ });
      swipe(card, 120);
      return card;
    };
    const pass = () => screen.getByRole("button", { name: /^Pass on / });

    it("a press while the card is leaving is the vote for that card's place, and the only one", () => {
      start();
      const away = last();
      point(pass(), "pointerdown", { t: 60 });
      expect(away.cancel).toHaveBeenCalled(); // so it cannot leave before the click
      fireEvent.click(pass());
      expect(saved).toEqual(["Saffron Yard pass"]);
      expect(screen.getByRole("group", { name: /Blue Door Bar/ })).toBeTruthy();
    });
    it("the same for a screen reader's click, with no pointer", () => {
      start();
      fireEvent.click(pass());
      expect(saved).toEqual(["Saffron Yard pass"]);
    });
    it("the same for the space bar; the card is back in the middle before the click", () => {
      const card = start();
      fireEvent.keyDown(pass(), { key: " " });
      expect(card.style.transform).toContain("translateX(0px)");
      expect(card.textContent).not.toContain("IN");
      fireEvent.click(pass());
      expect(saved).toEqual(["Saffron Yard pass"]);
    });
    it("Tab on a button leaves the swipe's vote alone", () => {
      start();
      fireEvent.keyDown(pass(), { key: "Tab" });
      expect(saved).toEqual([]);
      act(() => last().onfinish!());
      expect(saved).toEqual(["Saffron Yard in"]);
    });
  });
  it("a click or a key on the card itself does not hurry the vote", () => {
    const { card } = show();
    swipe(card, 120);
    fireEvent.click(card);
    fireEvent.keyDown(card, { key: "Tab" });
    expect(onVote).not.toHaveBeenCalled();
  });
  it("a touch the browser took for scrolling is not a vote", () => {
    const { card } = show();
    swipe(card, 200, "pointercancel");
    expect(xs().at(-1)).toBe(0);
    expect(onVote).not.toHaveBeenCalled();
  });
  it("Reduce Motion: votes at once, nothing flies", () => {
    still(true);
    const { card } = show();
    swipe(card, 120);
    expect(onVote.mock.calls).toEqual([["in"]]);
    swipe(card, 40);
    expect(played).toEqual([]);
  });
});

it("a thrown card cannot make the page wider", () => {
  expect(readFileSync(resolve(__dirname, "../src/styles/kit.css"), "utf8")).toContain("html:has(.tn-swipe), html:has(.tn-swipe) body { overflow-x: clip; }");
});
