// M6-03: a card's photo carries the place's or event's tag, and only one card in the app carries it at a time.
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const boxes = vi.hoisted(() => ({ live: new Map<string, string>() }));
vi.mock("react-native-reanimated", async (real) => {
  const actual = await real<typeof import("react-native-reanimated")>();
  const React = await import("react");
  // A stand-in that keeps the tag it was MADE with, as the phone does.
  const View = React.forwardRef((props: { sharedTransitionTag?: string; children?: React.ReactNode }, _ref) => {
    const made = React.useRef(props.sharedTransitionTag);
    const id = React.useId();
    React.useEffect(() => {
      if (made.current) boxes.live.set(id, made.current);
      return () => void boxes.live.delete(id);
    }, [id]);
    return React.createElement(React.Fragment, null, props.children);
  });
  return { ...actual, default: { ...actual.default, View } };
});
const { ItemRow, ItemTile } = await import("../components/ItemCard");
const { PlaceRow } = await import("../v3/parts");
const { TodayRowsView } = await import("../../tonight/today/TodayRowsView");

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
beforeEach(() => on("ios"));
afterEach(() => { cleanup(); on(was); boxes.live.clear(); });
const tags = () => [...boxes.live.values()];
const touch = (el: Element) => { fireEvent.mouseDown(el, { button: 0 }); fireEvent.mouseUp(el, { button: 0 }); };
const carries = (...want: string[]) => waitFor(() => expect(tags()).toEqual(want));

const item = (kind: "place" | "event", id: string, name: string) => ({ kind, key: `${kind}:${id}`, id, name, title: name, when: "Fri · 8 PM", where: "Karen", price: "Free", label: "verified", meta: "Grill", travel: "", rating: null, match: null, why: null, badges: [], noLiveInfo: false, claimed: false, openNow: null, hoursStale: false, checked: { text: "Checked 20 Dec", stale: false }, source: "Made-up" }) as never;

describe("card photos carry a tag (M6-03)", () => {
  it("none until a card is touched, then one, with the id and kind, and it moves with the next touch", async () => {
    render(<ThemeProvider theme="light">
      <ItemTile item={item("place", "p1", "Made-up Grill")} onPress={() => undefined} />
      <ItemRow item={item("place", "p1", "Made-up Grill")} onPress={() => undefined} />
      <ItemRow item={item("event", "e1", "Made-up Night")} onPress={() => undefined} />
    </ThemeProvider>);
    expect(tags()).toEqual([]);
    const [tile, row] = screen.getAllByRole("button", { name: /^Made-up Grill/ });
    touch(tile!);
    await carries("photo-place-p1");
    // The same place a second time on the page: still one tag.
    touch(row!);
    await carries("photo-place-p1");
    touch(screen.getByRole("button", { name: /^Made-up Night/ }));
    await carries("photo-event-e1");
  });
  it("Explore's place rows and Today's cards carry one too", async () => {
    const place = { id: "p9", name: "Made-up Cafe", kind: "cafe", area: "Karen", priceFromKes: null, distanceKm: null, match: 80, hours: null, checkedAt: "2026-12-20T10:00:00Z" } as never;
    render(<ThemeProvider theme="light"><PlaceRow place={place} now={new Date("2026-12-20T12:00:00Z")} located={false} /></ThemeProvider>);
    touch(screen.getByRole("button", { name: /^Made-up Cafe/ }));
    await carries("photo-place-p9");
    cleanup();
    const card = { kind: "event", id: "e7", name: "Made-up Party", area: "Karen", category: "nightlife", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [] };
    const data = { at: "2026-12-20T12:00:00Z", chip: "tonight", chips: [], advisories: [], usedPosition: false, personal: false, rows: [{ key: "picks", title: "Picks", empty: null, failed: false, cards: [card] }] } as never;
    render(<ThemeProvider theme="light"><TodayRowsView state="ready" data={data} onOpen={() => undefined} /></ThemeProvider>);
    expect(tags()).toEqual([]);
    fireEvent.touchStart(screen.getByRole("button", { name: /^Made-up Party/ }), { changedTouches: [{ identifier: 1, clientX: 1, clientY: 1 }], touches: [] });
    await carries("photo-event-e7");
  });
});
