// The kit's touch parts (premium feel, group P1). jsdom has no finger and no layout: the gesture hooks are caught here
// and driven by hand, and boxes get a made-up size. How it feels and how smooth it is can only be judged on a phone.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { Keyboard, Platform, Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Phase = "onBegin" | "onActivate" | "onUpdate" | "onDeactivate" | "onFinalize";
type Config = Partial<Record<Phase, (e?: unknown) => void>> & { minDuration?: number; enabled?: boolean };
const pans: Config[] = [];
const holds: Config[] = [];
const touchActions: unknown[] = [];
vi.mock("react-native-gesture-handler", async (load) => {
  const { useEffect, useRef } = await import("react");
  return {
    ...(await load<object>()),
    // Every draw adds its configs, so the newest are at the end. Like the library on web, Android and iOS, a gesture
    // turned off under a live touch cancels that touch.
    usePanGesture: (c: Config) => {
      const touch = useRef({ down: false, active: false });
      const got: Config = {
        ...c,
        onBegin: () => { touch.current = { down: true, active: false }; c.onBegin?.(); },
        onActivate: () => { touch.current.active = true; c.onActivate?.(); },
        onFinalize: () => { touch.current.down = false; c.onFinalize?.(); },
      };
      const latest = useRef(got);
      latest.current = got;
      useEffect(() => {
        if (c.enabled !== false || !touch.current.down) return;
        if (touch.current.active) latest.current.onDeactivate?.({ velocityX: 0, velocityY: 0, canceled: true });
        latest.current.onFinalize?.();
      }, [c.enabled]);
      pans.push(got);
      return got;
    },
    useLongPressGesture: (c: Config) => { holds.push(c); return c; },
    GestureDetector: ({ children, touchAction }: { children: ReactNode; touchAction?: string }) => { touchActions.push(touchAction); return children; },
  };
});

// jsdom counts frame time from when its window opened, and the motion library from when the process did: one clock for both.
window.requestAnimationFrame = globalThis.requestAnimationFrame = (cb) => Number(setTimeout(() => cb(performance.now()), 8));
window.cancelAnimationFrame = globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

/** Sizes by test id; everything else is 0, as jsdom has it. */
const boxes: Record<string, [w: number, h: number]> = {};
Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get(this: HTMLElement) { return boxes[this.dataset.testid ?? ""]?.[0] ?? boxes["*"]?.[0] ?? 0; } });
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return boxes[this.dataset.testid ?? ""]?.[1] ?? boxes["*"]?.[1] ?? 0; } });
/** Tells every watched box to measure itself again, after a test changes its size. */
const watched = new Map<Element, () => void>();
const relayout = () => act(async () => { watched.forEach((f) => f()); await new Promise((r) => setTimeout(r, 30)); });
window.ResizeObserver = class {
  constructor(private cb: ResizeObserverCallback) {}
  observe(target: Element) {
    const tell = () => { if (boxes["*"]) this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver); };
    watched.set(target, tell);
    queueMicrotask(tell);
  }
  unobserve() {}
  disconnect() {}
};

import { RoundVoteButtons, SwipeCard, TimeRangeSlider } from "../src/index";
import {
  CardRowSkeleton, FormSkeleton, HapticsProvider, ListRowSkeleton, Photo, PlacePageSkeleton, PressMenu, Pressable, ReduceMotionProvider, Segmented, Sheet, SwipeRow,
  Switch, ThemeProvider, Toast, type SwipeAction,
} from "../src/v2";
import { Pop } from "../src/v2/playParts";

const felt = vi.fn();
const Kit = ({ children, reduced = false }: { children: ReactNode; reduced?: boolean }) => (
  <ThemeProvider theme="light"><HapticsProvider engine={felt}><ReduceMotionProvider on={reduced}>{children}</ReduceMotionProvider></HapticsProvider></ThemeProvider>
);
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const flush = () => wait(30);
const css = (el: Element | null) => (el as HTMLElement).style;
/** A finger from rest: down, moved to `by`, let go at `velocity`. */
const drag = async (g: Config, by: { x?: number; y?: number }, velocity = 0, letGo = true) => {
  await act(async () => {
    g.onBegin?.();
    g.onActivate?.();
    g.onUpdate?.({ translationX: by.x ?? 0, translationY: by.y ?? 0 });
    await Promise.resolve();
  });
  if (!letGo) return;
  await act(async () => {
    g.onDeactivate?.({ velocityX: velocity, velocityY: velocity, canceled: false });
    g.onFinalize?.();
    await Promise.resolve();
  });
};

