import { describe, expect, it } from "vitest";
import { FIXTURE_CARDS, FIXTURE_REPLY } from "../fixture";
import { EMPTY_SENTENCE, GROUP_LEFT_OUT_LINE, SHARED_LIMIT, leftOutLine, leftOutWords, nameMatcher, sharedCard, sharedIdeas, type PlanIdeasReply, type RawIdeaCard } from "../shared";

/** The reason codes the spec marks personal, a code it does not know, and one with no code at all. */
const PERSONAL = [
  { code: "taste.matches", text: "Matches your love of rooftops" },
  { code: "taste.saved_similar", text: "Like places you saved" },
  { code: "taste.follows", text: "From a place you follow" },
  { code: "taste.been_before", text: "You've been here before" },
  { code: "friends.going", text: "Two friends are going" },
  { code: "friends.saved", text: "A friend saved it" },
  { code: "distance.minutes", text: "12 minutes from you" },
  { code: "diet.fits", text: "Fits Wanjiru's diet" },
  { code: "limit.allergy", text: "Nut-free for Otieno" },
  { text: "No code on this one" },
];
const PUBLIC = [
  { code: "time.open_till", text: "Open till 23:00" },
  { code: "group.fits", text: "Takes groups of 6" },
  { code: "price.under_budget", text: "Under KES 2,000 a head" },
];
const NAMES = ["Wanjiru", "Otieno", "Amani"];

const card = (over: Partial<RawIdeaCard> = {}): RawIdeaCard => ({ ...FIXTURE_CARDS[0]!, ...over });
const flat = (v: unknown) => JSON.stringify(v);

