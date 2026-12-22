// M6-02: the card's photo and the page's photo carry one tag, only where the move runs.
import { cleanup, render } from "@testing-library/react";
import { ReduceMotionProvider } from "@tonightly/ui-native/v2";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Platform, Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

const boxes = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));
vi.mock("react-native-reanimated", async (real) => {
  const actual = await real<typeof import("react-native-reanimated")>();
  const View = (props: Record<string, unknown>) => { boxes.props.push(props); return props.children as React.ReactNode; };
  return { ...actual, default: { ...actual.default, View } };
});
const { SHARED_PHOTO, SharedPhoto, photoTag } = await import("../sharedPhoto");

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
afterEach(() => { cleanup(); on(was); boxes.props = []; });
const tag = (reduced = false) => {
  render(<ReduceMotionProvider on={reduced}><SharedPhoto kind="place" id="p-1"><Text>photo</Text></SharedPhoto></ReduceMotionProvider>);
  return boxes.props.at(-1)!.sharedTransitionTag;
};

describe("the shared photo", () => {
  it("the same thing has the same tag on the card and the page, and kinds never clash", () => {
    expect(photoTag("place", "1")).toBe(photoTag("place", "1"));
    expect(new Set([photoTag("place", "1"), photoTag("event", "1"), photoTag("thing", "1")]).size).toBe(3);
  });
  it.each(["ios", "android"])("moves on %s", (os) => { on(os); expect(SHARED_PHOTO[os]).toBe(true); expect(tag()).toBe("photo-place-p-1"); });
  it("does not move under Reduce Motion", () => { on("ios"); expect(tag(true)).toBeUndefined(); });
  it("does not move in the web build", () => { on("web"); expect(tag()).toBeUndefined(); });
  it("the build switch it needs is on", () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, "../../../package.json"), "utf8")) as { reanimated: { staticFeatureFlags: Record<string, boolean> } };
    expect(pkg.reanimated.staticFeatureFlags.ENABLE_SHARED_ELEMENT_TRANSITIONS).toBe(true);
  });
});
