// M3-01: the phone's haptics engine, on made-up devices. The native file is asked for by its full name.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ list: [] as string[], fail: false }));
vi.mock("expo-haptics", () => {
  const say = (name: string) => async (v?: string) => {
    calls.list.push(v ? `${name}:${v}` : name);
    if (calls.fail) throw new Error("no motor");
  };
  return {
    ImpactFeedbackStyle: { Light: "light", Medium: "medium", Soft: "soft", Rigid: "rigid" },
    NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
    AndroidHaptics: { Clock_Tick: "clock-tick", Context_Click: "context-click", Virtual_Key: "virtual-key", Keyboard_Tap: "keyboard-tap", Long_Press: "long-press", Confirm: "confirm", Reject: "reject" },
    selectionAsync: say("selection"),
    impactAsync: say("impact"),
    notificationAsync: say("notice"),
    performAndroidHapticsAsync: say("android"),
  };
});

import { Platform } from "react-native";
import { playHaptic } from "../haptics.ts";
import { playHaptic as onWeb } from "../haptics.web.ts";

const KINDS = ["selection", "light", "medium", "soft", "rigid", "success", "warning", "error"] as const;
function device(os: string, version: number) {
  Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
  Object.defineProperty(Platform, "Version", { value: version, configurable: true, writable: true });
}

describe("haptics engine", () => {
  beforeEach(() => {
    calls.list = [];
    calls.fail = false;
  });

  it("iPhone: each kind plays its own feedback", () => {
    device("ios", 18);
    KINDS.forEach(playHaptic);
    expect(calls.list).toEqual(["selection", "impact:light", "impact:medium", "impact:soft", "impact:rigid", "notice:success", "notice:warning", "notice:error"]);
  });

  it("Android: uses the phone's own touch feedback, never the plain vibrator", () => {
    device("android", 34);
    KINDS.forEach(playHaptic);
    expect(calls.list).toEqual(["android:clock-tick", "android:context-click", "android:virtual-key", "android:keyboard-tap", "android:virtual-key", "android:confirm", "android:long-press", "android:reject"]);
  });

  it("older Android: no kind it does not know", () => {
    device("android", 28);
    KINDS.forEach(playHaptic);
    expect(calls.list).not.toContain("android:confirm");
    expect(calls.list).not.toContain("android:reject");
    expect(calls.list).toHaveLength(8);
  });

  it("a phone with no motor stays quiet, with no error", async () => {
    device("ios", 18);
    calls.fail = true;
    expect(() => playHaptic("light")).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it("the web build plays nothing", () => {
    onWeb("success");
    expect(calls.list).toEqual([]);
  });
});