describe("sharedCard: shared reasons only", () => {
  it("keeps the public reasons and drops every personal, unknown and code-less one", () => {
    const c = sharedCard(card({ reasons: [...PERSONAL, ...PUBLIC] }), NAMES)!;
    expect(c.reasons.map((r) => r.code)).toEqual(["time.open_till", "group.fits"]);
    for (const p of PERSONAL) expect(flat(c)).not.toContain(p.text);
  });

  it("never draws more than 2 reasons", () => {
    expect(sharedCard(card({ reasons: PUBLIC }), NAMES)!.reasons).toHaveLength(2);
  });

  it("drops a sensitive reason even when its code is public", () => {
    const c = sharedCard(card({ reasons: [{ code: "group.fits", text: "Takes groups of 6", sensitive: true }, { code: "time.open_till", text: "Open till 23:00" }] }), NAMES)!;
    expect(c.reasons.map((r) => r.text)).toEqual(["Open till 23:00"]);
  });

  it("drops a public-coded reason that names a member, a diet, an allergy, an age limit or 'you'", () => {
    const bad = [
      "Takes groups of 6, and Wanjiru can eat there",
      "Great for a vegan diet",
      "Nut-free kitchen",
      "No halal options",
      "Gluten free menu",
      "Over 18 only",
      "Near you",
      "Your kind of place",
    ].map((text) => ({ code: "group.fits", text }));
    const c = sharedCard(card({ reasons: [...bad, { code: "time.open_till", text: "Open till 23:00" }] }), NAMES)!;
    expect(c.reasons.map((r) => r.text)).toEqual(["Open till 23:00"]);
  });

  it("matches names as whole words, any case, not inside other words", () => {
    const has = nameMatcher(["Ann", "Wanjiru"]);
    expect(has("Table for wanjiru")).toBe(true);
    expect(has("WANJIRU's pick")).toBe(true);
    expect(has("Annex bar")).toBe(false);
    expect(has("Planning night")).toBe(false);
    expect(nameMatcher([])("anything")).toBe(false);
    expect(nameMatcher(["A"])("A bar")).toBe(false);
  });

  it("draws a rating from a source and never the face line", () => {
    expect(sharedCard(card({ social: { rating: 4.5, source: "Plansy visits", count: 38 } }), NAMES)!.social).toEqual({ rating: 4.5, source: "Plansy visits", count: 38 });
    const faces = sharedCard(card({ social: { people: [{ name: "Wanjiru" }], text: "Wanjiru went", personal: false } }), NAMES)!;
    expect(faces.social).toBeUndefined();
    expect(flat(faces)).not.toContain("Wanjiru");
    expect(sharedCard(card({ social: { rating: 9, source: "x", count: 1 } }), NAMES)!.social).toBeUndefined();
    expect(sharedCard(card({ social: { rating: 4, source: " ", count: 1 } }), NAMES)!.social).toBeUndefined();
  });

  it("drops a card whose title or meta line names a member or a limit", () => {
    expect(sharedCard(card({ title: "Wanjiru's birthday spot" }), NAMES)).toBeNull();
    expect(sharedCard(card({ area: "Halal quarter" }), NAMES)).toBeNull();
    expect(sharedCard(card({ price: "Under 18s free" }), NAMES)).toBeNull();
  });

  it("drops a card with no title, no id or an unknown kind", () => {
    expect(sharedCard(card({ title: "  " }))).toBeNull();
    expect(sharedCard(card({ id: "" }))).toBeNull();
    expect(sharedCard(card({ kind: "party" }))).toBeNull();
    expect(sharedCard(null as unknown as RawIdeaCard)).toBeNull();
  });

  it("a warning wins over buzz, and a flag with no words still hides buzz", () => {
    const sold = sharedCard(card({ flags: ["Sold out"], buzz: "Busy right now" }))!;
    expect(sold.warning).toBe("sold-out");
    expect(sold.buzz).toBeNull();
    const odd = sharedCard(card({ flags: ["Expected in February, date not confirmed"], buzz: "Busy right now" }))!;
    expect(odd.buzz).toBeNull();
    expect(odd.unconfirmed).toBe(true);
    expect(sharedCard(card({ flags: [], buzz: "Busy right now" }))!.buzz).toEqual({ pill: "Busy right now", spoken: "Busy right now" });
  });

  it("maps trust and kind, and only a web photo address is kept", () => {
    expect(sharedCard(card({ trust: "Verified" }))!.verified).toBe(true);
    expect(sharedCard(card({ trust: "Unconfirmed" }))!.unconfirmed).toBe(true);
    expect(sharedCard(card({ kind: "activity" }))!.kind).toBe("thing");
    expect(sharedCard(card({ photo: "javascript:alert(1)" }))!.photo).toBeNull();
    expect(sharedCard(card({ photo: "https://img.example/x.jpg" }))!.photo).toBe("https://img.example/x.jpg");
  });
});

