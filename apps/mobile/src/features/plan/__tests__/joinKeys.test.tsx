// "Join with a code" with Android's keyboard up and large text: the sheet scrolls to its button.
// jsdom has no layout: every box gets a made-up size, and the test says when it is measured again.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Keyboard, Platform } from "react-native";
import { afterEach, expect, it, vi } from "vitest";
import { PlansScreen } from "../screens/Plans";
import { planHarness } from "./harness";

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r, useRouter: () => r, useLocalSearchParams: () => ({}), useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/", Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));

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
afterEach(() => {
  cleanup();
  on(was);
  vi.restoreAllMocks();
});

it("scrolls to \"Join the plan\" when the keyboard comes up", async () => {
  on("android");
  const heard: Record<string, ((e?: unknown) => void) | undefined> = {};
  vi.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e?: unknown) => void) => {
    heard[name] = f;
    return { remove: () => undefined };
  }) as unknown as typeof Keyboard.addListener);
  const scrolled = vi.fn();
  Object.assign(HTMLElement.prototype, { scroll: scrolled, scrollTo: scrolled });
  const h = await planHarness();
  vi.stubGlobal("fetch", h.api.fetch);
  render(h.wrap(<PlansScreen />));
  fireEvent.click(await screen.findByTestId("join-code"));
  await screen.findByTestId("join-code-go");
  await relayout();
  scrolled.mockClear();
  await act(async () => { heard.keyboardDidShow?.({ endCoordinates: { screenY: 500 } }); });
  height = 450;
  await relayout();
  expect(scrolled).toHaveBeenCalled();
});
