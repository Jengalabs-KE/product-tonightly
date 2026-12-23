// M6-07: the party's title in the row and on the page carry one tag, only where the move runs.
import { cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { ReduceMotionProvider } from "@tonightly/ui-native/v2";
import { Platform, Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

const boxes = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));
vi.mock("react-native-reanimated", async (real) => {
  const actual = await real<typeof import("react-native-reanimated")>();
  const View = (props: Record<string, unknown>) => { boxes.props.push(props); return props.children as React.ReactNode; };
  return { ...actual, default: { ...actual.default, View } };
});
const { PartyHeader, SharedTitle, titleTag } = await import("../ui/shared");

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
afterEach(() => { cleanup(); on(was); boxes.props = []; });
const tags = () => boxes.props.map((p) => p.sharedTransitionTag).filter(Boolean);
const show = (ui: React.ReactNode, reduced = false) => render(<ThemeProvider theme="light" fonts="system"><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></ThemeProvider>);
const row = <SharedTitle planId="p-1"><Text>title</Text></SharedTitle>;
const page = <PartyHeader planId="p-1" title="title" onBack={() => undefined} />;

describe("the shared party title", () => {
  it.each(["ios", "android"])("moves on %s, with the same tag on the row and the page", (os) => {
    on(os);
    show(row);
    show(page);
    expect([...new Set(tags())]).toEqual([titleTag("p-1")]);
    expect(tags().length).toBeGreaterThanOrEqual(2);
  });
  it("does not move under Reduce Motion", () => { on("ios"); show(row, true); show(page, true); expect(tags()).toEqual([]); });
  it("does not move in the web build", () => { on("web"); show(row); show(page); expect(tags()).toEqual([]); });
});
