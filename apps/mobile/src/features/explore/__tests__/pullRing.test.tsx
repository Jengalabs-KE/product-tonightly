// M5-05: one calm ring follows the pull on an iPhone; Android keeps its own puller in the theme's colours.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider, ReduceMotionProvider, ThemeProvider, type HapticKind } from "@tonightly/ui-native/v2";
import { useEffect } from "react";
import { Platform } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PULL_POINT, RefreshProvider, useRefresh, usePullRefresh, type PullRefresh } from "../hub/refresh";
import { useAsync } from "../hub/useHub";

const control = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }));
vi.mock("react-native", async (orig) => {
  const rn = await orig<Record<string, unknown>>();
  return { ...rn, RefreshControl: (p: Record<string, unknown>) => { control.props = p; return null; } };
});

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
afterEach(() => { cleanup(); on(was); control.props = null; });

const felt: HapticKind[] = [];
/** What the hook last gave the screen, for the test to read and to call. */
const seen = { pull: null as null | PullRefresh, refreshing: false };
function Probe() {
  const pull = usePullRefresh(10);
  const refreshing = useRefresh()!.refreshing;
  useEffect(() => {
    Object.assign(seen, { pull, refreshing });
  });
  return <>{pull.control}{pull.ring}</>;
}
function draw(os: string, reduced = false) {
  on(os);
  felt.length = 0;
  return render(
    <ThemeProvider theme="light"><HapticsProvider engine={(k) => felt.push(k)}><ReduceMotionProvider on={reduced}>
      <RefreshProvider><Probe /></RefreshProvider>
    </ReduceMotionProvider></HapticsProvider></ThemeProvider>,
  );
}
const scrollTo = (y: number) => act(() => seen.pull!.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } } as never));
const ring = () => screen.getByTestId("pull-ring");
const opacity = () => Number(ring().style.opacity);

describe("the pull ring (M5-05)", () => {
  it("follows the pull on an iPhone, and the system spinner is hidden", async () => {
    draw("ios");
    expect(control.props!.tintColor).toBe("transparent");
    await waitFor(() => expect(opacity()).toBe(0));
    scrollTo(-PULL_POINT / 2);
    await waitFor(() => expect(opacity()).toBeCloseTo(0.5, 2));
    expect(ring().style.transform).toContain("rotate(135deg)");
    scrollTo(-PULL_POINT * 2);
    await waitFor(() => expect(opacity()).toBe(1));
    scrollTo(200);
    await waitFor(() => expect(opacity()).toBe(0));
  });
  it("taps lightly when the pull takes, and then ends", async () => {
    draw("ios");
    await act(async () => (control.props!.onRefresh as () => void)());
    expect(felt).toEqual(["light"]);
    // Nothing was loading, so the pull ends at once.
    expect(seen.refreshing).toBe(false);
  });
  it("shows and keeps turning while the lists load", async () => {
    function Loader() {
      useAsync("made-up", () => new Promise<never>(() => undefined));
      return null;
    }
    on("ios");
    render(<ThemeProvider theme="light"><RefreshProvider><Probe /><Loader /></RefreshProvider></ThemeProvider>);
    await act(async () => (control.props!.onRefresh as () => void)());
    expect(seen.refreshing).toBe(true);
    await waitFor(() => expect(opacity()).toBeCloseTo(1, 2));
    const first = ring().style.transform;
    await waitFor(() => expect(ring().style.transform).not.toBe(first));
  });
  it("under Reduce Motion it only fades", async () => {
    draw("ios", true);
    scrollTo(-PULL_POINT / 2);
    await waitFor(() => expect(opacity()).toBeCloseTo(0.5, 2));
    expect(ring().style.transform).toBe("");
  });
  it("Android keeps its own puller, in the theme's colours", () => {
    draw("android");
    expect(screen.queryByTestId("pull-ring")).toBeNull();
    expect(control.props!.tintColor).not.toBe("transparent");
    expect((control.props!.colors as string[])[0]).toBeTruthy();
  });
  it("a browser draws no ring", () => {
    draw("web");
    expect(screen.queryByTestId("pull-ring")).toBeNull();
  });
});
