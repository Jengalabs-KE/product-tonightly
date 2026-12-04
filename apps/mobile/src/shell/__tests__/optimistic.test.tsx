// The phone's optimistic helper: the same core cases as the web twin (apps/web/src/consumer/test/optimistic.test.ts),
// then the hook itself on a screen, with the kit Toast.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, Toast } from "@tonightly/ui-native/v2";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OnTabProvider, tabBarInset } from "../frame";
import { createOptimistic, SAVE_FAILED, TRY_AGAIN, UNDO, UNDO_CALL_OFF_MS, UNDO_MS, useOptimistic, type OptimisticOptions, type ToastState } from "../optimistic";

/** A value on screen, a server call we settle by hand, and the toasts the helper showed. */
function rig<A extends { v: number; key?: string }>(opts?: Partial<OptimisticOptions<A>>) {
  // A key is required; these tests write to the thing named by `arg.key` (one value when it is left out).
  const options: OptimisticOptions<A> = { key: (a) => a.key ?? "", ...opts };
  const screen = new Map<string, number>([["", 0], ["a", 0], ["b", 0]]);
  const toasts: Array<ToastState | null> = [];
  const pending: Array<{ arg: A; ok: () => Promise<void>; fail: () => Promise<void> }> = [];
  const call = vi.fn((arg: A) => new Promise<void>((resolve, reject) => {
    pending.push({ arg, ok: async () => { resolve(); await flush(); }, fail: async () => { reject(new Error("no")); await flush(); } });
  }));
  const patch = (arg: A) => {
    const k = arg.key ?? "";
    const was = screen.get(k)!;
    screen.set(k, arg.v);
    return () => void screen.set(k, was);
  };
  const ctl = createOptimistic<A>(patch, call, () => options, { toast: (t) => toasts.push(t) });
  return { screen, toasts, pending, call, ctl, last: () => toasts[toasts.length - 1] ?? null };
}
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("optimistic writes (phone)", () => {
  it("changes the page at once and keeps the change when the save works", async () => {
    const r = rig();
    r.ctl.run({ v: 5 });
    expect(r.screen.get("")).toBe(5);
    expect(r.call).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    await r.pending[0]!.ok();
    expect(r.screen.get("")).toBe(5);
    expect(r.toasts).toEqual([]);
  });

  it("puts the value back when the save fails and offers Try again, which saves again", async () => {
    const r = rig();
    r.ctl.run({ v: 5 });
    vi.useRealTimers();
    await r.pending[0]!.fail();
    expect(r.screen.get("")).toBe(0);
    expect(r.last()).toMatchObject({ text: SAVE_FAILED, action: TRY_AGAIN });
    r.last()!.onAction();
    expect(r.screen.get("")).toBe(5);
    expect(r.call).toHaveBeenCalledTimes(2);
    await r.pending[1]!.ok();
    expect(r.screen.get("")).toBe(5);
  });

  it("a late failure of an older write does not overwrite a newer value", async () => {
    const r = rig({ key: (a) => a.key ?? "" });
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 2, key: "a" });
    vi.useRealTimers();
    await r.pending[0]!.fail();
    expect(r.screen.get("a")).toBe(2);
    expect(r.toasts).toEqual([]);
    await r.pending[1]!.ok();
    expect(r.screen.get("a")).toBe(2);
  });

  it("when the newest write fails, the value goes back to the last one the server confirmed", async () => {
    const r = rig({ key: (a) => a.key ?? "" });
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 2, key: "a" });
    vi.useRealTimers();
    await r.pending[0]!.ok();
    await r.pending[1]!.fail();
    expect(r.screen.get("a")).toBe(1);
    expect(r.last()?.text).toBe(SAVE_FAILED);
  });

  it("writes to different values do not touch each other", async () => {
    const r = rig({ key: (a) => a.key ?? "" });
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 2, key: "b" });
    vi.useRealTimers();
    await r.pending[0]!.fail();
    expect(r.screen.get("a")).toBe(0);
    expect(r.screen.get("b")).toBe(2);
  });

  it("different keys: an older write failing late does not undo a newer one on something else", async () => {
    const r = rig<{ v: number; key?: string }>();
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 1, key: "b" });
    vi.useRealTimers();
    await r.pending[0]!.fail();
    expect(r.screen.get("a")).toBe(0);
    expect(r.last()?.text).toBe(SAVE_FAILED);
    await r.pending[1]!.ok();
    expect(r.screen.get("b")).toBe(1);
  });

  it("different keys: a failing write reverts only itself, not an earlier write on something else", async () => {
    const r = rig<{ v: number; key?: string }>();
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 1, key: "b" });
    vi.useRealTimers();
    await r.pending[1]!.fail();
    expect(r.screen.get("b")).toBe(0);
    expect(r.screen.get("a")).toBe(1);
    await r.pending[0]!.ok();
    expect(r.screen.get("a")).toBe(1);
  });

  it("one value (an RSVP): maybe, then yes; yes saves, then maybe fails late: screen and server agree on yes, no toast", async () => {
    const r = rig<{ v: number; key?: string }>({ key: () => "rsvp" });
    r.ctl.run({ v: 1 }); // maybe (the RSVP starts at 0, "no")
    r.ctl.run({ v: 2 }); // yes
    vi.useRealTimers();
    await r.pending[1]!.ok();
    await r.pending[0]!.fail();
    expect(r.screen.get("")).toBe(2);
    expect(r.toasts).toEqual([]);
  });

  it("leaving out `key` does not compile", () => {
    const noop = () => () => {};
    const none = () => Promise.resolve();
    const sink = { toast: () => {} };
    // @ts-expect-error `key` is required
    createOptimistic<number>(noop, none, () => ({}), sink);
    // @ts-expect-error the options argument is required
    const useMissing = () => useOptimistic<number>(noop, none);
    expect(useMissing).toBeTypeOf("function");
  });

  it("same key: the newest fails while an older write is pending, then the older succeeds: the screen shows the older value", async () => {
    const r = rig({ key: (a) => a.key ?? "" });
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 2, key: "a" });
    vi.useRealTimers();
    await r.pending[1]!.fail();
    expect(r.toasts).toEqual([]);
    await r.pending[0]!.ok();
    expect(r.screen.get("a")).toBe(1);
    expect(r.last()).toMatchObject({ text: SAVE_FAILED, action: TRY_AGAIN });
  });

  it("same key: newest fails, then the older fails too: back to the confirmed start", async () => {
    const r = rig({ key: (a) => a.key ?? "" });
    r.ctl.run({ v: 1, key: "a" });
    r.ctl.run({ v: 2, key: "a" });
    vi.useRealTimers();
    await r.pending[1]!.fail();
    await r.pending[0]!.fail();
    expect(r.screen.get("a")).toBe(0);
    expect(r.last()?.text).toBe(SAVE_FAILED);
  });
});

