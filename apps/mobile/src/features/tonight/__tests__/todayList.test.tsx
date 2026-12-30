// M5-03: Today is one recycling list, one item per row, and each row's cards are a sideways list.
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement, Fragment, type ReactElement, type ReactNode } from "react";
import { Text } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodayRows } from "../today/TodayRows";

type Drawn = { data: unknown[]; horizontal?: boolean; keys: string[]; kinds: string[] };
const lists = vi.hoisted(() => [] as Drawn[]);
vi.mock("@shopify/flash-list", () => ({
  FlashList: (p: { data: unknown[]; horizontal?: boolean; keyExtractor: (i: unknown, n: number) => string; getItemType?: (i: unknown, n: number) => string; renderItem: (i: { item: unknown; index: number }) => ReactElement; ListHeaderComponent?: ReactNode; ListFooterComponent?: ReactNode }) => {
    lists.push({ data: p.data, horizontal: p.horizontal, keys: p.data.map(p.keyExtractor), kinds: p.data.map((i, n) => p.getItemType?.(i, n) ?? "") });
    return createElement(Fragment, null, p.ListHeaderComponent, p.data.map((item, index) => createElement(Fragment, { key: p.keyExtractor(item, index) }, p.renderItem({ item, index }))), p.ListFooterComponent);
  },
}));
const loadToday = vi.hoisted(() => vi.fn());
vi.mock("../today/model", async (original) => ({ ...(await original<object>()), loadToday }));
vi.mock("../../explore/hub/location", () => ({ useHubLocation: () => ({ state: { kind: "city" }, where: {} }) }));
vi.mock("../../explore/hub/useHub", async (original) => ({ ...(await original<object>()), useHubSource: () => ({}), useWho: () => "out" }));

afterEach(() => { cleanup(); lists.length = 0; });

const card = (n: number) => ({ kind: "place", id: `00000000-0000-4000-8000-00000000000${n}`, name: `Made-up Bar ${n}`, area: "Karen", category: "bar", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [] });
const row = (key: string, cards: unknown[]) => ({ key, title: `Row ${key}`, empty: "Nothing yet.", failed: false, cards });
const data = { at: "2026-12-10T14:40:00Z", chip: "tonight", chips: [{ key: "tonight", label: "Tonight" }], advisories: [], usedPosition: false, personal: false,
  rows: [row("picks", [card(1), card(2)]), row("whats_on", [card(3)]), row("trending_near", [])] };

describe("Today is a list (M5-03)", () => {
  it("has one item per row, what stands above and below outside the items, and a sideways list inside each row with cards", async () => {
    loadToday.mockResolvedValueOnce(data);
    render(<ThemeProvider theme="light"><TodayRows above={<Text>above</Text>} below={<Text>below</Text>} /></ThemeProvider>);
    await screen.findByText("Made-up Bar 3");
    const page = lists.filter((l) => !l.horizontal).at(-1)!;
    expect(page.keys).toEqual(["picks", "whats_on"]);
    // A kind per row: a row's sideways place is never handed to another row.
    expect(page.kinds).toEqual(page.keys);
    const sideways = lists.filter((l) => l.horizontal);
    expect(new Set(sideways.map((l) => l.keys.join()))).toEqual(new Set([`place-${card(1).id},place-${card(2).id}`, `place-${card(3).id}`]));
    const text = document.body.textContent!;
    expect(text.indexOf("above")).toBeLessThan(text.indexOf("Row picks"));
    expect(text).not.toContain("Nothing yet.");
    expect(text.indexOf("Row whats_on")).toBeLessThan(text.indexOf("below"));
  });
});