beforeEach(() => { pans.length = 0; holds.length = 0; touchActions.length = 0; watched.clear(); felt.mockClear(); for (const k of Object.keys(boxes)) delete boxes[k]; });
afterEach(() => vi.useRealTimers());

describe("M3-04 Pressable", () => {
  const press = (el: Element) => fireEvent.mouseDown(el, { button: 0 });
  const letGo = (el: Element) => fireEvent.mouseUp(el, { button: 0 });
  it("presses to 0.97 with a slight dim, and comes back", async () => {
    render(<Kit><Pressable role="button" aria-label="Go"><Text>Go</Text></Pressable></Kit>);
    const el = screen.getByRole("button");
    press(el);
    await waitFor(() => expect(css(el).transform).toBe("scale(0.97)"));
    expect(Number(css(el).opacity)).toBeLessThan(1);
    letGo(el);
    await waitFor(() => expect(css(el).transform).toBe("scale(1)"));
    await waitFor(() => expect(css(el).opacity).toBe("1"));
  });
  it("Reduce Motion: dims and does not shrink", async () => {
    render(<Kit reduced><Pressable role="button" aria-label="Go"><Text>Go</Text></Pressable></Kit>);
    const el = screen.getByRole("button");
    press(el);
    await waitFor(() => expect(Number(css(el).opacity)).toBeLessThan(1));
    expect(css(el).transform).toBe("scale(1)");
    letGo(el);
  });
  it("keeps the caller's own opacity and transform under the press", () => {
    render(<Kit><Pressable role="button" aria-label="Go" style={{ opacity: 0.5, transform: [{ rotate: "3deg" }] }}><Text>Go</Text></Pressable></Kit>);
    const el = screen.getByRole("button");
    expect(css(el).opacity).toBe("0.5");
    expect(css(el).transform).toBe("rotate(3deg) scale(1)");
  });
  it("plays its haptic on a tap and nothing when it is off or has none", () => {
    const tap = vi.fn();
    render(<Kit>
      <Pressable role="button" aria-label="Loud" haptic="selection" onPress={tap}><Text>a</Text></Pressable>
      <Pressable role="button" aria-label="Quiet" onPress={tap}><Text>b</Text></Pressable>
      <Pressable role="button" aria-label="Off" disabled haptic="light" onPress={tap}><Text>c</Text></Pressable>
    </Kit>);
    for (const name of ["Loud", "Quiet", "Off"]) fireEvent.click(screen.getByRole("button", { name }));
    expect(tap).toHaveBeenCalledTimes(2);
    expect(felt.mock.calls).toEqual([["selection"]]);
  });
  it("dim: dims and keeps its size", async () => {
    render(<Kit><Pressable role="button" aria-label="Link" feedback="dim"><Text>Link</Text></Pressable></Kit>);
    const el = screen.getByRole("button");
    press(el);
    await waitFor(() => expect(Number(css(el).opacity)).toBeLessThan(0.9));
    expect(css(el).transform).toBe("scale(1)");
    letGo(el);
  });
  it("a grouped row gets a highlight and keeps its size", async () => {
    render(<Kit><Pressable role="button" aria-label="Row" feedback="row" highlight="rgb(1, 2, 3)"><Text>Row</Text></Pressable></Kit>);
    const el = screen.getByRole("button");
    press(el);
    await waitFor(() => expect(css(el).backgroundColor.replace(/ /g, "")).toContain("(1,2,3"));
    expect(css(el).transform).toBe("");
    letGo(el);
  });
});

