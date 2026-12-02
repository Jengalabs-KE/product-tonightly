import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { SearchView } = await import("../SearchScreen");
const { ROWS, applyQuery, fakeLoader } = await import("./fakeSearch");
const { EMPTY, toQuery } = await import("../model");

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
    await waitFor(() => expect(resultIds()).toHaveLength(1));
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
