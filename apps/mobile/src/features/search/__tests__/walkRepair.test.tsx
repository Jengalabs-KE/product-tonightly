// The first check's findings on the search page and its button: Back under the status bar, words of another alphabet,
// and the button's side. Made-up data only.
import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The phone's insets, as each test sets them. A browser-like test has none of its own.
const INSETS = vi.hoisted(() => ({ top: 0, left: 0, right: 0, bottom: 0 }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => INSETS, SafeAreaProvider: ({ children }: { children: unknown }) => children }));
vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { SearchView } = await import("../SearchScreen");
const { SearchEntry } = await import("../SearchEntry");
const { fakeLoader, fakeThings } = await import("./fakeSearch");

const wrap = (ui: ReactNode) => <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>;
const type = (words: string) => fireEvent.change(screen.getByTestId("search-input"), { target: { value: words } });
/** Past the 350 ms the box waits before it searches. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 450)));

afterEach(() => {
  cleanup();
  INSETS.top = 0;
});

/** The room left above the Back button: the top padding of the boxes around it, added up. */
const roomAboveBack = () => {
  let sum = 0;
  for (let el: HTMLElement | null = screen.getByRole("button", { name: "Back" }); el && el !== document.body; el = el.parentElement) sum += parseFloat(getComputedStyle(el).paddingTop) || 0;
  return sum;
};

describe("the Back button clears the status bar (M1)", () => {
  it.each([[59, 67], [0, 8]])("with a top inset of %d, the button starts %d down", (inset, room) => {
    INSETS.top = inset!;
    render(wrap(<SearchView load={fakeLoader()} onOpen={() => {}} />));
    expect(roomAboveBack()).toBe(room);
  });
});

describe("words of another alphabet (n1)", () => {
  // As the route does it: such words are dropped, and everything comes back as if it matched.
  const dropsThem = () => {
    const load = fakeLoader();
    return vi.fn((q: Parameters<typeof load>[0]) => load({ ...q, q: undefined }));
  };
  const ARABIC = "\u0645\u0637\u0639\u0645";
  const CYRILLIC = "\u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D";

  // Each is followed by words with a letter the search reads in them: those are asked.
  it.each([[ARABIC, "Caf\u00E9"], [CYRILLIC, "\u00C9\u00C8"], ["\u5496\u5561", "\uFF21\uFF22"]])("%s alone finds nothing, and the route is not asked", async (words, read) => {
    const load = dropsThem();
    render(wrap(<SearchView load={load} loadThings={fakeThings()} onOpen={() => {}} />));
    type(words);
    expect(await screen.findByText("Nothing matches yet")).toBeTruthy();
    expect(screen.queryAllByTestId(/^result-/)).toHaveLength(0);
    expect(load).not.toHaveBeenCalled();
    type(read!);
    await settle();
    expect(load).toHaveBeenCalled();
    expect(screen.queryByTestId("words-not-matched")).toBeNull();
  });

  it("with a chip on, the page says the words were not matched", async () => {
    render(wrap(<SearchView load={dropsThem()} initial={{ rightNow: true }} onOpen={() => {}} />));
    type(ARABIC);
    await settle();
    expect(await screen.findByTestId("words-not-matched")).toBeTruthy();
    // One word the search reads takes the line away.
    type(`Mama ${ARABIC}`);
    await settle();
    expect(screen.queryByTestId("words-not-matched")).toBeNull();
  });
});

describe("the search button sits at the right (n2)", () => {
  it("is in a box of its own, which the row puts at the right", () => {
    render(wrap(<SearchEntry />));
    const row = screen.getByTestId("search-entry");
    const box = row.firstElementChild as HTMLElement;
    expect(getComputedStyle(row).alignItems).toBe("flex-end");
    // The kit's button sets itself to the start: that must not be the box the row lines up.
    expect(box).not.toBe(screen.getByTestId("open-search"));
    expect(getComputedStyle(box).alignSelf).not.toBe("flex-start");
    expect(box.contains(screen.getByTestId("open-search"))).toBe(true);
  });
});
