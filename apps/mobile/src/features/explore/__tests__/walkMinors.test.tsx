// The walk's small findings on Today and Explore: one way of writing a time (m14) and an event's date clear of the
// heart (m16). Made-up data only.
import { HapticsProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { matchLine, metaOf, type TodayCard } from "../../tonight/today/model";
import { ItemTile } from "../components/ItemCard";
import { cardMatch, matchText } from "../hub/cards";

afterEach(cleanup);

const reason = (text: string) => ({ score: 0.5, reason: text, signals: {} });

describe("one way of writing a time (m14)", () => {
  it.each([
    ["in Westlands · starts 18:30 · from KSh 500", "in Westlands · starts 6:30pm · from KSh 500"],
    ["near you · open at 20:00", "near you · open at 8pm"],
    ["2 km away · usually open from 00:15", "2 km away · usually open from 12:15am"],
  ])("Today and the cards both say %s as %s", (sent, said) => {
    expect(matchLine({ match: reason(sent) } as never)).toBe(said);
    expect(matchText(cardMatch(reason(sent), "food"))).toBe(said);
    // Other numbers are left as they are.
    const other = "about KSh 1,800 a head · open now";
    expect(matchLine({ match: reason(other) } as never)).toBe(other);
  });

  it("an event's start on a Today card is written the same way as its reason", () => {
    const card = { kind: "event", startsAt: "2030-03-08T17:00:00Z", category: "other", area: null, priceFromKes: null } as unknown as TodayCard;
    expect(metaOf(card)).toBe("Fri 8 Mar, 8pm");
    expect(metaOf({ ...card, startsAt: "2030-03-08T15:30:00Z" })).toBe("Fri 8 Mar, 6:30pm");
  });
});

describe("an event's date and the heart (m16)", () => {
  const when = "Tomorrow, Thu 24 Dec · 7:30pm – 11pm";
  const event = {
    kind: "event", key: "event:1", id: "1", title: "Made-up Jazz Night", when, where: "Test Hall", price: "Free", badges: [], match: null, label: "verified",
    checked: { text: "Checked 20 Dec", stale: false }, source: "Made-up",
  } as never;

  it("the date is its own line above the name, not a tag on the photo where the heart sits", () => {
    render(<ThemeProvider theme="light"><HapticsProvider engine={() => undefined}><ItemTile item={event} onPress={() => undefined} onSave={() => undefined} saved={false} /></HapticsProvider></ThemeProvider>);
    const date = screen.getByText(when);
    for (let el: HTMLElement | null = date; el && el !== document.body; el = el.parentElement) expect(getComputedStyle(el).position).not.toBe("absolute");
    expect(date.compareDocumentPosition(screen.getByText("Made-up Jazz Night")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save Made-up Jazz Night" })).toBeTruthy();
  });
});
