// Android's keyboard covers the bottom of a page that draws to the edges of the screen. The room is what the keyboard
// covers and no more, so a phone that makes the window smaller by itself gets none on top.
import { act, cleanup, renderHook } from "@testing-library/react";
import { Keyboard, Platform, type LayoutChangeEvent } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useKeyboardRoom } from "../src/v2/keyboardRoom";

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
const laid = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height } } }) as LayoutChangeEvent;
let heard: Record<string, ((e?: unknown) => void) | undefined>;
const shown = (screenY: number) => act(() => heard.keyboardDidShow?.({ endCoordinates: { screenY } }));

beforeEach(() => {
  heard = {};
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

describe("room for the keyboard", () => {
  it("is what the keyboard covers, follows a taller keyboard, and goes when it closes", () => {
    on("android");
    const { result, unmount } = renderHook(() => useKeyboardRoom());
    act(() => result.current.onLayout(laid(890)));
    expect(result.current.room).toBe(0);
    shown(544);
    expect(result.current.room).toBe(346);
    shown(500);
    expect(result.current.room).toBe(390);
    act(() => heard.keyboardDidHide?.());
    expect(result.current.room).toBe(0);
    unmount();
    expect(heard.keyboardDidShow).toBeUndefined();
    expect(heard.keyboardDidHide).toBeUndefined();
  });

  it("does not count twice where the phone makes the window smaller, whichever comes first", () => {
    on("android");
    const { result } = renderHook(() => useKeyboardRoom());
    act(() => result.current.onLayout(laid(890)));
    shown(544);
    act(() => result.current.onLayout(laid(544)));
    expect(result.current.room).toBe(0);
    act(() => heard.keyboardDidHide?.());
    act(() => result.current.onLayout(laid(544)));
    shown(544);
    expect(result.current.room).toBe(0);
  });

  it("knows a keyboard that was up before it", () => {
    on("android");
    vi.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    Object.assign(Keyboard, { metrics: () => ({ screenX: 0, screenY: 544, width: 400, height: 346 }) });
    const { result } = renderHook(() => useKeyboardRoom());
    act(() => result.current.onLayout(laid(890)));
    expect(result.current.room).toBe(346);
  });

  it("is nothing on iOS, where a page lifts itself", () => {
    on("ios");
    const { result } = renderHook(() => useKeyboardRoom());
    act(() => result.current.onLayout(laid(890)));
    expect(heard).toEqual({});
    expect(result.current.room).toBe(0);
  });
});
