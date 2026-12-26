// With Android's keyboard up and large text, a short form's last button lay below the sheet's edge.
// jsdom has no layout: every box gets a made-up size, and the test says when it is measured again.
import { act, cleanup, render } from "@testing-library/react";
import { Keyboard, Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Sheet, ThemeProvider } from "../src";

let height = 800;
for (const side of ["offsetWidth", "offsetHeight"] as const) Object.defineProperty(HTMLElement.prototype, side, { configurable: true, get: () => height });
const watched = new Map<Element, () => void>();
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
const relayout = () => act(async () => { watched.forEach((f) => f()); await new Promise((r) => setTimeout(r, 30)); });

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
let heard: Record<string, ((e?: unknown) => void) | undefined>;
const scrolled = vi.fn();

beforeEach(() => {
  on("android");
  height = 800;
  heard = {};
  watched.clear();
  scrolled.mockClear();
  Object.assign(HTMLElement.prototype, { scroll: scrolled, scrollTo: scrolled });
  vi.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e?: unknown) => void) => {
    heard[name] = f;
    return { remove: () => { heard[name] = undefined; } };
  }) as unknown as typeof Keyboard.addListener);
});
afterEach(() => {
  cleanup();
  on(was);
  vi.restoreAllMocks();
});

async function open(endOnKeys?: boolean) {
  render(
    <ThemeProvider theme="light" fonts="system">
      <Sheet open title="Join" onClose={() => undefined} endOnKeys={endOnKeys}><Button full>Join the plan</Button></Sheet>
    </ThemeProvider>,
  );
  await relayout();
}
const keyboard = async () => {
  await act(async () => { heard.keyboardDidShow?.({ endCoordinates: { screenY: 500 } }); });
  height = 450;
  await relayout();
};

describe("a sheet that ends on its button", () => {
  it("scrolls to it when the keyboard comes up, and not before", async () => {
    await open(true);
    expect(scrolled).not.toHaveBeenCalled();
    await keyboard();
    expect(scrolled).toHaveBeenCalled();
  });

  it("any other sheet stays where it is", async () => {
    await open();
    await keyboard();
    expect(scrolled).not.toHaveBeenCalled();
  });
});
