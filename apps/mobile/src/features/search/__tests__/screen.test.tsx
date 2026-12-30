import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hookedUp } from "@/src/shell/__tests__/listening";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { SearchView } = await import("../SearchScreen");
import type { SearchLoader } from "../SearchScreen";
const { ROWS, THINGS, applyQuery, fakeLoader, fakeThings } = await import("./fakeSearch");
const { EMPTY, forKinds, toQuery, toThingsQuery } = await import("../model");

const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

const resultIds = (prefix = "result-") => screen.queryAllByTestId(new RegExp(`^${prefix}`)).map((el) => el.getAttribute("data-testid")!.slice(prefix.length));
const chip = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}(,| selected|$)`) });

async function typeWords(words: string) {
  fireEvent.change(screen.getByTestId("search-input"), { target: { value: words } });
  await waitFor(() => expect(screen.queryByTestId("search-count") ?? screen.queryByText("Nothing matches yet")).not.toBeNull(), { timeout: 3000 });
}

afterEach(() => cleanup());

describe("Search screen on GET /search", () => {
  it("empty state before anything is typed or picked, and no call is made", () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    expect(screen.getByText("What are you after?")).toBeTruthy();
    expect(load.calls).toHaveLength(0);
  });

  it("loading state while the route answers", async () => {
    let release: () => void = () => {};
    const load = vi.fn((q) => new Promise<ReturnType<typeof fakeLoader> extends (...a: never[]) => Promise<infer R> ? R : never>((res) => {
      release = () => res(fakeLoader()(q) as never);
    }));
    render(wrap(<SearchView load={load as never} initial={{ rightNow: true }} onOpen={() => {}} />));
    expect(screen.getByRole("progressbar", { name: "Searching" })).toBeTruthy();
    await act(async () => release());
  });

  it("chips narrow results: category, then a tag, then Right Now", async () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await typeWords("test");
    expect(resultIds().sort()).toEqual(ROWS.map((r) => r.id).sort());

    fireEvent.click(chip("Food"));
    await waitFor(() => expect(resultIds()).toHaveLength(3));
    expect(load.calls.at(-1)).toMatchObject({ categories: "food" });

    fireEvent.click(chip("Rooftop"));
    await waitFor(() => expect(resultIds()).toHaveLength(1));
    expect(load.calls.at(-1)).toMatchObject({ categories: "food", tags: "rooftop" });

    fireEvent.click(chip("Rooftop"));
    fireEvent.click(chip("Right Now"));
    // One row is on screen already: one turn for this search to be asked, one for its answer to be drawn.
    await hookedUp();
    expect(load.calls.at(-1)).toMatchObject({ openNow: "true" });
    await hookedUp();
    expect(screen.getByTestId("search-count").textContent).not.toBe("Searching…");
    expect(resultIds()).toHaveLength(1);
    expect(load.calls.at(-1)).toMatchObject({ kinds: "place", openNow: "true", maxTravelMin: 30, categories: "food" });
    expect(screen.getByTestId("right-now-note").textContent).toContain("of the city centre");
    // The screen shows exactly what the route gave for that query.
    expect(resultIds()).toEqual(applyQuery(toQuery({ ...EMPTY, q: "test", categories: ["food"], rightNow: true })).map((r) => r.id));
  });

  it("filters in the sheet narrow results only after Show results", async () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await typeWords("test");
    const before = resultIds().length;
    fireEvent.click(screen.getByTestId("open-filters"));
    fireEvent.click(chip("Places"));
    fireEvent.click(screen.getByRole("switch", { name: /Open now/ }));
    expect(resultIds()).toHaveLength(before);
    fireEvent.click(screen.getByTestId("apply-filters"));
    await waitFor(() => expect(resultIds().length).toBeLessThan(before));
    expect(load.calls.at(-1)).toMatchObject({ kinds: "place", openNow: "true" });
    expect(screen.getByTestId("open-filters").textContent).toContain("Filters (2)");
  });

  it("the map shows the same results as the list", async () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await typeWords("test");
    const list = resultIds().sort();
    fireEvent.click(screen.getByRole("tab", { name: "Map" }));
    await waitFor(() => expect(screen.getByTestId("results-map")).toBeTruthy());
    const pins = resultIds("pin-");
    const off = resultIds("offmap-");
    expect([...pins, ...off].sort()).toEqual(list);
    // Places with a point are pins; the event with no point is listed under the map.
    expect(off).toEqual([ROWS[5]!.id]);
    expect(pins).toHaveLength(5);
  });

  it("no results: says so and offers to clear", async () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} onOpen={() => {}} />));
    await typeWords("nothing like this");
    expect(screen.getByText("Nothing matches yet")).toBeTruthy();
  });

  it("error state with a retry that works", async () => {
    let down = true;
    const load = fakeLoader({ fail: () => down });
    render(wrap(<SearchView load={load} initial={{ rightNow: true }} onOpen={() => {}} />));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Try again/ }).length).toBeGreaterThan(0));
    down = false;
    fireEvent.click(screen.getAllByRole("button", { name: /Try again/ })[0]!);
    await waitFor(() => expect(resultIds().length).toBeGreaterThan(0));
  });

  it("Show more asks for the next page and keeps the first", async () => {
    const load = fakeLoader();
    const many = Array.from({ length: 25 }, (_, i) => ({ ...ROWS[0]!, id: `00000000-0000-4000-8000-1${String(i).padStart(11, "0")}` }));
    ROWS.push(...many);
    try {
      render(wrap(<SearchView load={load} onOpen={() => {}} />));
      await typeWords("skyline");
      expect(resultIds()).toHaveLength(20);
      fireEvent.click(screen.getByTestId("load-more"));
      await waitFor(() => expect(resultIds()).toHaveLength(26));
      expect(load.calls.at(-1)).toMatchObject({ offset: 20 });
    } finally {
      ROWS.splice(6);
    }
  });

  it("opening a result passes the item and its place in the list", async () => {
    const opened: string[] = [];
    render(wrap(<SearchView load={fakeLoader()} onOpen={(it, i) => opened.push(`${it.id}@${i}`)} />));
    await typeWords("skyline");
    fireEvent.click(screen.getByTestId(`result-${ROWS[0]!.id}`));
    expect(opened).toEqual([`${ROWS[0]!.id}@0`]);
  });
});

describe("things to do in search, on GET /activities", () => {
  const thingIds = () => resultIds("search-thing-");

  it("every thing filter reaches the query; place chips leave things out", () => {
    const state = { ...EMPTY, kinds: ["activity" as const], thingKinds: ["outdoors", "wellness"], free: true, maxHead: 1000, group: 4, kids: true, age: 8, setting: "outdoor" as const, bookable: true };
    expect(toThingsQuery(state)).toMatchObject({ city: "nairobi", categories: "outdoors,wellness", free: "true", maxPriceMinor: 100000, groupSize: 4, kids: "true", minAge: 8, setting: "outdoor", bookable: "true" });
    expect(toThingsQuery({ ...EMPTY, q: "pottery" })).toMatchObject({ q: "pottery" });
    expect(toThingsQuery(EMPTY)).toBeNull();
    expect(toThingsQuery({ ...EMPTY, q: "pottery", kinds: ["place"] })).toBeNull();
    expect(toThingsQuery({ ...EMPTY, q: "pottery", tags: ["rooftop"] })).toBeNull();
    expect(toThingsQuery({ ...EMPTY, q: "pottery", rightNow: true })).toBeNull();
    // Moving to the other side drops the chips that cannot apply there.
    expect(forKinds({ ...EMPTY, q: "x", rightNow: true, tags: ["rooftop"] }, ["activity"])).toEqual({ ...EMPTY, q: "x", kinds: ["activity"] });
    expect(forKinds({ ...state, q: "x" }, ["place"])).toEqual({ ...EMPTY, q: "x", kinds: ["place"], bookable: true });
  });

  it("the Things to do chip shows only things, narrows by kind, and opens one", async () => {
    const load = fakeLoader();
    const things = fakeThings();
    const opened: string[] = [];
    render(wrap(<SearchView load={load} loadThings={things} onOpen={() => {}} onOpenThing={(x) => opened.push(x)} />));
    fireEvent.click(chip("Things to do"));
    await waitFor(() => expect(thingIds()).toHaveLength(2));
    expect(load.calls).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /^Rooftop/ })).toBeNull();
    fireEvent.click(chip("Outdoors"));
    await waitFor(() => expect(thingIds()).toEqual([THINGS[1]!.id]));
    expect(things.calls.at(-1)).toMatchObject({ categories: "outdoors" });
    fireEvent.click(screen.getByTestId(`search-thing-${THINGS[1]!.id}`));
    expect(opened).toEqual([THINGS[1]!.id]);
  });

  it("words find things beside places and events, even when nothing else matches", async () => {
    const load = fakeLoader();
    render(wrap(<SearchView load={load} loadThings={fakeThings()} onOpen={() => {}} />));
    await typeWords("pottery");
    await waitFor(() => expect(thingIds()).toEqual([THINGS[0]!.id]));
    expect(screen.queryByText("Nothing matches yet")).toBeNull();
    expect(load.calls.at(-1)).toMatchObject({ q: "pottery" });
  });

  it("words that only things to do matched put them first, above the stand-in places", async () => {
    const standIns: SearchLoader = async (q) => {
      const r = await fakeLoader()({ ...q, q: undefined });
      return { ...r, results: r.results.map((x) => ({ ...x, flags: ["words_not_matched"] })) };
    };
    render(wrap(<SearchView load={standIns} loadThings={fakeThings()} onOpen={() => {}} />));
    await typeWords("pottery");
    await waitFor(() => expect(thingIds()).toEqual([THINGS[0]!.id]));
    const things = screen.getByTestId("search-things");
    expect(things.compareDocumentPosition(screen.getAllByTestId(/^result-/)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("words-not-matched").textContent).toContain("didn't match any place or event");
    expect(screen.getAllByTestId("search-things")).toHaveLength(1);
  });

  it("words that nothing matched are said, above the stand-in places", async () => {
    const standIns: SearchLoader = async (q) => {
      const r = await fakeLoader()({ ...q, q: undefined });
      return { ...r, results: r.results.map((x) => ({ ...x, flags: ["words_not_matched"] })) };
    };
    render(wrap(<SearchView load={standIns} loadThings={fakeThings()} onOpen={() => {}} />));
    await typeWords("zzqqx");
    expect(thingIds()).toHaveLength(0);
    const note = screen.getByTestId("words-not-matched");
    expect(note.textContent).toContain("didn't match any place or event");
    expect(note.compareDocumentPosition(screen.getAllByTestId(/^result-/)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByTestId("words-not-matched")).toHaveLength(1);
  });

  it("if things cannot be read beside places, the places still show", async () => {
    render(wrap(<SearchView load={fakeLoader()} loadThings={fakeThings({ fail: () => true })} onOpen={() => {}} />));
    await typeWords("skyline");
    expect(resultIds()).toHaveLength(1);
    expect(thingIds()).toHaveLength(0);
  });

  it("thing filters are in the sheet", async () => {
    const things = fakeThings();
    render(wrap(<SearchView load={fakeLoader()} loadThings={things} initial={{ kinds: ["activity"] }} onOpen={() => {}} />));
    await waitFor(() => expect(thingIds()).toHaveLength(2));
    fireEvent.click(screen.getByTestId("open-filters"));
    fireEvent.click(screen.getByRole("switch", { name: /Good with kids/ }));
    fireEvent.change(screen.getByTestId("youngest-input"), { target: { value: "8" } });
    fireEvent.click(chip("Indoor"));
    fireEvent.click(screen.getByTestId("apply-filters"));
    await waitFor(() => expect(things.calls.at(-1)).toMatchObject({ kids: "true", minAge: 8, setting: "indoor" }));
  });
});
