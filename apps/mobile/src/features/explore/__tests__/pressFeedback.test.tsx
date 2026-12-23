// M3-12: cards, saved rows, map pins and removable chips show a press, and a picked pin springs to its size.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider, ReduceMotionProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const springs = vi.hoisted(() => [] as Array<[number, string]>);
vi.mock("@/src/ui/motion", async (real) => {
  const actual = await real<typeof import("@/src/ui/motion")>();
  return { ...actual, springTo: (to: number, name: "snappy") => { springs.push([to, name]); return to; } };
});
const { MapCanvas, RemovableChip, SavedRow } = await import("../v3/parts");
const { AreaMap, pinsFor } = await import("../components/AreaMap");
const { ItemTile } = await import("../components/ItemCard");

afterEach(() => { cleanup(); springs.length = 0; });

const Kit = ({ children, reduced = false }: { children: ReactNode; reduced?: boolean }) => (
  <ThemeProvider>
    <HapticsProvider engine={() => undefined}><ReduceMotionProvider on={reduced}>{children}</ReduceMotionProvider></HapticsProvider>
  </ThemeProvider>
);
const down = (el: HTMLElement) => fireEvent.mouseDown(el, { button: 0 });
const saved = { id: "s1", name: "Made-up Grill", area: "Westlands", kind: "restaurant" } as never;
const pins = [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }];
const card = { kind: "place", key: "place:1", id: "1", name: "Made-up Rooftop", meta: "Grill", travel: "", rating: null, match: null, why: null, badges: [], noLiveInfo: false, claimed: false, openNow: null, hoursStale: false, checked: { text: "Checked 20 Dec", stale: false }, source: "Made-up source" } as never;

describe("a press shows (M3-12)", () => {
  it.each([
    ["a card", <ItemTile key="t" item={card} onPress={() => undefined} />, /^Made-up Rooftop/],
    ["a removable chip", <RemovableChip key="c">Rooftop</RemovableChip>, "Remove Rooftop"],
    ["a saved row", <SavedRow key="s" place={saved} savedAt="2026-12-20T10:00:00Z" />, /^Made-up Grill/],
    ["a map pin", <MapCanvas key="m" pins={pins} height={200} />, "Alpha"],
  ] as const)("%s dims while held", async (_what, ui, name) => {
    render(<Kit>{ui}</Kit>);
    const el = screen.getByRole("button", { name });
    down(el);
    await waitFor(() => expect(Number(el.style.opacity)).toBeLessThan(1));
    // Let the press spring finish before the page goes away.
    fireEvent.mouseUp(el, { button: 0 });
    await waitFor(() => expect(Number(el.style.opacity)).toBe(1), { timeout: 3000 });
  });
});

describe("a picked pin springs (M3-12)", () => {
  const picked = (selected?: string, reduced = false) => <Kit reduced={reduced}><MapCanvas pins={pins} selected={selected} height={200} /></Kit>;
  it("springs when it changes size, not on the first draw", () => {
    const r = render(picked());
    expect(springs).toEqual([]);
    r.rerender(picked("a"));
    expect(springs).toEqual([[1, "snappy"]]);
  });
  it("does not move under Reduce Motion", () => {
    const r = render(picked(undefined, true));
    r.rerender(picked("a", true));
    expect(springs).toEqual([]);
  });
  it("a dot that turns into a label on the area map springs too", () => {
    // Two pins on one spot: only one can carry a label, so the other is a dot until it is picked.
    const places = ["one", "two"].map((k) => ({ kind: "place", key: k, id: k, name: `Made-up ${k}`, location: { lat: -1.2635, lng: 36.8031 } }));
    const map = pinsFor(places as never);
    expect(map).toHaveLength(2);
    const draw = (selected: string | null) => <Kit><AreaMap pins={map} selected={selected} onSelect={() => undefined} width={360} height={300} /></Kit>;
    const r = render(draw(map[0]!.item.key));
    springs.length = 0;
    r.rerender(draw(map[1]!.item.key));
    expect(springs.length).toBeGreaterThan(0);
  });
});
