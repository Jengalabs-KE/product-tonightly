// Search in 80 random orders: pages slow, failed and late, the list changed in between. Made-up rows only.
import { ThemeProvider } from "@tonightly/ui-native";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Gate, anyOrder, type ListScreen } from "@/src/shell/__tests__/anyOrder";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});

const { SearchView } = await import("../SearchScreen");
const { ROWS, toResponse } = await import("./fakeSearch");
const { PAGE } = await import("../model");
import type { SearchQueryIn } from "../model";

afterEach(() => cleanup());

const CHIPS = { rooftop: "Rooftop", outdoor: "Outdoor" } as const;
const LISTS = ["", "rooftop", "outdoor", "rooftop,outdoor"];
/** Five pages a list; the server leaves most rows out of each page after it has cut it. */
const TOTAL = 90;
const kept = (i: number) => i % 9 === 0;
const rowId = (list: number, i: number) => `00000000-0000-4000-8000-${list + 3}${String(i).padStart(11, "0")}`;
const pagesOf = (list: number) => Array.from({ length: Math.ceil(TOTAL / PAGE) }, (_, p) =>
  Array.from({ length: PAGE }, (_, i) => p * PAGE + i).filter((i) => i < TOTAL && kept(i)).map((i) => rowId(list, i)));

function start(): { s: ListScreen; gate: Gate } {
  const gate = new Gate();
  const on = new Set<keyof typeof CHIPS>();
  const nameOf = (tags: readonly string[]) => LISTS.find((l) => l === ["rooftop", "outdoor"].filter((t) => tags.includes(t)).join(","))!;
  const load = async (q: SearchQueryIn) => {
    const list = nameOf(String(q.tags ?? "").split(","));
    if (!(await gate.hold(list, Number(q.offset ?? 0) / PAGE))) throw new Error("down");
    const r = toResponse(Array.from({ length: TOTAL }, (_, i) => ({ ...ROWS[0]!, id: rowId(LISTS.indexOf(list), i) })), q);
    return { ...r, results: r.results.filter((x) => kept(Number(x.id.slice(-11)))) };
  };
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system"><SearchView load={load} initial={{ bookable: true }} onOpen={() => {}} /></ThemeProvider>
    </SafeAreaProvider>,
  );
  const button = () => screen.queryByTestId("load-more");
  return {
    gate,
    s: {
      pages: Object.fromEntries(LISTS.map((l, n) => [l, pagesOf(n)])),
      open: () => nameOf([...on]),
      look: () => {
        const count = /^(\d+)(\+?) results$/.exec(screen.queryByTestId("search-count")?.textContent ?? "");
        // "Searching…", with the last list still there, faint.
        if (!count) return null;
        expect(!!button()).toBe(!!count[2]);
        return {
          rows: screen.queryAllByTestId(/^result-0/).map((el) => el.getAttribute("data-testid")!.slice("result-".length)),
          count: Number(count[1]), more: !!count[2], failed: !!screen.queryByText("That didn't load. Try again"),
        };
      },
      readOn: () => void (button() && fireEvent.click(button()!)),
      change: (r) => {
        // Mostly the same chip, so that a list is often left and opened again while a page of it is still on its way.
        const chip = r() < 0.8 ? "rooftop" : "outdoor";
        if (!on.delete(chip)) on.add(chip);
        fireEvent.click(screen.getByText(CHIPS[chip]));
      },
    },
  };
}

describe("Search in any order", () => {
  it.each([0, 1, 2, 3])("the open list is true after every step of 20 orders (%i)", async (part) => {
    let late = 0;
    for (let n = 0; n < 20; n++) {
      const { s, gate } = start();
      late += (await anyOrder(1000 + part * 20 + n, s, gate)).late;
      cleanup();
    }
    expect(late).toBeGreaterThan(5);
  }, 120_000);
});
