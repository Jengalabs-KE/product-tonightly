// pfp4 on search: a press on a thing row (M3-13), results in the kit's recycling list (M5-06), and old results
// that stay, faint, while the next search runs (M9-03). Made-up places (fakeSearch).
import { ThemeProvider } from "@tonightly/ui-native";
import { MOTION } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";

const lists = vi.hoisted(() => ({ props: [] as Array<{ testID?: string; data: Array<{ id: string }> }> }));
vi.mock("@shopify/flash-list", async (real) => {
  const actual = await real<typeof import("@shopify/flash-list")>();
  const React = await import("react");
  return { ...actual, FlashList: (p: (typeof lists.props)[number]) => { lists.props.push(p); return React.createElement(actual.FlashList as never, p as never); } };
});
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { SearchView } = await import("../SearchScreen");
import type { SearchLoader } from "../SearchScreen";
const { ROWS, THINGS, fakeLoader, fakeThings } = await import("./fakeSearch");

const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

/** A loader whose answers wait until the test lets them go, once `hold` is on. */
function gated() {
  const inner = fakeLoader();
  const gate = { hold: false, fail: false, asked: false, release: () => {} };
  const load = ((q) => {
    if (!gate.hold) return inner(q);
    return new Promise((res, rej) => {
      gate.asked = true;
      gate.release = () => (gate.fail ? rej(Object.assign(new Error("Search is down for a moment."), { status: 503, code: "unavailable" })) : res(inner(q)));
    });
  }) as SearchLoader;
  return { load, gate };
}

/** Lets the held answer go, once the page has asked for it: "Searching…" can show a moment before it does. */
const letGo = async (gate: ReturnType<typeof gated>["gate"]) => {
  await waitFor(() => expect(gate.asked).toBe(true), { timeout: 3000 });
  await act(async () => gate.release());
};
const type = (words: string) => fireEvent.change(screen.getByTestId("search-input"), { target: { value: words } });
const count = () => screen.queryByTestId("search-count")?.textContent;
const row = (i: number) => screen.queryByTestId(`result-${ROWS[i]!.id}`);
/** The row's own box: the first ancestor whose opacity the screen sets (the press has its own, on the row itself). */
const boxOpacity = (i: number) => {
  let el = row(i)?.parentElement ?? null;
  while (el && !el.style.opacity) el = el.parentElement;
  return el ? Number(el.style.opacity) : 1;
};
const skyline = async () => {
  type("skyline");
  await waitFor(() => expect(count()).toBe("1 results"), { timeout: 3000 });
};

afterEach(() => {
  cleanup();
  lists.props = [];
});

describe("M5-06: results are rows of the recycling list", () => {
  it("gives the list the results as its data, with the controls above it", async () => {
    render(wrap(<SearchView load={fakeLoader()} initial={{ categories: ["food"] }} onOpen={() => {}} />));
    await waitFor(() => expect(count()).toBe("3 results"));
    const last = lists.props.at(-1)!;
    expect(last.testID).toBe("search-screen");
    expect(last.data.map((i) => i.id)).toEqual([ROWS[1]!.id, ROWS[3]!.id, ROWS[4]!.id]);
  });

  it("the map view draws no rows", async () => {
    render(wrap(<SearchView load={fakeLoader()} initial={{ categories: ["food"] }} view="map" onOpen={() => {}} />));
    await waitFor(() => expect(screen.getByTestId("results-map")).toBeTruthy());
    expect(lists.props.at(-1)!.data).toEqual([]);
  });
});

describe("M9-03: the next search does not clear the results", () => {
  it("the first search shows rows shaped like results", async () => {
    const { load, gate } = gated();
    gate.hold = true;
    render(wrap(<SearchView load={load} initial={{ rightNow: true }} onOpen={() => {}} />));
    expect(screen.getByRole("progressbar", { name: "Searching" })).toBeTruthy();
    await letGo(gate);
    await waitFor(() => expect(screen.queryByRole("progressbar", { name: "Searching" })).toBeNull());
  });

  it("keeps the old results, faint, until the new ones arrive", async () => {
    const { load, gate } = gated();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await skyline();
    gate.hold = true;
    type("garden");
    await waitFor(() => expect(count()).toBe("Searching…"), { timeout: 3000 });
    expect(row(0)).not.toBeNull();
    expect(screen.queryByRole("progressbar", { name: "Searching" })).toBeNull();
    await waitFor(() => expect(boxOpacity(0)).toBeCloseTo(0.5, 2));
    await letGo(gate);
    await waitFor(() => expect(row(3)).not.toBeNull());
    expect(row(0)).toBeNull();
    await waitFor(() => expect(boxOpacity(3)).toBeCloseTo(1, 2));
    expect(count()).toBe("1 results");
  });

  it("a search that fails drops the old results and says so", async () => {
    const { load, gate } = gated();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await skyline();
    gate.hold = true;
    gate.fail = true;
    type("garden");
    await waitFor(() => expect(count()).toBe("Searching…"), { timeout: 3000 });
    await letGo(gate);
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Try again/ }).length).toBeGreaterThan(0));
    expect(row(0)).toBeNull();
  });

  it("clearing the words drops them: nothing old comes back under the next search", async () => {
    const { load, gate } = gated();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await skyline();
    type("");
    await screen.findByText("What are you after?", undefined, { timeout: 3000 });
    gate.hold = true;
    type("garden");
    await waitFor(() => expect(screen.getByRole("progressbar", { name: "Searching" })).toBeTruthy(), { timeout: 3000 });
    expect(row(0)).toBeNull();
  });
});

describe("M3-13: a thing row answers a press", () => {
  it("dims, without shrinking the full-width card", async () => {
    render(wrap(<SearchView load={fakeLoader()} loadThings={fakeThings()} initial={{ kinds: ["activity"] }} onOpen={() => {}} />));
    const el = await screen.findByTestId(`search-thing-${THINGS[0]!.id}`);
    fireEvent.mouseDown(el, { button: 0 });
    await waitFor(() => expect(Number(el.style.opacity)).toBeCloseTo(MOTION.pressOpacity, 2));
    expect(el.style.transform).toBe("scale(1)");
    fireEvent.mouseUp(el, { button: 0 });
  });
});