describe("undo instead of confirm (phone)", () => {
  const undo = { undo: { text: "Removed from the plan" } };

  it("changes the page at once, shows Undo, and makes no call inside the window", () => {
    const r = rig(undo);
    r.ctl.run({ v: 9 });
    expect(r.screen.get("")).toBe(9);
    expect(r.last()).toMatchObject({ text: "Removed from the plan", action: UNDO });
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(r.call).not.toHaveBeenCalled();
  });

  it("Undo inside the window puts the value back and the call is never made", () => {
    const r = rig(undo);
    r.ctl.run({ v: 9 });
    r.last()!.onAction();
    expect(r.screen.get("")).toBe(0);
    expect(r.last()).toBeNull();
    vi.advanceTimersByTime(UNDO_MS * 3);
    expect(r.call).not.toHaveBeenCalled();
  });

  it("when the window closes, the call is made exactly once and the toast goes", () => {
    const r = rig(undo);
    r.ctl.run({ v: 9 });
    const toast = r.last()!;
    vi.advanceTimersByTime(UNDO_MS);
    expect(r.call).toHaveBeenCalledTimes(1);
    expect(r.last()).toBeNull();
    toast.onAction(); // a late tap on a toast that already left does nothing
    vi.advanceTimersByTime(UNDO_MS);
    expect(r.call).toHaveBeenCalledTimes(1);
    expect(r.screen.get("")).toBe(9);
  });

  it("calling a plan off keeps the window open for 10 seconds", () => {
    const r = rig({ undo: { text: "Plan called off", ms: UNDO_CALL_OFF_MS } });
    r.ctl.run({ v: 1 });
    vi.advanceTimersByTime(UNDO_MS);
    expect(r.call).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UNDO_CALL_OFF_MS - UNDO_MS);
    expect(r.call).toHaveBeenCalledTimes(1);
  });

  it("leaving the page during the window still makes the call, once, when it closes", () => {
    const r = rig(undo);
    r.ctl.run({ v: 9 });
    r.ctl.detach();
    expect(r.call).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UNDO_MS);
    expect(r.call).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(UNDO_MS * 3);
    expect(r.call).toHaveBeenCalledTimes(1);
  });

  it("a failed call after the window puts the value back and offers Try again", async () => {
    const r = rig(undo);
    r.ctl.run({ v: 9 });
    vi.advanceTimersByTime(UNDO_MS);
    vi.useRealTimers();
    await r.pending[0]!.fail();
    expect(r.screen.get("")).toBe(0);
    expect(r.last()).toMatchObject({ text: SAVE_FAILED, action: TRY_AGAIN });
  });
});