describe("M3-05 thumbs that slide", () => {
  const options = [{ value: "a", label: "One" }, { value: "b", label: "Two" }, { value: "c", label: "Three" }];
  const seg = (value: string, reduced = false) => <Kit reduced={reduced}><Segmented label="Show" options={options} value={value} onChange={() => undefined} /></Kit>;
  it("the segment thumb moves to the chosen segment, passing the places between", async () => {
    boxes["*"] = [304, 36];
    const { rerender } = render(seg("a"));
    const thumb = await screen.findByTestId("segment-thumb");
    const x = () => Number(/translateX\(([-\d.]+)px\)/.exec(css(thumb).transform)?.[1]);
    expect(x()).toBe(0);
    rerender(seg("c"));
    await waitFor(() => { expect(x()).toBeGreaterThan(5); }, { interval: 5 });
    await waitFor(() => expect(x()).toBeCloseTo(198.667, 0), { timeout: 3000 });
  });
  it("Reduce Motion: it is there at once and fades in", async () => {
    boxes["*"] = [304, 36];
    const { rerender } = render(seg("a", true));
    const thumb = await screen.findByTestId("segment-thumb");
    rerender(seg("c", true));
    await waitFor(() => expect(css(thumb).transform).toContain("198.667"), { interval: 5 });
    await waitFor(() => expect(css(thumb).opacity).toBe("1"));
  });
  it("the switch knob slides 20 points", async () => {
    const sw = (on: boolean) => <Kit><Switch label="Low data" checked={on} onChange={() => undefined} /></Kit>;
    const { container, rerender } = render(sw(false));
    expect(container.innerHTML).toContain("translateX(0px)");
    rerender(sw(true));
    await waitFor(() => expect(container.innerHTML).toContain("translateX(20px)"), { timeout: 3000 });
  });
});

describe("M3-08 Photo", () => {
  it("fades in over 180 ms, over a blurred copy when there is one, and in 150 ms under Reduce Motion", () => {
    const { container, rerender } = render(<Kit><Photo uri="https://example.com/a.jpg" height={100} blurhash="L00000" alt="A bar" /></Kit>);
    const img = () => container.querySelector("img")!;
    expect([img().dataset.fade, img().dataset.blurhash, img().dataset.fit]).toEqual(["180", "L00000", "cover"]);
    expect(screen.getByRole("img", { name: "A bar" })).toBeTruthy();
    rerender(<Kit reduced><Photo uri="https://example.com/a.jpg" height={100} /></Kit>);
    expect([img().dataset.fade, img().dataset.blurhash]).toEqual(["150", undefined]);
    // No copy: the box has its own colour, so there is never a hole.
    expect(css(img().parentElement).backgroundColor).not.toBe("");
  });
});

describe("M3-09 Pop", () => {
  const pop = (n: number, reduced = false) => <Kit reduced={reduced}><Pop motionId="reaction-burst" trigger={n} shape={{ kind: "pop", peak: 1.3 }}><Text testID="in">x</Text></Pop></Kit>;
  const box = () => screen.getByTestId("in").parentElement;
  it("grows and settles when its trigger changes; Reduce Motion only fades", async () => {
    const { rerender, unmount } = render(pop(1));
    await flush();
    rerender(pop(2));
    let top = 0;
    await waitFor(() => { top = Math.max(top, Number(/scale\(([\d.]+)\)/.exec(css(box()).transform)?.[1])); expect(top).toBeGreaterThan(1.05); }, { interval: 5 });
    await waitFor(() => expect(Number(/scale\(([\d.]+)\)/.exec(css(box()).transform)?.[1])).toBeCloseTo(1, 1), { timeout: 3000 });
    unmount();
    render(pop(1, true)).rerender(pop(2, true));
    await waitFor(() => expect(css(box()).opacity).toBe("1"));
    expect(css(box()).transform).not.toContain("scale");
  });
});

