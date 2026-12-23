/** A taken-down pitch offers no vote on the guest link, and a pitched thing to do words its price. Made-up names only. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuestApp } from "../_components/guest/GuestApp";
import { isGuestCard, type GuestCard, type GuestOption } from "../_lib/guest/contract";
import { pitchMeta } from "../_lib/places";
import { pitchMeta as memberPitchMeta } from "../../../src/consumer/plan/Pitches";

const option = (over: Partial<GuestOption>): GuestOption => ({ pitchId: "p-1", name: "Test Kitchen One", meta: "Grill", photoUrl: null, counts: null, mine: null, picked: false, ...over });
const card = (mode: "open" | "simple"): GuestCard => ({
  planId: "plan-1", status: "voting", mode, shape: "pick_place", title: "Dinner", area: "Westlands",
  date: "2026-12-04", window: null, cutoff: null, organiser: "Nia", inCount: 2,
  options: [option({}), option({ pitchId: "p-2", name: "No longer listed", meta: null, gone: true })],
  winner: null, you: null, names: null, plusGuests: 0,
});
const page = (c: GuestCard) => renderToStaticMarkup(React.createElement(GuestApp, { code: "FRIDINNER", initial: c }));

describe("a taken-down pitch on the guest link", () => {
  it("is a card the page accepts", () => expect(isGuestCard(card("open"))).toBe(true));
  it("open vote: no In, Maybe or Pass on it", () => {
    const html = page(card("open"));
    expect(html).toContain("No longer listed");
    expect(html).toContain('aria-label="Pass on Test Kitchen One"');
    expect(html).not.toMatch(/aria-label="(In|Maybe|Pass) on No longer listed"/);
  });
  it("simple mode: no I'm in on it", () => {
    const html = page(card("simple"));
    expect(html).toContain("m in, Test Kitchen One");
    expect(html).not.toContain("m in, No longer listed");
  });
});

const target = (min: number | null, max: number | null) => ({
  name: "Test Walk", category: "outdoors", areaId: null, priceBand: null, pricePerHeadMinor: min, priceMaxMinor: max, currency: "KES", startsAt: null, label: null,
});
const CASES: [number | null, number | null, string | null][] = [
  [0, 0, "Free"],
  [50_000, 50_000, "KSh 500 a head"],
  [50_000, 150_000, "From KSh 500 a head"],
  [50_000, null, "From KSh 500 a head"],
  [0, 150_000, "Up to KSh 1,500 a head"],
  [null, 150_000, "Up to KSh 1,500 a head"],
  [null, null, null],
  [0, null, null],
];

describe("a pitched thing to do's price", () => {
  it.each(CASES)("%s to %s reads %s", (min, max, words) => {
    const line = ["Outdoors", words].filter(Boolean).join(" · ");
    expect(pitchMeta(target(min, max))).toBe(line);
    expect(memberPitchMeta({ target: target(min, max) } as unknown as Parameters<typeof memberPitchMeta>[0])).toBe(line);
  });
  it("a place keeps its own words", () => {
    const place = { name: "Test Kitchen One", category: "food", areaId: null, priceBand: null, pricePerHeadMinor: 240_000, currency: "KES", startsAt: null, label: null };
    expect(pitchMeta(place)).toBe("Food · KSh 2,400 a head");
  });
  it.each([[18, "18+, bring ID"], [21, "21+, bring ID"]])("a %i+ place says so, for guests and members", (ageLimit, words) => {
    const place = { ...target(50_000, 50_000), ageLimit };
    expect(pitchMeta(place)).toBe(`Outdoors · KSh 500 a head · ${words}`);
    expect(memberPitchMeta({ target: place } as unknown as Parameters<typeof memberPitchMeta>[0])).toBe(`Outdoors · KSh 500 a head · ${words}`);
  });
});
