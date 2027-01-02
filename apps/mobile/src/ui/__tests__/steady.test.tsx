/** A place where something else stood less than a second ago takes no press, by the real box on the screen. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { Pressable } from "@tonightly/ui-native/v2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinesTargets, PagesTargets, Steady } from "..";
import { SteadyScroll } from "../Steady";
import { waits, type Stood } from "../stood";

const box = (id: string, x: number, y: number, w = 100, h = 50): Stood => ({ id, x, y, w, h });
const before = (...boxes: Stood[]) => [{ boxes, until: 0 }];

describe("which places wait", () => {
  it("what stands still is never held, whatever goes on around it", () => {
    expect(waits([box("a", 0, 0), box("b", 0, 60)], before(box("a", 0, 0), box("c", 0, 60)))).toEqual([{ x: 0, y: 60, w: 100, h: 50 }]);
    expect(waits([box("a", 0, 0)], before(box("a", 0, 0), box("gone", 0, 60)))).toEqual([]);
  });
  it("what grows waits only on the strip where another stood", () => {
    expect(waits([box("plan", 0, 0, 100, 90)], before(box("plan", 0, 0), box("change", 0, 60, 100, 40)))).toEqual([{ x: 0, y: 60, w: 100, h: 30 }]);
  });
  it("what slides answers where it stood itself, and where nothing did", () => {
    // 20 lower: its own old place answers, the end of it lies where b stood.
    expect(waits([box("a", 0, 20)], before(box("a", 0, 0), box("b", 0, 60)))).toEqual([{ x: 0, y: 60, w: 100, h: 10 }]);
    expect(waits([box("a", 0, 20)], before(box("a", 0, 0)))).toEqual([]);
  });
  it("what widens to the side waits there: a tile beside one that went", () => {
    expect(waits([box("way", 0, 0, 160)], before(box("way", 0, 0), box("ride", 110, 0)))).toEqual([{ x: 110, y: 0, w: 50, h: 50 }]);
  });
  it("one that is turned off, and one above the page, need no place held", () => {
    expect(waits([{ ...box("a", 0, 0), off: true }, { ...box("b", 0, 60), fixed: true }], before(box("c", 0, 0), box("d", 0, 60)))).toEqual([]);
  });
});

describe("a page in Steady", () => {
  /** jsdom draws nothing: each box gets its place here, by its name. `page`: the scrolling body. */
  let at: Record<string, [x: number, y: number, w: number, h: number]> = {};
  let page: [number, number] = [0, 800];
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date", "requestAnimationFrame", "cancelAnimationFrame"] });
    page = [0, 800];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const own = at[this.dataset.testid ?? ""];
      // The view itself stands still; what lies in it starts where the page was scrolled to.
      const [x, y, w, h] = own ?? (this.dataset.testid === "view" ? [0, 0, 300, 500] : [0, page[0], 300, page[1]]);
      return { left: x, top: y, width: w, height: h, x, y, right: x + w, bottom: y + h, toJSON: () => ({}) } as DOMRect;
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  const Page = ({ ids, lines = [] }: { ids: string[]; lines?: string[] }) => (
    <ThemeProvider theme="light" fonts="system">
      <LinesTargets>{lines.map((t) => <Pressable key={t} testID={t} onPress={() => undefined} />)}</LinesTargets>
      <Steady><SteadyScroll testID="view">{ids.map((t) => <Pressable key={t} testID={t} onPress={() => undefined} />)}</SteadyScroll></Steady>
    </ThemeProvider>
  );
  const held = () => screen.queryAllByTestId("steady-wait").map((e) => { const s = getComputedStyle(e); return [s.left, s.top, s.width, s.height].map(parseFloat); });
  const scrolled = (to: number) => Object.defineProperty(screen.getByTestId("view"), "scrollTop", { value: to, configurable: true });
  const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it("a button that comes where another stood waits there for a second, from the first drawing on, and then answers", () => {
    at = { a: [0, 0, 100, 50], b: [0, 60, 100, 50], c: [0, 60, 200, 50] };
    const { rerender } = render(<Page ids={["a", "b"]} />);
    expect(held()).toEqual([]);
    pass(5000);
    rerender(<Page ids={["a", "c"]} />);
    expect(held()).toEqual([[0, 60, 100, 50]]);
    pass(950);
    expect(held()).toEqual([[0, 60, 100, 50]]);
    pass(250);
    expect(held()).toEqual([]);
  });

  it("what was drawn and drawn over before the screen showed it counts for nothing", () => {
    at = { a: [0, 0, 100, 50], b: [0, 60, 100, 50], c: [0, 60, 200, 50] };
    const { rerender } = render(<Page ids={["a"]} />);
    pass(3000);
    rerender(<Page ids={["a", "b"]} />);
    rerender(<Page ids={["a", "c"]} />);
    expect(held()).toEqual([]);
  });

  it("the page got shorter and slid down under the finger: what came where another stood waits", () => {
    at = { help: [0, 0, 100, 50], ride: [0, 200, 100, 50] };
    page = [-200, 700];
    const { rerender } = render(<Page ids={["help", "ride"]} />);
    scrolled(200);
    pass(3000);
    at = { help: [0, 200, 100, 50], ride: [0, 400, 100, 50] };
    page = [0, 500];
    scrolled(0);
    rerender(<Page ids={["help", "ride"]} />);
    expect(held()).toEqual([[0, 200, 100, 50]]);
  });

  it("the person scrolled: everything went with the finger, so nothing waits", () => {
    at = { help: [0, 0, 100, 50], ride: [0, 200, 100, 50] };
    render(<Page ids={["help", "ride"]} />);
    pass(3000);
    at = { help: [0, -200, 100, 50], ride: [0, 0, 100, 50] };
    page = [-200, 800];
    scrolled(200);
    pass(300);
    expect(held()).toEqual([]);
  });

  it("scrolled, and the page grew in the same moment: what stood where after the scrolling counts", () => {
    at = { help: [0, 300, 100, 50], ride: [0, 400, 100, 50] };
    const { rerender } = render(<Page ids={["help", "ride"]} />);
    pass(3000);
    // 200 up with the finger, and 100 down by a line that came.
    at = { help: [0, 200, 100, 50], ride: [0, 300, 100, 50] };
    page = [-200, 900];
    scrolled(200);
    rerender(<Page ids={["help", "ride"]} />);
    expect(held()).toEqual([[0, 400, 100, 50]]);
  });

  it("a line above the page went, and a button of the page stands where its button stood: it waits", () => {
    at = { retry: [200, 0, 80, 40], share: [200, 50, 44, 44] };
    const { rerender } = render(<Page ids={["share"]} lines={["retry"]} />);
    pass(3000);
    at = { share: [200, 0, 44, 44] };
    rerender(<Page ids={["share"]} />);
    expect(held()).toEqual([[200, 0, 44, 40]]);
  });

  it("a line above slides and takes room from the page: seen in that drawing, not at the next look", () => {
    const told: { f: (e: unknown[]) => void; on: Set<Element> }[] = [];
    vi.stubGlobal("ResizeObserver", class {
      on = new Set<Element>();
      constructor(f: (e: unknown[]) => void) { told.push({ f, on: this.on }); }
      observe(e: Element) { this.on.add(e); }
      unobserve(e: Element) { this.on.delete(e); }
      disconnect() { this.on.clear(); }
    });
    at = { view: [0, 0, 300, 500], a: [0, 0, 100, 50], b: [0, 60, 100, 50] };
    render(<Page ids={["a", "b"]} />);
    pass(3000);
    const view = screen.getByTestId("view");
    // The page's window is 60 shorter and starts 60 lower. Nothing in the page got another size.
    at = { view: [0, 60, 300, 440], a: [0, 60, 100, 50], b: [0, 120, 100, 50] };
    page = [60, 800];
    act(() => told.filter((o) => o.on.has(view)).forEach((o) => o.f([])));
    expect(held()).toEqual([[0, 0, 100, 50]]);
    vi.unstubAllGlobals();
  });

  it("the page keeps the height it was scrolled to, and gives it back on the way up", () => {
    at = {};
    render(<Page ids={["a"]} />);
    const view = screen.getByTestId("view");
    const body = view.firstElementChild as HTMLElement;
    const to = (top: number, high = 800) => {
      for (const [k, v] of Object.entries({ scrollTop: top, scrollHeight: high, offsetHeight: 500, clientHeight: 500 })) Object.defineProperty(view, k, { value: v, configurable: true });
      fireEvent.scroll(view);
      pass(200);
    };
    expect(parseFloat(getComputedStyle(body).minHeight) || 0).toBe(0);
    to(300);
    expect(getComputedStyle(body).minHeight).toBe("800px");
    to(120);
    expect(getComputedStyle(body).minHeight).toBe("620px");
    // Pulled past its end: never more than the page itself.
    to(340);
    expect(getComputedStyle(body).minHeight).toBe("800px");
    to(0);
    expect(parseFloat(getComputedStyle(body).minHeight) || 0).toBe(0);
  });

  describe("a page that gets shorter while it is scrolled", () => {
    /** The page here: how high its words are, and where on it each box stands. The window is 500 high. */
    let high = 0;
    let on: Record<string, [y: number, h: number]> = {};
    const view = () => screen.getByTestId("view");
    beforeEach(() => {
      vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
        const t = this.dataset.testid ?? "";
        const from = -(screen.queryByTestId("view")?.scrollTop ?? 0);
        const [y, h] = t === "view" ? [0, 500] : on[t] ? [on[t]![0] + from, on[t]![1]] : [from, t === "steady-words" ? high : Math.max(high, 500)];
        return { left: 0, top: y, width: 300, height: h, x: 0, y, right: 300, bottom: y + h, toJSON: () => ({}) } as DOMRect;
      });
    });
    const Night = ({ ids }: { ids: string[] }) => (
      <ThemeProvider theme="light" fonts="system">
        <Steady help={/^help/}><SteadyScroll testID="view">{ids.map((t) => <Pressable key={t} testID={t} onPress={() => undefined} />)}</SteadyScroll></Steady>
      </ThemeProvider>
    );
    const scrollTo = (top: number) => {
      const e = view();
      e.scrollTop = top;
      for (const [k, v] of Object.entries({ scrollHeight: high, offsetHeight: 500, clientHeight: 500 })) Object.defineProperty(e, k, { value: v, configurable: true });
      fireEvent.scroll(e);
      pass(2000);
    };
    const kept = () => parseFloat(getComputedStyle(view().firstElementChild as HTMLElement).minHeight) || 0;
    /** The page as it was, scrolled; then as it is now. */
    const change = (from: [number, typeof on], top: number, to: [number, typeof on]) => {
      [high, on] = from;
      const { rerender } = render(<Night ids={Object.keys(on)} />);
      scrollTo(top);
      [high, on] = to;
      rerender(<Night ids={Object.keys(on)} />);
    };

    it("nothing would be left in sight: it slides to its end, and what comes where another stood waits", () => {
      change([1600, { help: [80, 60], other: [1300, 60] }], 1100, [600, { help: [300, 60] }]);
      expect(view().scrollTop).toBe(100);
      expect(kept()).toBe(600);
      // `help` stands at 200 on the screen, where `other` stood at 200 before. Counted from the top of the page.
      expect(held()).toEqual([[0, 300, 300, 60]]);
      pass(1200);
      expect(held()).toEqual([]);
    });
    it("shorter than the window: its first words are in sight", () => {
      change([1600, { help: [80, 60] }], 1100, [400, { help: [80, 60] }]);
      expect([view().scrollTop, kept()]).toEqual([0, 0]);
    });
    it("at its end no way to help would be in sight: further up, until one is", () => {
      change([1600, { help: [80, 60] }], 1100, [900, { help: [80, 60] }]);
      expect(view().scrollTop).toBe(72);
    });
    it("words are left, but the way to help that stood there is gone: to the one there is", () => {
      change([1600, { "help-ride": [700, 60] }], 600, [1200, { "help-safe": [80, 60] }]);
      expect(view().scrollTop).toBe(72);
    });
    it("enough is left, and a way to help: nothing moves", () => {
      change([1600, { help: [700, 60] }], 600, [800, { help: [700, 60] }]);
      expect([view().scrollTop, kept()]).toEqual([600, 1100]);
      expect(held()).toEqual([]);
    });
    it("no way to help stood there, and enough words are left: nothing moves", () => {
      change([1600, { help: [80, 60] }], 600, [900, { help: [80, 60] }]);
      expect([view().scrollTop, kept()]).toEqual([600, 1100]);
    });
    it("a page that grows never moves, also when the way to help goes out of sight", () => {
      change([1200, { help: [700, 60] }], 600, [1900, { help: [1400, 60] }]);
      expect(view().scrollTop).toBe(600);
    });
  });

  describe("a page that has just opened", () => {
    const Two = ({ page: p }: { page: "first" | "second" }) => (
      <ThemeProvider theme="light" fonts="system">
        <PagesTargets>{p === "first" ? <Pressable testID="go" onPress={() => undefined} /> : <Steady><SteadyScroll testID="view"><Pressable testID="call" onPress={() => undefined} /></SteadyScroll></Steady>}</PagesTargets>
      </ThemeProvider>
    );
    const open = (after: number) => {
      at = { go: [0, 100, 100, 50], call: [0, 120, 200, 50] };
      const { rerender } = render(<Two page="first" />);
      fireEvent.click(screen.getByTestId("go"));
      pass(after);
      rerender(<Two page="second" />);
    };
    it("waits where the button stood that opened it, for a second, and answers beside it at once", () => {
      open(100);
      // 5 more than the button all round: a finger beside it presses it too.
      expect(held()).toEqual([[0, 120, 105, 35]]);
      pass(900);
      expect(held()).toEqual([[0, 120, 105, 35]]);
      pass(300);
      expect(held()).toEqual([]);
    });
    it("another body of the same page, after a tap on it: the whole second is counted from the change, not from the look before it", () => {
      at = { go: [0, 300, 100, 50], a: [0, 100, 100, 50], b: [0, 100, 100, 50] };
      const Body = ({ n }: { n: "a" | "b" }) => (
        <ThemeProvider theme="light" fonts="system">
          <Steady><SteadyScroll key={n} testID="view"><Pressable testID="go" onPress={() => undefined} /><Pressable testID={n} onPress={() => undefined} /></SteadyScroll></Steady>
        </ThemeProvider>
      );
      const { rerender } = render(<Body n="a" />);
      pass(3000);
      fireEvent.click(screen.getByTestId("go"));
      // Between two looks, which are 80 apart.
      pass(155);
      rerender(<Body n="b" />);
      pass(1030);
      expect(held()).toEqual([[0, 100, 100, 50]]);
      pass(200);
      expect(held()).toEqual([]);
    });
    it("a press from longer ago holds nothing", () => {
      open(1500);
      expect(held()).toEqual([]);
    });
  });
});
