// pf24load M1: a card cuts a long name off at its end, which is where "(demo)" sits. So every card that
// can show a made-up venue says "Made-up venue" on its own line.
import { MADE_UP_VENUE } from "@tonightly/contracts";
import { HapticsProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { FIXTURE_CARDS } from "../../tonight/picks/fixture";
import { TillyPicksView } from "../../tonight/picks/TillyPicksView";
import type { TodayData } from "../../tonight/today/model";
import { TodayRowsView } from "../../tonight/today/TodayRowsView";
import { ItemRow, ItemTile } from "../components/ItemCard";

afterEach(cleanup);

const base = { meta: "Grill", travel: "", rating: null, match: null, why: null, badges: [], noLiveInfo: false, claimed: false, openNow: null, hoursStale: false, checked: { text: "Checked 20 Dec", stale: false }, source: "Made-up" };
const item = (name: string) => ({ ...base, kind: "place", key: "place:1", id: "1", name }) as never;
const today = (name: string) => ({
  at: "2026-12-10T15:00:00Z", chip: "tonight", chips: [{ key: "tonight", label: "Tonight" }], advisories: [], usedPosition: false, personal: false,
  rows: [{ key: "picks", title: "Picks", empty: null, failed: false, cards: [{ kind: "place", id: "00000000-0000-4000-8000-000000000001", name, area: "Karen", category: "food", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [] }] }],
}) as unknown as TodayData;
const picks = (name: string) => (
  <TillyPicksView now={new Date("2026-12-10T15:00:00Z")} state="ready" where={{ label: "Near you", near: true }} cards={[{ ...FIXTURE_CARDS[0]!, title: name }]} personalised={false} locationOn={false} />
);

const SURFACES: Array<[string, (name: string) => ReactElement]> = [
  ["a list row", (n) => <ItemRow item={item(n)} onPress={() => undefined} />],
  ["a list row on low data", (n) => <ItemRow item={item(n)} lowData onPress={() => undefined} />],
  ["a card in a row", (n) => <ItemTile item={item(n)} onPress={() => undefined} />],
  ["a card in a row on low data", (n) => <ItemTile item={item(n)} lowData onPress={() => undefined} />],
  ["a Today card", (n) => <TodayRowsView state="ready" data={today(n)} />],
  ["a pick from Tilly", picks],
];
const draw = (ui: ReactElement) => render(<ThemeProvider theme="light"><HapticsProvider engine={() => undefined}>{ui}</HapticsProvider></ThemeProvider>);

describe("the made-up label on phone cards", () => {
  for (const [where, show] of SURFACES) {
    it(`is on ${where}, and only for a made-up venue`, () => {
      draw(show("Jumbrik Choma Yard (demo)"));
      expect(screen.getByText(MADE_UP_VENUE)).toBeTruthy();
      cleanup();
      draw(show("Test Grill"));
      expect(screen.queryByText(MADE_UP_VENUE)).toBeNull();
    });
  }
});
