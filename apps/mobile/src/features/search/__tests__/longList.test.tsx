// A long list is read to its end when the server leaves rows out of its pages after cutting them, and it stops with
// the website's words where the route skips no further. Made-up rows only.
import { routes } from "@tonightly/contracts";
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
const { ROWS, THINGS, fakeLoader, toResponse } = await import("./fakeSearch");
const { CUT_WORDS, MAX_OFFSET, PAGE, THINGS_LIMIT } = await import("../model");
import type { SearchQueryIn } from "../model";

const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
  </SafeAreaProvider>
);

const rowId = (i: number) => `00000000-0000-4000-8000-2${String(i).padStart(11, "0")}`;

/** `total` rows; the page is cut first and the rows `out` names are then left out of it, as the server does. */
function server(total: number, out: (i: number) => boolean) {
  const rows = Array.from({ length: total }, (_, i) => ({ ...ROWS[0]!, id: rowId(i) }));
  const offsets: number[] = [];
  const load = async (q: SearchQueryIn) => {
    offsets.push(Number(q.offset ?? 0));
    if (!routes.search.query!.safeParse(q).success) throw new Error("refused");
    const r = toResponse(rows, q);
    return { ...r, results: r.results.filter((x) => !out(Number(x.id.slice(-11)))) };
  };
  return { load, offsets, kept: rows.map((r) => r.id).filter((_, i) => !out(i)) };
}

const shown = () => screen.queryAllByTestId(/^result-0/).map((el) => el.getAttribute("data-testid")!.slice("result-".length));
const button = () => screen.queryByTestId("load-more");

async function readToEnd(offsets: number[]) {
  while (button()) {
    const before = offsets.length;
    fireEvent.click(button()!);
    await waitFor(() => {
      expect(offsets.length).toBeGreaterThan(before);
      expect(button()?.getAttribute("aria-busy")).not.toBe("true");
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(offsets.length).toBeLessThan(40);
  }
}

const open = (load: ReturnType<typeof server>["load"]) =>
  render(wrap(<SearchView load={load} initial={{ bookable: true }} onOpen={() => {}} />));

afterEach(() => cleanup());

describe("Search: a long list on the phone", () => {
  it("reaches every row once and then drops Show more, when each page is short", async () => {
    const s = server(90, (i) => i % 4 === 0);
    open(s.load);
    await waitFor(() => expect(button()).not.toBeNull());
    await readToEnd(s.offsets);
    expect(shown()).toEqual(s.kept);
    expect(s.offsets).toEqual([0, 20, 40, 60, 80]);
    expect(screen.getByTestId("search-count").textContent).toBe(`${s.kept.length} results`);
    expect(screen.queryByTestId("search-cut")).toBeNull();
  });

  it("goes on past a first page with every row left out", async () => {
    const s = server(50, (i) => i < PAGE);
    open(s.load);
    await waitFor(() => expect(button()).not.toBeNull());
    expect(screen.queryByText("Nothing matches yet")).toBeNull();
    await readToEnd(s.offsets);
    expect(shown()).toEqual(s.kept);
  });

  it("stops at the route's last page and says so, with no failed call", async () => {
    const s = server(700, () => false);
    open(s.load);
    await waitFor(() => expect(button()).not.toBeNull());
    await readToEnd(s.offsets);
    expect(Math.max(...s.offsets)).toBe(MAX_OFFSET);
    expect(shown()).toEqual(s.kept.slice(0, MAX_OFFSET + PAGE));
    expect(screen.getByTestId("search-cut").textContent).toBe(CUT_WORDS);
    expect(screen.queryByText("That didn't load. Try again")).toBeNull();
  }, 60_000);

  it("MAX_OFFSET is what the route takes", () => {
    const query = routes.search.query!;
    expect(query.safeParse({ offset: MAX_OFFSET }).success).toBe(true);
    expect(query.safeParse({ offset: MAX_OFFSET + 1 }).success).toBe(false);
  });
});

describe("Search: where a list ends", () => {
  const things = (n: number) => async () => ({ activities: Array.from({ length: n }, (_, i) => ({ ...THINGS[0]!, id: rowId(900 + i) })) });
  const onlyThings = (n: number) =>
    render(wrap(<SearchView load={fakeLoader()} loadThings={things(n)} initial={{ kinds: ["activity"] }} onOpen={() => {}} />));

  it("a full answer of things to do may be cut: the count has its + and the words stand under the list", async () => {
    onlyThings(THINGS_LIMIT);
    const note = await screen.findByTestId("search-things-cut");
    expect(note.textContent).toBe(CUT_WORDS);
    expect(screen.getByTestId("search-things").lastElementChild).toBe(note);
    expect(screen.getByTestId("search-count").textContent).toBe(`${THINGS_LIMIT}+ results`);
  });

  it("one short of a full answer is the whole list", async () => {
    onlyThings(THINGS_LIMIT - 1);
    await screen.findByTestId("search-things");
    expect(screen.getByTestId("search-count").textContent).toBe(`${THINGS_LIMIT - 1} results`);
    expect(screen.queryByTestId("search-things-cut")).toBeNull();
  });
});

describe("Search: Show more belongs to its search", () => {
  const FAILED = "That didn't load. Try again";
  const calm = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  const chip = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));

  /** Later pages of the first list wait until they are let go, to fail or to answer. */
  function held() {
    const s = server(90, () => false);
    const waiting: Array<(ok: boolean) => void> = [];
    const load = async (q: SearchQueryIn) => {
      if (q.offset && !q.tags) {
        const ok = await new Promise<boolean>((r) => waiting.push(r));
        if (!ok) throw new Error("down");
      }
      return s.load({ ...q, tags: undefined });
    };
    const answer = async (ok: boolean) => {
      await act(async () => waiting.shift()!(ok));
      await calm();
    };
    return { load, answer };
  }
  const start = async (load: (q: SearchQueryIn) => ReturnType<ReturnType<typeof server>["load"]>) => {
    open(load);
    await waitFor(() => expect(button()).not.toBeNull());
    fireEvent.click(button()!);
  };
  const changeList = async () => {
    chip("Rooftop");
    await waitFor(() => expect(button()).not.toBeNull());
    await waitFor(() => expect(screen.getByTestId("search-count").textContent).toBe("20+ results"));
  };

  it("a new list does not carry the failure of the old one, also when it is opened again", async () => {
    const s = held();
    await start(s.load);
    await s.answer(false);
    expect(button()!.textContent).toBe(FAILED);
    await changeList();
    expect(button()!.textContent).toBe("Show more");
    chip("Rooftop");
    await waitFor(() => expect(button()).not.toBeNull());
    expect(button()!.textContent).toBe("Show more");
  });

  it("a page of the old list that fails late says nothing on the new one", async () => {
    const s = held();
    await start(s.load);
    await changeList();
    expect(button()!.getAttribute("aria-busy")).not.toBe("true");
    await s.answer(false);
    expect(button()!.textContent).toBe("Show more");
  });

  it("a page of the old list that lands late leaves the new list's later pages in place", async () => {
    const s = held();
    await start(s.load);
    await changeList();
    fireEvent.click(button()!);
    await waitFor(() => expect(shown()).toHaveLength(40));
    await s.answer(true);
    expect(shown()).toHaveLength(40);
  });
});
