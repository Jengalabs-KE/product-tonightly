// The page frame: the shrinking header fades on the UI thread (M3-10), and a list can be the page's scroller (M5-02).
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MOTION, ReduceMotionProvider, ThemeProvider, themeColors } from "@tonightly/ui-native/v2";
import { FlatList, Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Screen, type ScreenScroller } from "../Screen";

vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }) }));

afterEach(() => cleanup());

const wrap = (ui: React.ReactNode, reduced = false) => <ThemeProvider theme="light"><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></ThemeProvider>;
const header = { title: "Plans" };
/** The inline title in the bar: the second "Plans" on the page. */
const inline = () => screen.getByTestId("screen-header").querySelector<HTMLElement>(":scope > div:last-child > div")!;
const seen = () => Number(inline().style.opacity);
function scrollTo(el: HTMLElement, y: number) {
  Object.defineProperty(el, "scrollTop", { value: y, configurable: true });
  fireEvent.scroll(el);
}
const scroller = (inside: string) => {
  let el = screen.getByText(inside).parentElement;
  while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el!;
};

describe("the shrinking header", () => {
  it.each([[false, MOTION.state], [true, MOTION.reduced]])("fades its title in past the large one, and out again (Reduce Motion %s)", async (reduced) => {
    render(wrap(<Screen header={header}><Text>Row</Text></Screen>, reduced));
    expect(seen()).toBe(0);
    scrollTo(scroller("Row"), 200);
    const through: number[] = [];
    await waitFor(() => { through.push(seen()); expect(seen()).toBe(1); }, { interval: 8 });
    expect(through.some((v) => v > 0 && v < 1)).toBe(true);
    expect(inline().getAttribute("aria-hidden")).not.toBe("true");
    scrollTo(scroller("Row"), 0);
    await waitFor(() => expect(seen()).toBe(0));
  });
});

describe("the bar over a scrolled page", () => {
  it.each(["light", "dark"] as const)("is the nearly solid glass, behind the phone's clock too (%s)", (theme) => {
    render(<ThemeProvider theme={theme}><Screen header={header}><Text>Row</Text></Screen></ThemeProvider>);
    const coat = screen.getByTestId("screen-header").firstElementChild as HTMLElement;
    expect(coat.style.top).toBe("0px");
    const [r, g, b, a] = coat.style.backgroundColor.replace(/^rgba?\(|\)$/g, "").split(",").map(Number);
    const glass = themeColors[theme].glass;
    expect([r, g, b]).toEqual([1, 3, 5].map((i) => parseInt(glass.slice(i, i + 2), 16)));
    expect(a).toBeGreaterThanOrEqual(0.97);
  });
});

describe("a list as the page's scroller", () => {
  const rows = Array.from({ length: 200 }, (_, i) => `Row ${i}`);
  const list = (s: ScreenScroller) => <FlatList {...s} testID="rows" data={rows} keyExtractor={(r) => r} renderItem={({ item }) => <Text>{item}</Text>} initialNumToRender={10} />;

  it("puts the large title and the children above the first row, and does not draw every row", () => {
    render(wrap(<Screen header={header} list={list}><Text>Above</Text></Screen>));
    expect(screen.getByRole("heading", { name: "Plans" })).toBeTruthy();
    const text = screen.getByTestId("rows").textContent!;
    expect(text.indexOf("Plans")).toBeLessThan(text.indexOf("Above"));
    expect(text.indexOf("Above")).toBeLessThan(text.indexOf("Row 0"));
    expect(screen.queryByText("Row 199")).toBeNull();
  });

  it("is the only scroller, with the page's padding, and the header still shrinks", async () => {
    render(wrap(<Screen header={header} list={list} />));
    const el = scroller("Row 0");
    expect(el).toBe(screen.getByTestId("rows"));
    expect(el.parentElement!.closest('[style*="overflow-y"]')).toBeNull();
    expect((el.firstElementChild as HTMLElement).style.paddingLeft || (el.firstElementChild as HTMLElement).style.paddingInline).toBeTruthy();
    act(() => scrollTo(el, 200));
    await waitFor(() => expect(seen()).toBe(1));
  });

  it("keeps the page's gap for what is above the rows, and off the list's own container", () => {
    let got: ScreenScroller | undefined;
    render(wrap(<Screen style={{ gap: 16 }} list={(s) => { got = s; return list(s); }}><Text>Above</Text></Screen>));
    expect(got!.contentContainerStyle).not.toHaveProperty("gap");
    expect(got!.contentContainerStyle).toMatchObject({ paddingTop: 47 + 8, paddingBottom: 34 + 24 });
    expect(screen.getByText("Above").parentElement!.style.gap).toBe("16px");
  });
});
