import { describe, expect, it } from "vitest";
import { pitchMeta, pitchReasons } from "../logic/huddle";
import type { Pitch } from "../logic/types";

// Money is written with a no-break space.
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const pitch = (min: number | null, max?: number | null) =>
  ({ target: { category: "outdoors", priceBand: null, pricePerHeadMinor: min, ...(max === undefined ? {} : { priceMaxMinor: max }), currency: "KES" } }) as unknown as Pitch;

describe("a pitched thing to do's price", () => {
  it.each([
    [0, 0, "Outdoors · Free"],
    [50_000, 50_000, "Outdoors · KSh 500 a head"],
    [50_000, 150_000, "Outdoors · From KSh 500 a head"],
    [50_000, null, "Outdoors · From KSh 500 a head"],
    [0, 150_000, "Outdoors · Up to KSh 1,500 a head"],
    [null, 150_000, "Outdoors · Up to KSh 1,500 a head"],
    [null, null, "Outdoors"],
    [0, null, "Outdoors"],
  ])("%s to %s reads %s", (min, max, line) => expect(plain(pitchMeta(pitch(min, max)))).toBe(line));
  it("an event says its day and time first (U18)", () => {
    const p = { flags: [], target: { category: "music", priceBand: null, pricePerHeadMinor: null, currency: "KES", startsAt: "2026-12-04T17:00:00Z" } } as unknown as Pitch;
    expect(pitchMeta(p)).toMatch(/^Fri 4 Dec, 8(:00)? ?pm · Music/);
  });
  it.each([["cancelled", "Cancelled"], ["postponed", "Postponed"], ["sold_out", "Sold out"]])("an event that is %s says so before anything else (U2)", (eventStatus, word) => {
    const p = { reason: "Close to everyone", note: null, flags: [word], target: { category: "music", eventStatus } } as unknown as Pitch;
    expect(pitchReasons(p).map((r) => r.text)).toEqual([word, "Close to everyone"]);
  });
  it("an 18+ or 21+ place says to bring ID", () => {
    const at = (ageLimit: number) => ({ target: { category: "drinks", priceBand: null, pricePerHeadMinor: null, currency: "KES", ageLimit } }) as unknown as Pitch;
    expect([pitchMeta(at(18)), pitchMeta(at(21))]).toEqual(["Drinks · 18+, bring ID", "Drinks · 21+, bring ID"]);
  });
  it("a place's price is an estimate, with its check date; an event's is from (U38)", () => {
    expect(plain(pitchMeta(pitch(240_000)))).toBe("Outdoors · about KSh 2,400 a head");
    const checked = (checkedAt: string | null) => ({ target: { ...pitch(240_000).target, checkedAt } }) as unknown as Pitch;
    expect(plain(pitchMeta(checked(null)))).toBe("Outdoors · about KSh 2,400 a head · not checked yet");
    expect(plain(pitchMeta(checked(`${new Date().getFullYear()}-01-05T09:00:00Z`)))).toBe("Outdoors · about KSh 2,400 a head · checked 5 Jan");
    const gig = (min: number) => ({ flags: [], target: { category: "music", priceBand: null, pricePerHeadMinor: min, currency: "KES", startsAt: "2026-12-04T17:00:00Z" } }) as unknown as Pitch;
    expect(plain(pitchMeta(gig(80_000), true))).toBe("Music · from KSh 800");
    expect(plain(pitchMeta(gig(0), true))).toBe("Music · Free");
  });
});
