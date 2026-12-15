/**
 * pb6 Appearance: the theme choice and the Reduce motion switch are kept on this phone and survive a restart.
 * System follows the phone; Light and Dark override it. Reduce motion off means "follow the phone".
 */
import { afterEach, describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import {
  REDUCE_MOTION_KEY, THEME_KEY, loadAppearance, resetAppearance, setReduceMotion, setThemeChoice, themeChoice, reduceMotionOn,
} from "../appearance";

afterEach(() => resetAppearance());

describe("theme choice", () => {
  it("starts on System", async () => {
    await loadAppearance(memoryKv());
    expect(themeChoice()).toBe("system");
  });

  it("is saved and read back after a restart", async () => {
    const kv = memoryKv();
    await setThemeChoice("dark", kv);
    expect(await kv.get(THEME_KEY)).toBe("dark");
    resetAppearance();
    await loadAppearance(kv);
    expect(themeChoice()).toBe("dark");
  });

  it("System removes the saved value; an unknown saved value reads as System", async () => {
    const kv = memoryKv();
    await setThemeChoice("light", kv);
    await setThemeChoice("system", kv);
    expect(await kv.get(THEME_KEY)).toBeNull();
    await kv.set(THEME_KEY, "black");
    resetAppearance();
    await loadAppearance(kv);
    expect(themeChoice()).toBe("system");
  });
});

describe("reduce motion", () => {
  it("is saved and read back after a restart", async () => {
    const kv = memoryKv();
    await setReduceMotion(true, kv);
    expect(await kv.get(REDUCE_MOTION_KEY)).toBe("1");
    resetAppearance();
    await loadAppearance(kv);
    expect(reduceMotionOn()).toBe(true);
    await setReduceMotion(false, kv);
    expect(await kv.get(REDUCE_MOTION_KEY)).toBeNull();
  });
});
