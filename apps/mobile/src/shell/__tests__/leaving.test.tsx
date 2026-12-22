// M8-02: nothing pops. The offline strip opens and closes its room, the tray fades out, error pages fade in; under
// Reduce Motion nothing moves and each becomes a 150 ms fade.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MOTION, ReduceMotionProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AfterSaveTray } from "@/src/features/suggest/afterSave/AfterSaveTray";
import { useLeaving } from "@/src/ui/motion";
import { ErrorScreen } from "../ErrorBoundary";
import { NotFoundScreen } from "../NotFound";
import { OfflineBanner } from "../OfflineBanner";

const TOP = 47;
const FULL = 107;
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }) }));

// jsdom lays nothing out: every measured box is FULL high.
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    constructor(private readonly cb: (e: unknown[]) => void) {}
    observe(target: Element) { queueMicrotask(() => act(() => this.cb([{ target }]))); }
    unobserve() {}
    disconnect() {}
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { value: FULL, configurable: true });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const wrap = (ui: ReactNode, reduced = false) => <ThemeProvider theme="light"><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></ThemeProvider>;
const opacity = (el: HTMLElement) => Number(el.style.opacity || "1");
const up = (el: HTMLElement) => parseFloat(/translateY\(([-\d.]+)/.exec(el.style.transform)?.[1] ?? "0");

describe("the offline strip", () => {
  function Host({ offline }: { offline: boolean }) {
    const strip = useLeaving(offline || null);
    return <OfflineBanner offline={strip.shown === true} leaving={strip.leaving} />;
  }
  const strip = () => screen.queryByTestId("offline-banner");
  const height = () => parseFloat(strip()!.style.height);

  it("opens from the safe area's height, then closes and goes", async () => {
    const { rerender } = render(wrap(<Host offline />));
    expect(height()).toBe(TOP);
    const seen: number[] = [];
    await waitFor(() => { seen.push(height()); expect(height()).toBeCloseTo(FULL, 0); }, { interval: 8 });
    expect(seen.some((h) => h > TOP + 1 && h < FULL - 1)).toBe(true);
    rerender(wrap(<Host offline={false} />));
    expect(strip()!.getAttribute("aria-hidden")).toBe("true");
    const out: number[] = [];
    await waitFor(() => { if (strip()) out.push(height()); expect(strip()).toBeNull(); }, { interval: 8 });
    expect(Math.min(...out)).toBeLessThan(FULL - 10);
  });

  it("Reduce Motion: its room is there at once, and it fades", async () => {
    render(wrap(<Host offline />, true));
    const seen: number[] = [];
    await waitFor(() => { seen.push(height()); expect(height()).toBeCloseTo(FULL, 0); expect(opacity(strip()!)).toBeCloseTo(1, 2); }, { interval: 8 });
    expect(seen.every((h) => h === TOP || h === FULL)).toBe(true);
  });

  it("back offline while it closes: it opens again", async () => {
    const { rerender } = render(wrap(<Host offline />));
    await waitFor(() => expect(height()).toBeCloseTo(FULL, 0));
    rerender(wrap(<Host offline={false} />));
    rerender(wrap(<Host offline />));
    await act(() => new Promise((r) => setTimeout(r, MOTION.state * 2)));
    expect(strip()!.getAttribute("aria-hidden")).toBeNull();
    expect(height()).toBeCloseTo(FULL, 0);
  });
});

describe("the after-save tray", () => {
  const item = { id: "p-1", kind: "place", title: "Lantern House", reason: { text: "Near you" } } as never;
  function Host({ on, onClose = () => undefined }: { on: boolean; onClose?: () => void }) {
    const t = useLeaving(on ? "tray" : null);
    return t.shown ? <AfterSaveTray items={[item]} leaving={t.leaving} onClose={onClose} onOpen={() => undefined} onDontShow={() => undefined} /> : null;
  }

  it("rises in, then fades out before it goes; on its way out it takes no taps", async () => {
    const { rerender } = render(wrap(<Host on />));
    const box = () => (screen.queryByTestId("after-save-tray") ?? screen.queryByTestId("after-save-tray-leaving"))?.parentElement as HTMLElement | undefined;
    expect(up(box()!)).toBeGreaterThan(0);
    await waitFor(() => { expect(opacity(box()!)).toBe(1); expect(up(box()!)).toBeCloseTo(0, 0); });
    rerender(wrap(<Host on={false} />));
    expect(screen.queryByTestId("after-save-tray")).toBeNull();
    expect(getComputedStyle(box()!).pointerEvents).toBe("none");
    const out: number[] = [];
    await waitFor(() => { const b = box(); if (b) out.push(opacity(b)); expect(b).toBeUndefined(); }, { interval: 8 });
    expect(Math.min(...out)).toBeLessThan(0.9);
  });

  it.each(["after-save-close", "after-save-item-p-1", "after-save-off"])("%s answers a touch", async (id) => {
    render(wrap(<Host on />));
    const el = screen.getByTestId(id);
    fireEvent.mouseDown(el, { button: 0 });
    await waitFor(() => expect(opacity(el)).toBeCloseTo(MOTION.pressOpacity, 2));
    fireEvent.mouseUp(el, { button: 0 });
  });
});

describe("error pages fade in", () => {
  it.each([
    ["the error page", <ErrorScreen key="e" onTryAgain={() => undefined} onToday={() => undefined} />, "Something went wrong on this screen."],
    ["the not-found page", <NotFoundScreen key="n" />, "We can't find that page."],
  ] as Array<[string, ReactNode, string]>)("%s, and with Reduce Motion it does not rise", async (_n, ui, words) => {
    const box = () => { let el = screen.getByText(words) as HTMLElement | null; while (el && !el.style.transform) el = el.parentElement; return el!; };
    const first = render(wrap(ui));
    expect(opacity(box())).toBeLessThan(1);
    expect(up(box())).toBeGreaterThan(0);
    await waitFor(() => { expect(opacity(box())).toBe(1); expect(up(box())).toBeCloseTo(0, 0); });
    first.unmount();
    render(wrap(ui, true));
    await waitFor(() => { expect(up(box())).toBe(0); expect(opacity(box())).toBe(1); });
  });
});
