import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOptimistic, SAVE_FAILED, TRY_AGAIN, UNDO, UNDO_CALL_OFF_MS, UNDO_MS, useOptimistic, type OptimisticOptions, type ToastState } from "../lib/optimistic";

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
afterEach(() => vi.useRealTimers());

describe("optimistic writes (web)", () => {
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

describe("undo instead of confirm (web)", () => {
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
