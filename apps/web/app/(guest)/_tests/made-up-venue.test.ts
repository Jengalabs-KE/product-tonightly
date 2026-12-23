/** pt4: every made-up venue carries its label on the guest's page: while voting, once it's on, and in "I decide". Made-up names only. */
import { MADE_UP_VENUE } from "@tonightly/contracts";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuestApp } from "../_components/guest/GuestApp";
import { IDecideView } from "../_components/guest/IDecideGuest";
import type { GuestCard, GuestOption } from "../_lib/guest/contract";

const option = (pitchId: string, name: string): GuestOption => ({ pitchId, name, meta: null, photoUrl: null, counts: null, mine: null, picked: false });
const card = (over: Partial<GuestCard>): GuestCard => ({
  planId: "plan-1", status: "voting", mode: "open", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2026-12-24", window: null, cutoff: null, organiser: "Nia", inCount: 2,
  options: [option("p-1", "Test Rooftop (demo)"), option("p-2", "Test Grill")], winner: null, you: null, names: null, plusGuests: 0, ...over,
});
const labels = (html: string) => html.split(MADE_UP_VENUE).length - 1;
const page = (over: Partial<GuestCard>) => labels(renderToStaticMarkup(React.createElement(GuestApp, { code: "FRIDINNER", initial: card(over) })));

describe("the guest's page", () => {
  it.each(["open", "simple"] as const)("labels the made-up option, and only that one (%s)", (mode) => expect(page({ mode })).toBe(1));
  it("labels the pick once it's on", () => {
    const winner = (name: string) => ({ ...option("p-1", name), pitchId: "p-1" }) as unknown as GuestCard["winner"];
    expect(page({ status: "locked", winner: winner("Test Rooftop (demo)") })).toBe(1);
    expect(page({ status: "locked", winner: winner("Test Grill") })).toBe(0);
  });
  it("labels it in I decide", () => {
    const nothing = () => undefined;
    const draw = (name: string) => labels(renderToStaticMarkup(React.createElement(IDecideView, {
      card: { ...card({ mode: "simple", options: [] }), iDecide: { phase: "asking", rev: 1, place: { name, area: null, kind: "place" }, start: "2026-12-25T16:00:00Z", end: "2026-12-25T19:00:00Z", timeZone: "Africa/Nairobi",
        timeFixed: false, wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null } },
      busy: false, error: null, notice: null, name: "", code: "ASKGROUP1", form: { open: "no", day: "2026-12-25", time: "19:00", query: "", spots: null, text: "" },
      onCard: nothing, onWords: nothing, onDeleteWords: nothing, onAnswer: nothing, onForm: nothing, onFind: nothing, onSuggest: nothing, onName: nothing, onSaveName: nothing,
    } as never)));
    expect(draw("Test Rooftop (demo)")).toBe(1);
    expect(draw("Test Grill")).toBe(0);
  });
});
