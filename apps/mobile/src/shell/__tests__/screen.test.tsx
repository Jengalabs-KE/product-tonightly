// The page frame: the shrinking header fades on the UI thread (M3-10).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MOTION, ReduceMotionProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import { Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Screen } from "../Screen";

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
