/** pb3d: Android's back button belongs to Explore only while Explore is the screen in front. */
import { act, cleanup, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bh = vi.hoisted(() => ({ listeners: [] as Array<() => boolean>, focused: true }));
vi.mock("react-native", async (orig) => ({
  ...(await orig<object>()),
  BackHandler: { addEventListener: (_: string, fn: () => boolean) => { bh.listeners.push(fn); return { remove: () => { bh.listeners = bh.listeners.filter((l) => l !== fn); } }; } },
}));
vi.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => (bh.focused ? cb() : undefined), [cb]),
}));

const { useHardwareBack } = await import("../hardwareBack");

function Probe({ handle }: { handle: () => boolean }) { useHardwareBack(handle); return null; }
beforeEach(() => { bh.listeners = []; bh.focused = true; });
afterEach(cleanup);
const press = () => bh.listeners.slice().reverse().some((l) => l());

describe("useHardwareBack", () => {
  it("in front: the press reaches Explore's handler, and what it says is passed on", () => {
    const handle = vi.fn(() => true);
    render(<Probe handle={handle} />);
    expect(press()).toBe(true);
    expect(handle).toHaveBeenCalledTimes(1);
  });
  it("behind the place page or Settings: Explore does not listen, so the page on top gets its own Back", () => {
    bh.focused = false;
    const handle = vi.fn(() => true);
    render(<Probe handle={handle} />);
    expect(bh.listeners.length).toBe(0);
    expect(press()).toBe(false);
    expect(handle).not.toHaveBeenCalled();
  });
  it("leaving the screen removes the listener", () => {
    const { unmount } = render(<Probe handle={() => true} />);
    expect(bh.listeners.length).toBe(1);
    act(() => unmount());
    expect(bh.listeners.length).toBe(0);
  });
});
