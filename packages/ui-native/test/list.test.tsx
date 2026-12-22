// The recycling list (M5-01). jsdom has no layout, so FlashList is replaced by a plain one that keeps its contract:
// it calls renderItem again for every row when it draws. Real recycling is checked in the gallery and on a phone.
import { render, screen } from "@testing-library/react";
import { createElement, Fragment, type ComponentType, type ReactElement } from "react";
import { Text, View, type ViewStyle } from "react-native";
import { describe, expect, it, vi } from "vitest";

const got = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("@shopify/flash-list", () => ({
  FlashList: (p: { data: unknown[]; renderItem: (i: { item: unknown; index: number }) => ReactElement; keyExtractor: (i: unknown, n: number) => string; ItemSeparatorComponent?: ComponentType }) => {
    got.props = p as unknown as Record<string, unknown>;
    return p.data.map((item, index) => createElement(Fragment, { key: p.keyExtractor(item, index) }, index && p.ItemSeparatorComponent ? createElement(p.ItemSeparatorComponent) : null, p.renderItem({ item, index })));
  },
}));
import { CardRow, List } from "../src/v2";

type Item = { id: string; name: string };
const items: Item[] = [{ id: "a", name: "Asha" }, { id: "b", name: "Brian" }, { id: "c", name: "Cate" }];
const keyOf = (i: Item) => i.id;

describe("List", () => {
  it("draws only the row that changed", () => {
    const drew: string[] = [];
    const row = (i: Item) => { drew.push(i.name); return <Text>{i.name}</Text>; };
    const { rerender } = render(<List data={items} renderItem={row} keyOf={keyOf} />);
    expect(drew).toEqual(["Asha", "Brian", "Cate"]);
    drew.length = 0;
    rerender(<List data={[items[0]!, { id: "b", name: "Bree" }, items[2]!]} renderItem={row} keyOf={keyOf} />);
    expect(drew).toEqual(["Bree"]);
    expect(screen.getByText("Bree")).toBeTruthy();
  });
  it("draws the rows again when extraData changes", () => {
    const drew: string[] = [];
    const row = (i: Item) => { drew.push(i.name); return <Text>{i.name}</Text>; };
    const { rerender } = render(<List data={items} renderItem={row} keyOf={keyOf} extraData={1} />);
    rerender(<List data={items} renderItem={row} keyOf={keyOf} extraData={2} />);
    expect(drew).toHaveLength(6);
  });
  it("puts the gap between rows only", () => {
    const { container } = render(<List data={items} renderItem={(i) => <Text>{i.name}</Text>} keyOf={keyOf} gap={9} />);
    expect([...container.querySelectorAll<HTMLElement>("*")].filter((e) => e.style.height === "9px")).toHaveLength(2);
  });
});

describe("CardRow", () => {
  it("runs sideways, with the 12 gap, the page gutter and no scroll bar", () => {
    const { container } = render(<View><CardRow data={items} renderItem={(i) => <Text>{i.name}</Text>} keyOf={keyOf} /></View>);
    expect(got.props.horizontal).toBe(true);
    expect(got.props.showsHorizontalScrollIndicator).toBe(false);
    expect((got.props.contentContainerStyle as ViewStyle[])[0]!.paddingHorizontal).toBeGreaterThan(0);
    expect([...container.querySelectorAll<HTMLElement>("*")].filter((e) => e.style.width === "12px")).toHaveLength(2);
  });
});