describe("sharedIdeas: the list a crew or plan screen may draw", () => {
  it("shows at most 3 cards, in the reply's order, without repeats", () => {
    const four = sharedIdeas(FIXTURE_REPLY, { memberNames: NAMES });
    expect(four.cards.map((c) => c.id)).toEqual(["fx-lantern-house", "fx-jazz-garden", "fx-sunset-walk"]);
    expect(four.cards).toHaveLength(SHARED_LIMIT);
    const dup = sharedIdeas({ cards: [FIXTURE_CARDS[0]!, FIXTURE_CARDS[0]!, FIXTURE_CARDS[1]!] }, { memberNames: NAMES });
    expect(dup.cards.map((c) => c.id)).toEqual(["fx-lantern-house", "fx-jazz-garden"]);
    // A caller cannot ask for more than 3.
    expect(sharedIdeas(FIXTURE_REPLY, { limit: 10 }).cards).toHaveLength(SHARED_LIMIT);
  });

  it("skips a card that cannot be drawn and fills from the next", () => {
    const r = sharedIdeas({ cards: [card({ title: "" }), ...FIXTURE_CARDS] }, { memberNames: NAMES });
    expect(r.cards.map((c) => c.id)).toEqual(["fx-lantern-house", "fx-jazz-garden", "fx-sunset-walk"]);
  });

  it("never reads `leftOut` or `personalised`: a hostile reply gives the same list", () => {
    const clean = sharedIdeas(FIXTURE_REPLY, { memberNames: NAMES });
    const hostile: PlanIdeasReply = { ...FIXTURE_REPLY, personalised: true, leftOut: { diet: 2, age: 1, "Wanjiru's allergy": 3 } };
    const out = sharedIdeas(hostile, { memberNames: NAMES, leftOutOn: true });
    expect(out).toEqual(clean);
    expect(out.leftOutLine).toBeNull();
    expect(flat(out)).not.toMatch(/diet|age|allergy|Wanjiru|left out/i);
  });

  it("a whole hostile reply puts no personal code, no member name and no limit word on the screen", () => {
    const reply: PlanIdeasReply = {
      window: { label: "Tonight, Sat 5 Dec, 17:00 to 05:00" },
      personalised: true,
      leftOut: { diet: 4 },
      cards: [0, 1, 2, 3].map((i) => card({
        id: `h${i}`,
        title: `Venue ${i}`,
        reasons: [...PERSONAL, ...PUBLIC],
        social: { people: [{ name: "Wanjiru" }], text: "Wanjiru and Otieno went" },
      })),
    };
    const out = flat(sharedIdeas(reply, { memberNames: NAMES }));
    for (const p of PERSONAL) {
      if (p.code) expect(out).not.toContain(p.code);
      expect(out).not.toContain(p.text);
    }
    for (const n of NAMES) expect(out).not.toContain(n);
    expect(out).not.toMatch(/allerg|diet|halal|vegan|nut-free|gluten/i);
  });

  it("handles an empty, missing or odd reply without throwing, with a sentence to show", () => {
    for (const bad of [null, undefined, {}, { cards: null }, { cards: [null, 3, "x"] }] as unknown as PlanIdeasReply[]) {
      const r = sharedIdeas(bad);
      expect(r.cards).toEqual([]);
      expect(r.emptySentence).toBe(EMPTY_SENTENCE);
      expect(r.leftOutLine).toBeNull();
    }
    expect(sharedIdeas({ cards: [], empty: { sentence: "Nothing fits tonight. Try tomorrow." } }).emptySentence).toBe("Nothing fits tonight. Try tomorrow.");
    // An empty sentence that names a member or a limit is replaced.
    expect(sharedIdeas({ cards: [], empty: { sentence: "Nothing for Wanjiru's diet" } }, { memberNames: NAMES }).emptySentence).toBe(EMPTY_SENTENCE);
  });

  it("carries the window label", () => {
    expect(sharedIdeas(FIXTURE_REPLY).windowLabel).toBe("Tonight, Sat 5 Dec, 17:00 to 05:00");
    expect(sharedIdeas({ cards: [] }).windowLabel).toBeNull();
  });
});

describe("the left-out line for the group's settings", () => {
  it("is switched OFF: the spec says a plan screen shows no left-out line", () => {
    expect(GROUP_LEFT_OUT_LINE).toBe(false);
    expect(leftOutLine(4)).toBeNull();
    expect(sharedIdeas({ ...FIXTURE_REPLY, leftOutForGroup: 4 }).leftOutLine).toBeNull();
  });

  it("with the switch on it says the neutral words and nothing else", () => {
    expect(leftOutWords(4)).toBe("4 left out for the group's settings");
    expect(leftOutLine(4, true)).toBe("4 left out for the group's settings");
    expect(leftOutLine(1, true)).toBe("1 left out for the group's settings");
    expect(sharedIdeas({ ...FIXTURE_REPLY, leftOutForGroup: 4 }, { leftOutOn: true }).leftOutLine).toBe("4 left out for the group's settings");
  });

  it("with the switch on it still reads one whole number only, never the per-reason record", () => {
    for (const bad of [0, -2, 2.5, NaN, "4", null, undefined, { diet: 4 }, [4]]) expect(leftOutLine(bad, true)).toBeNull();
    expect(sharedIdeas({ ...FIXTURE_REPLY, leftOut: { diet: 4 } }, { leftOutOn: true }).leftOutLine).toBeNull();
  });

  it("is not drawn when there are no cards", () => {
    expect(sharedIdeas({ cards: [], leftOutForGroup: 4 }, { leftOutOn: true }).leftOutLine).toBeNull();
  });
});