/* ---------- the hook on a screen ---------- */

const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 34 } };

function Going({ call, undo }: { call: (v: boolean) => Promise<unknown>; undo?: boolean }) {
  const [going, setGoing] = useState(false);
  const { run, toastProps } = useOptimistic<boolean>(
    (v) => {
      const was = going;
      setGoing(v);
      return () => setGoing(was);
    },
    call,
    undo ? { key: () => "going", undo: { text: "You left the plan" } } : { key: () => "going" },
  );
  return (
    <>
      <Pressable role="button" aria-label="Toggle" onPress={() => run(!going)}><Text>{going ? "Going" : "Not going"}</Text></Pressable>
      {toastProps ? <Toast {...toastProps} /> : null}
    </>
  );
}
const show = (ui: React.ReactNode, onTab = false) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider theme="light">{onTab ? <OnTabProvider>{ui}</OnTabProvider> : ui}</ThemeProvider>
  </SafeAreaProvider>,
);

describe("useOptimistic on a screen", () => {
  it("success keeps the patch, drawn in the same frame as the tap", async () => {
    vi.useRealTimers();
    const call = vi.fn(async () => undefined);
    show(<Going call={call} />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.getByText("Going")).toBeTruthy();
    await act(flush);
    expect(screen.getByText("Going")).toBeTruthy();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
  });

  it("failure reverts and shows the kit toast with Try again, above the tab bar on a tab; Try again saves again", async () => {
    vi.useRealTimers();
    const call = vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValue(undefined);
    show(<Going call={call} />, true);
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));
    await act(flush);
    expect(screen.getByText("Not going")).toBeTruthy();
    expect(screen.getByText(SAVE_FAILED)).toBeTruthy();
    // jsdom reports no safe area, so the bar sits on its 25-point floor.
    expect(screen.getByRole("status").parentElement!.style.bottom).toBe(`${tabBarInset(0)}px`);
    fireEvent.click(screen.getByRole("button", { name: TRY_AGAIN }));
    expect(screen.getByText("Going")).toBeTruthy();
    await act(flush);
    expect(call).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Going")).toBeTruthy();
  });

  it("Undo in the window: no call; leaving the screen during the window: one call when it closes", () => {
    const call = vi.fn(async () => undefined);
    const first = show(<Going call={call} undo />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));
    expect(screen.getByText("You left the plan")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: UNDO }));
    expect(screen.getByText("Not going")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(UNDO_MS * 2));
    expect(call).not.toHaveBeenCalled();
    first.unmount();

    show(<Going call={call} undo />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }));
    cleanup();
    expect(call).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(UNDO_MS));
    expect(call).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(UNDO_MS * 2));
    expect(call).toHaveBeenCalledTimes(1);
  });
});