describe("M6-01 Sheet", () => {
  const size = () => { boxes["*"] = [390, 800]; boxes.sheet = [390, 400]; };
  const y = () => Number(/translateY\(([-\d.]+)px\)/.exec(css(screen.getByTestId("sheet")).transform)?.[1]);
  const sheet = (open: boolean, onClose: () => void, reduced = false, title = "Filters") => <Kit reduced={reduced}><Sheet open={open} title={title} onClose={onClose}><Text>Body</Text></Sheet></Kit>;
  const bar = () => pans.at(-2)!;
  const settled = () => waitFor(() => expect(y()).toBeCloseTo(400, 0), { timeout: 3000 });

  it("rises from the bottom to its rest", async () => {
    size();
    render(sheet(true, () => undefined));
    // jsdom's window has no height, so a start from anywhere but the measured bottom would show here.
    await waitFor(() => { expect(y()).toBeGreaterThan(500); expect(y()).toBeLessThan(795); }, { interval: 5 });
    await settled();
    expect(felt.mock.calls).toEqual([["light"]]);
  });
  it("follows the finger, and gives way less and less above its top", async () => {
    size();
    render(sheet(true, () => undefined));
    await settled();
    await drag(bar(), { y: 120 }, 0, false);
    await waitFor(() => expect(y()).toBeCloseTo(520, 0));
    await act(async () => bar().onUpdate!({ translationY: -200 }));
    await waitFor(() => expect(y()).toBeLessThan(400));
    expect(y()).toBeGreaterThan(340);
  });
  it("a short drag comes back; a drag past half way closes after it has left", async () => {
    size();
    const onClose = vi.fn();
    render(sheet(true, onClose));
    await settled();
    await drag(bar(), { y: 60 });
    await settled();
    expect(onClose).not.toHaveBeenCalled();
    await drag(bar(), { y: 260 }, 800);
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(y()).toBeCloseTo(800, 0);
  });
  it("comes back when the screen says no to closing", async () => {
    size();
    render(sheet(true, () => undefined));
    await settled();
    await drag(bar(), { y: 260 }, 800);
    await waitFor(() => expect(y()).toBeCloseTo(800, 0), { timeout: 3000 });
    await settled();
  });
  it("closed by its screen, it slides out with its content and then goes", async () => {
    size();
    const { rerender } = render(sheet(true, () => undefined));
    await settled();
    rerender(sheet(false, () => undefined));
    expect(screen.getByText("Body")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("sheet")).toBeNull(), { timeout: 3000 });
  });
  it.each([["still", false], ["dragging", false], ["still", true], ["dragging", true]])("closed by its screen with a finger %s on it (reduced %s), it still leaves", async (finger, reduced) => {
    size();
    const { rerender } = render(sheet(true, () => undefined, reduced));
    await settled();
    if (finger === "still") await act(async () => { bar().onBegin!(); });
    else await drag(bar(), { y: 40 }, 0, false);
    rerender(sheet(false, () => undefined, reduced));
    await waitFor(() => expect(screen.queryByTestId("sheet")).toBeNull(), { timeout: 3000 });
  });
  it("on its way out it is gone once past the bottom edge, not when the spring has fully rested", async () => {
    size();
    const { rerender } = render(sheet(true, () => undefined));
    await settled();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
    rerender(sheet(false, () => undefined));
    await act(() => vi.advanceTimersByTimeAsync(450));
    expect(screen.queryByTestId("sheet")).toBeNull();
  });
  it("a press inside a sheet on its way out does nothing", async () => {
    size();
    const go = vi.fn();
    const at = (open: boolean) => <Kit><Sheet open={open} title="Sure?" onClose={() => undefined}><Pressable role="button" aria-label="Lock and decide" onPress={go}><Text>Lock</Text></Pressable></Sheet></Kit>;
    const { rerender } = render(at(true));
    await settled();
    rerender(at(false));
    fireEvent.click(screen.getByText("Lock"));
    expect(go).not.toHaveBeenCalled();
  });
  it("a sheet that grows under a finger takes its new place when let go", async () => {
    size();
    render(<Kit><Sheet open title="Filters" onClose={() => undefined}><Text>Body</Text></Sheet></Kit>);
    await settled();
    const panel = y();
    await act(async () => { bar().onBegin!(); });
    boxes.sheet = [390, 560];
    await relayout();
    expect(y()).toBeCloseTo(panel, 0);
    await act(async () => { bar().onFinalize!(); });
    await waitFor(() => expect(y()).toBeCloseTo(240, 0), { timeout: 3000 });
  });
  it("a new detent while open is followed", async () => {
    size();
    const at = (detent: "medium" | "large") => <Kit><Sheet open title="Filters" detent={detent} onClose={() => undefined}><Text>Body</Text></Sheet></Kit>;
    const { rerender } = render(at("medium"));
    await settled();
    rerender(at("large"));
    expect(parseFloat(css(screen.getByTestId("sheet")).height)).toBeCloseTo(94, 0);
    boxes.sheet = [390, 752];
    await relayout();
    await waitFor(() => expect(y()).toBeCloseTo(48, 0), { timeout: 3000 });
  });
  describe("a medium sheet with more to read, and Android's keyboard", () => {
    const was = Platform.OS;
    const heard: Record<string, (e?: unknown) => void> = {};
    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { value: "android", configurable: true, writable: true });
      vi.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e?: unknown) => void) => { heard[name] = f; return { remove: () => undefined }; }) as unknown as typeof Keyboard.addListener);
    });
    afterEach(() => {
      Object.defineProperty(Platform, "OS", { value: was, configurable: true, writable: true });
      vi.mocked(Keyboard.addListener).mockRestore();
    });
    // The window is 800 high and the keyboard begins at 456.
    // Over it a short sheet and a tall one are the same: 94% of 456. Rounded, the two would be a hair apart.
    const OVER = 428.64;
    const keyboard = async (up: boolean, panel: number) => {
      boxes["sheet-room"] = [390, up ? 456 : 800];
      boxes.sheet = [390, panel];
      await act(async () => (up ? heard.keyboardDidShow!({ endCoordinates: { screenY: 456 } }) : heard.keyboardDidHide!()));
      await relayout();
    };
    const pullUp = async (panel: number) => {
      await drag(bar(), { y: -40 }, -1500);
      boxes.sheet = [390, panel];
      await relayout();
    };
    const open = async () => {
      size();
      boxes["sheet-scroll"] = [390, 300];
      boxes["sheet-room"] = [390, 800];
      boxes.sheet = [390, 440];
      render(<Kit><Sheet open title="Report" onClose={() => undefined}><Text>Body</Text></Sheet></Kit>);
      await waitFor(() => expect(y()).toBeCloseTo(360, 0), { timeout: 3000 });
    };
    const rests = (at: number) => waitFor(() => expect(y()).toBeCloseTo(at, 0), { timeout: 3000 });

    it("pulled up before the keyboard came, a drag down does not leave it behind the keyboard", async () => {
      await open();
      await pullUp(752);
      await rests(48);
      await keyboard(true, OVER);
      await rests(27);
      await drag(bar(), { y: 190 });
      await rests(27);
    });
    it("pulled up over the keyboard, it has its half height again when the keyboard goes", async () => {
      await open();
      await keyboard(true, OVER);
      await rests(27);
      await pullUp(OVER);
      await keyboard(false, 752);
      await rests(48);
      await drag(bar(), { y: 300 });
      await rests(360);
    });
  });
  it("Reduce Motion: it fades in where it belongs, and still follows the finger", async () => {
    size();
    render(sheet(true, () => undefined, true));
    await waitFor(() => expect(y()).toBe(400), { interval: 5 });
    await waitFor(() => expect(css(screen.getByTestId("sheet")).opacity).toBe("1"));
    await drag(bar(), { y: 50 }, 0, false);
    await waitFor(() => expect(y()).toBe(450));
  });
  it("a sheet that opens while another leaves ends the first one: never two at once", async () => {
    size();
    const two = (a: boolean, b: boolean) => <Kit><Sheet open={a} title="First" onClose={() => undefined}><Text>1</Text></Sheet><Sheet open={b} title="Second" onClose={() => undefined}><Text>2</Text></Sheet></Kit>;
    const { rerender } = render(two(true, false));
    await settled();
    rerender(two(false, false));
    expect(screen.getByText("1")).toBeTruthy();
    rerender(two(false, true));
    await waitFor(() => expect(screen.getByText("2")).toBeTruthy());
    expect(screen.queryByText("1")).toBeNull();
  });
});

