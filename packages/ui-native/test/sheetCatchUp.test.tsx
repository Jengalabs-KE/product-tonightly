// A medium sheet whose content arrives while a finger rests on it. jsdom has no finger and no layout: the pan gestures
// are caught here and driven by hand, and boxes get a made-up size.
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { expect, it, vi } from "vitest";

type Config = Partial<Record<"onBegin" | "onFinalize", () => void>>;
const pans: Config[] = [];
vi.mock("react-native-gesture-handler", async (load) => ({
  ...(await load<object>()),
  usePanGesture: (c: Config) => { pans.push(c); return c; },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

window.requestAnimationFrame = globalThis.requestAnimationFrame = (cb) => Number(setTimeout(() => cb(performance.now()), 8));
window.cancelAnimationFrame = globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

/** Height by box: the sheet, its scroll view, the scroll view's content, and everything else (the screen). */
const tall = { screen: 800, sheet: 400, view: 0, content: 0 };
const heightOf = (el: HTMLElement) => {
  if (el.dataset.testid === "sheet") return tall.sheet;
  if ((el.firstElementChild as HTMLElement | null)?.dataset.testid === "body") return tall.content;
  if ((el.firstElementChild?.firstElementChild as HTMLElement | null | undefined)?.dataset.testid === "body") return tall.view;
  return tall.screen;
};
Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 390 });
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return heightOf(this); } });
const watched = new Map<Element, () => void>();
const relayout = () => act(async () => { watched.forEach((f) => f()); await new Promise((r) => setTimeout(r, 30)); });
window.ResizeObserver = class {
  constructor(private cb: ResizeObserverCallback) {}
  observe(target: Element) {
    const tell = () => this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver);
    watched.set(target, tell);
    queueMicrotask(tell);
  }
  unobserve() {}
  disconnect() {}
};

import { Sheet, ThemeProvider } from "../src/v2";

const y = () => Number(/translateY\(([-\d.]+)px\)/.exec(screen.getByTestId("sheet").style.transform)?.[1]);
const sheet = (loading: boolean) => (
  <ThemeProvider theme="light">
    <Sheet open title="Filters" detent="medium" loading={loading} onClose={() => undefined}><View testID="body"><Text>Long list</Text></View></Sheet>
  </ThemeProvider>
);

it("ends with its bottom on the bottom of the screen when the finger lifts", async () => {
  const { rerender } = render(sheet(true));
  await waitFor(() => expect(y()).toBeCloseTo(400, 0), { timeout: 3000 });
  const bar = pans.at(-2)!;
  await act(async () => { bar.onBegin!(); });
  Object.assign(tall, { sheet: 442, view: 340, content: 900 });
  rerender(sheet(false));
  await relayout();
  await act(async () => { bar.onFinalize!(); });
  await waitFor(() => expect(y()).toBeCloseTo(358, 0), { timeout: 3000 });
});
