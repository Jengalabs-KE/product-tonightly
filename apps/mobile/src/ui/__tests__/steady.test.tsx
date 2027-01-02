/** A place where something else stood less than a second ago takes no press, by the real box on the screen. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { Pressable } from "@tonightly/ui-native/v2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinesTargets, Steady } from "..";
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
});