describe("M7-01 swipe card", () => {
  const card = (onVote: (v: string) => void, reduced = false) => <Kit reduced={reduced}><SwipeCard name="Lantern House" meta="Bar" art="rooftop" reasons={[]} width={300} onVote={onVote} /></Kit>;
  const look = () => css(screen.getByTestId("swipe-card"));
  it("follows and tilts, says so when it passes the line, and flies off before it votes", async () => {
    const vote = vi.fn();
    render(card(vote));
    await drag(pans.at(-1)!, { x: 60 }, 0, false);
    await waitFor(() => expect(look().transform).toBe("translateX(60px) rotate(1.5deg)"));
    expect(felt).not.toHaveBeenCalled();
    await drag(pans.at(-1)!, { x: 120 }, 0, false);
    expect(await screen.findByText("IN")).toBeTruthy();
    expect(felt.mock.calls).toEqual([["medium"]]);
    await act(async () => { pans.at(-1)!.onDeactivate!({ velocityX: 700, canceled: false }); });
    expect(vote).not.toHaveBeenCalled();
    await waitFor(() => expect(vote.mock.calls).toEqual([["in"]]), { timeout: 3000 });
  });
  it("votes as soon as it is past the screen's edge, not when the spring rests", async () => {
    let at = 0;
    const vote = vi.fn(() => { at = Number(/translateX\(([-\d.]+)px\)/.exec(look().transform)?.[1]); });
    render(card(vote));
    await drag(pans.at(-1)!, { x: 120 });
    await waitFor(() => expect(vote).toHaveBeenCalledTimes(1), { timeout: 3000, interval: 5 });
    expect(at).toBeGreaterThanOrEqual(300);
    expect(at).toBeLessThan(440);
    await wait(700);
    expect(vote).toHaveBeenCalledTimes(1);
  });
  it("taken down on its way out, the vote is still sent, once", async () => {
    const vote = vi.fn();
    const { unmount } = render(card(vote));
    await drag(pans.at(-1)!, { x: -120 });
    expect(vote).not.toHaveBeenCalled();
    unmount();
    expect(vote.mock.calls).toEqual([["pass"]]);
  });
  it("caught and held, then taken down: no vote", async () => {
    const vote = vi.fn();
    const { unmount } = render(card(vote));
    await drag(pans.at(-1)!, { x: -120 });
    await act(async () => { pans.at(-1)!.onBegin!(); });
    unmount();
    expect(vote).not.toHaveBeenCalled();
  });
  it("the round buttons leave a card that is already flying alone", async () => {
    const swiped = vi.fn();
    const tapped = vi.fn();
    render(<Kit><SwipeCard name="Lantern House" meta="Bar" art="rooftop" reasons={[]} width={300} onVote={swiped} /><RoundVoteButtons placeName="Lantern House" onVote={tapped} /></Kit>);
    const pass = () => fireEvent.click(screen.getByRole("button", { name: "Pass on Lantern House" }));
    await drag(pans.at(-1)!, { x: 120 });
    pass();
    await waitFor(() => expect(swiped.mock.calls).toEqual([["in"]]), { timeout: 3000 });
    expect(tapped).not.toHaveBeenCalled();
    pass();
    expect(tapped.mock.calls).toEqual([["pass"]]);
  });
  it("a flick short of the line is no vote", async () => {
    const vote = vi.fn();
    render(card(vote));
    await drag(pans.at(-1)!, { x: 29 }, 650);
    await wait(700);
    expect(vote).not.toHaveBeenCalled();
  });
  it("Reduce Motion: a voted card can be caught while it fades", async () => {
    const vote = vi.fn();
    render(card(vote, true));
    await drag(pans.at(-1)!, { x: -120 });
    await act(async () => { pans.at(-1)!.onBegin!(); });
    await wait(400);
    expect(vote).not.toHaveBeenCalled();
    expect(look().opacity).toBe("1");
    await act(async () => { pans.at(-1)!.onFinalize!(); });
    await waitFor(() => expect(vote.mock.calls).toEqual([["pass"]]));
  });
  it("a cancelled swipe takes its stamp with it and does not vote", async () => {
    const vote = vi.fn();
    render(card(vote));
    await drag(pans.at(-1)!, { x: 120 }, 0, false);
    expect(await screen.findByText("IN")).toBeTruthy();
    await act(async () => { pans.at(-1)!.onDeactivate!({ velocityX: 0, canceled: true }); pans.at(-1)!.onFinalize!(); });
    await waitFor(() => expect(screen.queryByText("IN")).toBeNull());
    await wait(500);
    expect(vote).not.toHaveBeenCalled();
  });
  it("leaves up and down scrolling to the browser", () => {
    render(card(vi.fn()));
    expect(touchActions.at(-1)).toBe("pan-y");
  });
  it("can be caught while it flies: no vote until it is let go", async () => {
    const vote = vi.fn();
    render(card(vote));
    await drag(pans.at(-1)!, { x: -120 }, -700);
    await act(async () => { pans.at(-1)!.onBegin!(); });
    await wait(500);
    expect(vote).not.toHaveBeenCalled();
    await act(async () => { pans.at(-1)!.onUpdate!({ translationX: 400 }); pans.at(-1)!.onDeactivate!({ velocityX: 0, canceled: false }); });
    await waitFor(() => expect(vote).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });
  it("a small drag comes back with no vote", async () => {
    const vote = vi.fn();
    render(card(vote));
    await drag(pans.at(-1)!, { x: 50 });
    await waitFor(() => expect(look().transform).toContain("rotate(-1.5deg)"), { timeout: 3000 });
    expect(vote).not.toHaveBeenCalled();
  });
  it("Reduce Motion: no tilt, and the voted card fades", async () => {
    const vote = vi.fn();
    render(card(vote, true));
    await drag(pans.at(-1)!, { x: -120 }, 0, false);
    await waitFor(() => expect(look().transform).toBe("translateX(-120px) rotate(-1.5deg)"));
    await act(async () => { pans.at(-1)!.onDeactivate!({ velocityX: 0, canceled: false }); });
    await waitFor(() => expect(vote.mock.calls).toEqual([["pass"]]));
  });
});

describe("M7-02 time slider", () => {
  it("one haptic and one change for each step, and a handle stops one step from the other", async () => {
    boxes["*"] = [322, 44]; // 300 of track: 25 points a step
    const seen: [number, number][] = [];
    render(<Kit><TimeRangeSlider min={1080} max={1260} step={15} value={[1080, 1140]} onChange={(v) => seen.push(v)} /></Kit>);
    await flush();
    const first = pans.at(-2)!;
    await act(async () => { first.onBegin!(); });
    for (const x of [5, 20, 30, 52, 300]) await act(async () => { first.onUpdate!({ translationX: x }); });
    await act(async () => { first.onFinalize!(); });
    expect(seen).toEqual([[1095, 1140], [1110, 1140], [1125, 1140]]);
    expect(felt.mock.calls).toEqual([["selection"], ["selection"], ["selection"]]);
  });
});

describe("M7-03 swipe row and press menu", () => {
  const setup = (over: Partial<Parameters<typeof SwipeRow>[0]> = {}) => {
    boxes["*"] = [300, 60];
    const hide = vi.fn();
    const mute = vi.fn();
    const open = vi.fn();
    const actions: SwipeAction[] = [{ key: "hide", label: "Hide", icon: "x", tone: "danger", onPress: hide }, { key: "mute", label: "Mute", icon: "bell", onPress: mute }];
    render(<Kit><SwipeRow actions={actions} {...over}><Pressable role="button" aria-label="Asha voted" onPress={open}><Text>Asha voted</Text></Pressable></SwipeRow></Kit>);
    return { hide, mute, open };
  };
  it("a half swipe opens the buttons, and a button runs its action once", async () => {
    const { hide, mute } = setup();
    await flush();
    expect(screen.queryByRole("button", { name: "Mute" })).toBeNull();
    await drag(pans.at(-1)!, { x: -100 });
    fireEvent.click(await screen.findByRole("button", { name: "Mute" }));
    expect([mute.mock.calls.length, hide.mock.calls.length]).toEqual([1, 0]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mute" })).toBeNull());
  });
  it("a full swipe arms with a haptic, then runs the first action", async () => {
    const { hide } = setup();
    await flush();
    await drag(pans.at(-1)!, { x: -220 }, 0, false);
    await waitFor(() => expect(felt.mock.calls).toEqual([["medium"]]));
    expect(hide).not.toHaveBeenCalled();
    await act(async () => { pans.at(-1)!.onDeactivate!({ velocityX: 0, canceled: false }); });
    await waitFor(() => expect(hide).toHaveBeenCalledTimes(1));
    expect(felt.mock.calls.at(-1)).toEqual(["warning"]);
  });
  it.each(["cancelled", "ended without a drag"])("a touch past the line that the phone %s runs nothing", async (how) => {
    const { hide } = setup();
    await flush();
    await drag(pans.at(-1)!, { x: -220 }, 0, false);
    await act(async () => {
      if (how === "cancelled") pans.at(-1)!.onDeactivate!({ velocityX: 0, canceled: true });
      pans.at(-1)!.onFinalize!();
    });
    await wait(100);
    expect(hide).not.toHaveBeenCalled();
  });
  it.each(["a tap", "another swipe"])("%s right after a full swipe does not run it again", async (next) => {
    const { hide } = setup();
    await flush();
    await drag(pans.at(-1)!, { x: -220 });
    const g = pans.at(-1)!;
    if (next === "a tap") await act(async () => { g.onBegin!(); g.onFinalize!(); });
    else await drag(g, { x: -1 });
    await wait(100);
    expect(hide).toHaveBeenCalledTimes(1);
  });
  it("the tap a browser sends when a swipe or a hold ends does not reach the row; the next one does", async () => {
    const { open } = setup();
    await flush();
    await drag(pans.at(-1)!, { x: -20 });
    fireEvent.click(screen.getByRole("button", { name: "Asha voted" }));
    expect(open).not.toHaveBeenCalled();
    await wait(120);
    fireEvent.click(screen.getByRole("button", { name: "Asha voted" }));
    expect(open).toHaveBeenCalledTimes(1);
  });
  it("with full swipe off it only opens", async () => {
    const { hide } = setup({ fullSwipe: false });
    await flush();
    await drag(pans.at(-1)!, { x: -250 });
    expect(await screen.findByRole("button", { name: "Hide" })).toBeTruthy();
    expect(hide).not.toHaveBeenCalled();
  });
  it("holding a card opens its menu with a haptic; a choice closes it and runs", async () => {
    const share = vi.fn();
    render(<Kit><PressMenu title="Lantern House" items={[{ key: "share", label: "Share", icon: "bell", onPress: share }]}><Text>Card</Text></PressMenu></Kit>);
    expect(holds.at(-1)!.minDuration).toBe(400);
    await act(async () => { holds.at(-1)!.onActivate!(); });
    const menu = await screen.findByRole("dialog", { name: "Lantern House" });
    expect(felt.mock.calls).toEqual([["medium"]]);
    fireEvent.click(within(menu).getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 3000 });
  });
});

describe("M8-01 toast", () => {
  const y = () => Number(/translateY\(([-\d.]+)px\)/.exec(css(screen.getByRole("status")).transform)?.[1]);
  it("slides in, and has faded out by the time it is dismissed", async () => {
    let last = "";
    const gone = vi.fn(() => { last = css(screen.getByRole("status")).opacity; });
    render(<Kit><Toast onDismiss={gone} duration={900}>Saved</Toast></Kit>);
    expect(y()).toBe(24);
    await waitFor(() => expect(y()).toBeLessThan(3), { interval: 10 });
    await waitFor(() => expect(gone).toHaveBeenCalledTimes(1), { timeout: 3000, interval: 5 });
    expect(Number(last)).toBeLessThan(0.15);
  });
  it("Reduce Motion: it fades and does not move", async () => {
    render(<Kit reduced><Toast duration={0}>Saved</Toast></Kit>);
    expect(y()).toBe(0);
    await waitFor(() => expect(css(screen.getByRole("status")).opacity).toBe("1"));
    expect(y()).toBe(0);
  });
});

describe("M9-01 skeletons", () => {
  it("each is one spoken loading state, whatever it is made of", () => {
    render(<Kit><CardRowSkeleton label="Loading picks" title /><ListRowSkeleton label="Loading activity" /><PlacePageSkeleton /><FormSkeleton label="Loading your details" /></Kit>);
    expect(screen.getAllByRole("progressbar").map((e) => e.getAttribute("aria-label"))).toEqual(["Loading picks", "Loading activity", "Loading the place", "Loading your details"]);
  });
  it("a card row holds the size of the real card, and a list row the size of the real row", () => {
    const { container } = render(<Kit><CardRowSkeleton count={2} width={156} height={195} /><ListRowSkeleton rows={4} lead={44} /></Kit>);
    expect([...container.querySelectorAll<HTMLElement>("*")].filter((e) => e.style.height === "195px")).toHaveLength(2);
    expect([...container.querySelectorAll<HTMLElement>("*")].filter((e) => e.style.minHeight === "64px")).toHaveLength(4);
  });
});
