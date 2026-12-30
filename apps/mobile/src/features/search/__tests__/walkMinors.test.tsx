// The walk's small findings on the search page: words with no letters, Back, clearing the box, the two "Any" groups,
// one edge for the result cards, and a search button that covers nothing. Made-up data only.
import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { router } = await import("@/src/shell/__tests__/setup");
const { SearchView, FiltersSheet } = await import("../SearchScreen");
const { SearchEntry } = await import("../SearchEntry");
const { fakeLoader, fakeThings } = await import("./fakeSearch");
const { EMPTY } = await import("../model");

const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);
const NOT_MATCHED = "Your words didn't match any place or event, so these fit your chips and filters.";
const box = () => screen.getByTestId("search-input") as HTMLInputElement;
const type = (words: string) => fireEvent.change(box(), { target: { value: words } });
/** Past the 350 ms the box waits before it searches. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 450)));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("words with no letter or number (m3)", () => {
  // As the route does it: such words are dropped, and everything comes back as if it matched.
  const dropsThem = () => {
    const load = fakeLoader();
    return vi.fn((q: Parameters<typeof load>[0]) => load({ ...q, q: undefined }));
  };

  it.each(["\u{1F355}", "!!!"])("%s alone finds nothing, and the route is not asked", async (words) => {
    const load = dropsThem();
    render(wrap(<SearchView load={load} loadThings={fakeThings()} onOpen={() => {}} />));
    type(words);
    expect(await screen.findByText("Nothing matches yet")).toBeTruthy();
    expect(screen.queryByTestId("search-count")).toBeNull();
    expect(screen.queryAllByTestId(/^result-/)).toHaveLength(0);
    expect(load).not.toHaveBeenCalled();
  });

  it("with a chip on, the chip's results show and the page says the words were not matched", async () => {
    render(wrap(<SearchView load={dropsThem()} initial={{ rightNow: true }} onOpen={() => {}} />));
    type("\u{1F355}");
    await settle();
    expect(await screen.findByTestId("words-not-matched")).toBeTruthy();
    expect(screen.getByText(NOT_MATCHED)).toBeTruthy();
    expect(screen.getAllByTestId(/^result-/).length).toBeGreaterThan(0);
    // A word with letters in it takes the line away again.
    type("Mama");
    await waitFor(() => expect(screen.queryByTestId("words-not-matched")).toBeNull());
  });

});

describe("the top of the search page", () => {
  it("has a Back button (m4)", () => {
    const back = vi.spyOn(router, "back");
    const can = vi.spyOn(router, "canGoBack").mockReturnValue(true);
    render(wrap(<SearchView load={fakeLoader()} onOpen={() => {}} />));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(back).toHaveBeenCalledTimes(1);
    can.mockReturnValue(false);
    const replace = vi.spyOn(router, "replace");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(replace).toHaveBeenCalledWith("/explore");
  });

  it("clears the words in one tap, and offers that only when there are words (m5)", async () => {
    render(wrap(<SearchView load={fakeLoader()} onOpen={() => {}} />));
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    type("Test");
    await waitFor(() => expect(screen.getByTestId("search-count")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box().value).toBe("");
    expect(await screen.findByText("What are you after?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

describe("the filter groups that start with Any (m6)", () => {
  it("each has its title on screen", () => {
    render(wrap(<FiltersSheet value={EMPTY} onClose={() => {}} onApply={() => {}} />));
    expect(screen.getByText("Price up to")).toBeTruthy();
    expect(screen.getByText("Plansy rating")).toBeTruthy();
  });

  it("and so do the things-to-do groups", () => {
    render(wrap(<FiltersSheet value={{ ...EMPTY, kinds: ["activity"] }} onClose={() => {}} onApply={() => {}} />));
    for (const title of ["The most a head", "How many are going", "Indoor or outdoor"]) expect(screen.getByText(title)).toBeTruthy();
  });
});

describe("result cards and the controls above them (m7)", () => {
  it("a row takes back the page's side gap, as it brings its own", async () => {
    render(wrap(<SearchView load={fakeLoader()} onOpen={() => {}} />));
    type("Mama");
    const row = await screen.findByTestId(/^result-/);
    const taken: string[] = [];
    for (let el: HTMLElement | null = row; el && el !== document.body; el = el.parentElement) {
      const m = getComputedStyle(el).marginLeft;
      if (m.startsWith("-")) taken.push(m);
    }
    expect(taken).toEqual(["-16px"]);
  });
});

describe("the search button on Explore (m15)", () => {
  it("has a row of its own and does not float over the page", () => {
    render(wrap(<SearchEntry />));
    expect(getComputedStyle(screen.getByTestId("search-entry")).position).not.toBe("absolute");
    expect(screen.getByRole("button", { name: "Search with filters" })).toBeTruthy();
  });
});
