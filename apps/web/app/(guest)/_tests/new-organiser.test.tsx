/** The organiser deleted their account and someone else runs the plan: a guest reads who, and never the old name. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NewOrganiser } from "../_components/guest/Parts";
import { ItsOn } from "../_components/guest/GuestApp";
import { isGuestCard, type GuestCard } from "../_lib/guest/contract";

const card = {
  planId: "p", status: "booked", mode: "simple", shape: "pick_place", title: "Dinner", area: null, date: "2026-12-25", window: null, cutoff: null, organiser: "Brian",
  inCount: 1, options: [], winner: null, you: null, names: null, plusGuests: 0, newOrganiser: true,
} as unknown as GuestCard;

describe("a new organiser", () => {
  it("is named on the page, or not named when the plan does not show who runs it", () => {
    expect(isGuestCard(card)).toBe(true);
    expect(renderToStaticMarkup(<NewOrganiser card={card} />)).toContain("This plan has a new organiser: Brian.");
    expect(renderToStaticMarkup(<NewOrganiser card={{ ...card, organiser: null }} />)).toContain("This plan has a new organiser.");
    expect(renderToStaticMarkup(<NewOrganiser card={{ ...card, newOrganiser: undefined }} />)).toBe("");
  });
  it("is said on a decided plan's page too", () => {
    const html = renderToStaticMarkup(<ItsOn code="C" card={card} busy={null} error={null} name="" setName={() => undefined} onAnswer={() => undefined} onSaveName={() => undefined} />);
    expect(html).toContain("This plan has a new organiser: Brian.");
  });
});
