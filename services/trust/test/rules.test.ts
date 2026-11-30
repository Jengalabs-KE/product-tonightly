import { describe, expect, it } from "vitest";
import {
  CRITERIA,
  checkCriteria,
  checkLocation,
  checkPatterns,
  criteriaSetFor,
  dueBy,
  isCustomTag,
  isHalfStep,
  isOpenAt,
  isTrustedTaster,
  normaliseCustomTag,
  noticeText,
  takeWeight,
  trustScore,
  weightConfigFrom,
  type NearbyTake,
  type PatternInput,
  type TrustSignals,
} from "../src";

describe("criteria by venue type", () => {
  it("picks the set from the category and subcategory", () => {
    expect(criteriaSetFor({ kind: "place", category: "food" })).toBe("restaurant");
    expect(criteriaSetFor({ kind: "place", category: "drinks" })).toBe("bar");
    expect(criteriaSetFor({ kind: "place", category: "nightlife", subcategory: "Club" })).toBe("bar");
    expect(criteriaSetFor({ kind: "place", category: "hospitality", subcategory: "Brunch" })).toBe("restaurant");
    expect(criteriaSetFor({ kind: "place", category: "hospitality", subcategory: "Rooftop lounge" })).toBe("bar");
    expect(criteriaSetFor({ kind: "place", category: "wellness" })).toBe("general");
    expect(criteriaSetFor({ kind: "event" })).toBe("event");
    expect(CRITERIA.restaurant).toEqual(["food", "service", "vibe", "value"]);
    expect(CRITERIA.bar).toEqual(["drinks", "service", "vibe", "value"]);
    expect(CRITERIA.event).toEqual(["performance", "crowd", "venue", "value"]);
  });

  it("accepts half steps from 1 to 5 and the set's keys plus authenticity", () => {
    expect([1, 1.5, 3, 4.5, 5].every(isHalfStep)).toBe(true);
    expect([0, 0.5, 5.5, 4.25, NaN, "4"].some(isHalfStep)).toBe(false);
    expect(checkCriteria("restaurant", { food: 4, service: 3.5, authenticity: 5 })).toEqual([]);
    expect(checkCriteria("restaurant", { drinks: 4 })[0]?.key).toBe("drinks");
    expect(checkCriteria("event", { crowd: 4.2 })[0]?.message).toMatch(/half steps/);
  });
});

describe("Take weight", () => {
  const old = { accountAgeDays: 400, trustScore: 0.5 };
  it("is 1x unverified, 2x location, 3x booking and receipt at default trust", () => {
    expect(takeWeight({ level: "v0", ...old })).toBe(1);
    expect(takeWeight({ level: "v1", ...old })).toBe(2);
    expect(takeWeight({ level: "v2", ...old })).toBe(3);
    expect(takeWeight({ level: "v3", ...old })).toBe(3);
  });
  it("weighs a new account little for 30 days", () => {
    expect(takeWeight({ level: "v2", accountAgeDays: 29, trustScore: 0.5 })).toBe(0.75);
    expect(takeWeight({ level: "v2", accountAgeDays: 30, trustScore: 0.5 })).toBe(3);
  });
  it("counts a low-trust author for nothing and a trusted one for more", () => {
    expect(takeWeight({ level: "v2", accountAgeDays: 400, trustScore: 0.19 })).toBe(0);
    expect(takeWeight({ level: "v0", accountAgeDays: 400, trustScore: 0.2 })).toBe(0.7);
    expect(takeWeight({ level: "v0", accountAgeDays: 400, trustScore: 1 })).toBe(1.5);
  });
  it("reads the config row over the defaults", () => {
    const cfg = weightConfigFrom({ unverified: 1, location: 2, booking: 4, new_account_days: 10 });
    expect(takeWeight({ level: "v2", accountAgeDays: 11, trustScore: 0.5 }, cfg)).toBe(4);
    expect(takeWeight({ level: "v2", accountAgeDays: 9, trustScore: 0.5 }, cfg)).toBe(1);
  });
});

describe("trust score v0", () => {
  const fresh: TrustSignals = {
    kind: "member", suspended: false, accountAgeDays: 0, takes: 0, verifiedTakes: 0, helpfulFrom: 0,
    upheldAgainst: 0, removedForFraud: 0, openPatternFlags: 0, reportsActioned: 0, reportsDismissed: 0,
  };
  it("starts a new member at 0.35 and a guest lower", () => {
    expect(trustScore(fresh).score).toBe(0.35);
    expect(trustScore({ ...fresh, kind: "guest" }).score).toBe(0.2);
  });
  it("rises with age, verified visits and helpful marks, up to the trusted line", () => {
    const good = { ...fresh, accountAgeDays: 200, takes: 20, verifiedTakes: 10, helpfulFrom: 25 };
    expect(trustScore(good).score).toBe(0.9);
    expect(isTrustedTaster(trustScore(good).score, 10)).toBe(true);
    expect(trustScore({ ...fresh, accountAgeDays: 90 }).score).toBeGreaterThan(trustScore(fresh).score);
  });
  it("falls with upheld reports, fraud removals and open flags; suspended is 0", () => {
    const good = { ...fresh, accountAgeDays: 200, takes: 20, verifiedTakes: 10, helpfulFrom: 25 };
    expect(trustScore({ ...good, upheldAgainst: 1 }).score).toBe(0.75);
    expect(trustScore({ ...good, removedForFraud: 1 }).score).toBe(0.65);
    expect(trustScore({ ...good, removedForFraud: 9 }).score).toBe(0.4);
    expect(trustScore({ ...fresh, removedForFraud: 2 }).score).toBe(0);
    expect(trustScore({ ...good, openPatternFlags: 1 }).score).toBe(0.8);
    expect(trustScore({ ...good, suspended: true }).score).toBe(0);
  });
  it("costs a little for many dismissed reports, and pays a little for good ones", () => {
    expect(trustScore({ ...fresh, reportsDismissed: 3 }).score).toBe(0.35);
    expect(trustScore({ ...fresh, reportsDismissed: 8 }).score).toBe(0.25);
    expect(trustScore({ ...fresh, reportsActioned: 5 }).score).toBe(0.4);
  });
});

describe("fake-review patterns v0", () => {
  const now = new Date("2027-02-05T18:00:00Z");
  const near = (i: number, over: Partial<NearbyTake> = {}): NearbyTake => ({
    takeId: `t${i}`, authorId: `a${i}`, createdAt: new Date(now.getTime() - i * 3_600_000), authorAgeDays: 400,
    deviceHash: `d${i}`, networkHash: `n${i}`, ...over,
  });
  const base: PatternInput = {
    takeId: "me", authorId: "me-a", targetId: "place", text: null, createdAt: now, authorAgeDays: 400,
    deviceHash: "dev", networkHash: "net", sameTarget: [], otherTexts: [],
  };
  it("finds nothing in a normal Take", () => {
    expect(checkPatterns({ ...base, sameTarget: [near(1), near(30)] })).toEqual([]);
  });
  it("flags a burst of new accounts on one place", () => {
    const t = [1, 2, 3, 4].map((i) => near(i, { authorAgeDays: i < 3 ? 2 : 400 }));
    const flags = checkPatterns({ ...base, authorAgeDays: 1, sameTarget: t });
    expect(flags.map((f) => f.code)).toEqual(["burst"]);
    // Five Takes from old accounts is a busy night, not a burst.
    expect(checkPatterns({ ...base, sameTarget: [1, 2, 3, 4].map((i) => near(i)) })).toEqual([]);
  });
  it("flags two accounts on one device, and three on one network", () => {
    expect(checkPatterns({ ...base, sameTarget: [near(1, { deviceHash: "dev" })] }).map((f) => f.code)).toEqual(["shared_device"]);
    expect(checkPatterns({ ...base, sameTarget: [near(1, { deviceHash: "dev", authorId: "me-a" })] })).toEqual([]);
    const net = [near(1, { networkHash: "net" }), near(2, { networkHash: "net" })];
    expect(checkPatterns({ ...base, sameTarget: net }).map((f) => f.code)).toEqual(["shared_network"]);
    expect(checkPatterns({ ...base, sameTarget: [near(1, { networkHash: "net" })] })).toEqual([]);
  });
  it("flags copied text and mentions of rewards", () => {
    const text = "Best ribs in Westlands, the sauce is smoky and sweet and the staff remember your name every time";
    const copy = checkPatterns({ ...base, text, otherTexts: [{ takeId: "x", authorId: "other", targetId: "elsewhere", text }] });
    expect(copy.map((f) => f.code)).toEqual(["duplicate_text"]);
    const own = checkPatterns({ ...base, text, otherTexts: [{ takeId: "x", authorId: "me-a", targetId: "other-place", text }] });
    expect(own[0]?.detail).toMatch(/another place/);
    const sameOwnPlace = checkPatterns({ ...base, text, otherTexts: [{ takeId: "x", authorId: "me-a", targetId: "place", text }] });
    expect(sameOwnPlace).toEqual([]);
    expect(checkPatterns({ ...base, text: "They paid us with free drinks in exchange for a review" }).map((f) => f.code)).toEqual(["incentive_mentioned"]);
  });
});

describe("custom tags", () => {
  it("cleans and slugs a typed tag", () => {
    expect(normaliseCustomTag("  best   mutura ")).toEqual({ slug: "best-mutura", label: "Best mutura" });
    expect(normaliseCustomTag("Café crème")).toEqual({ slug: "cafe-creme", label: "Café crème" });
    expect(normaliseCustomTag("Mama's & Kids")).toEqual({ slug: "mamas-and-kids", label: "Mama's & Kids" });
  });
  it("refuses short, long, odd and contact-like tags", () => {
    expect(normaliseCustomTag("a")).toEqual({ problem: "too_short" });
    expect(normaliseCustomTag("x".repeat(31))).toEqual({ problem: "too_long" });
    expect(normaliseCustomTag("<script>")).toEqual({ problem: "bad_characters" });
    expect(normaliseCustomTag("call 0712 345")).toEqual({ problem: "contact_details" });
    expect(isCustomTag(normaliseCustomTag("Rooftop"))).toBe(true);
  });
});

describe("location check", () => {
  const venue = { lat: -1.2648, lng: 36.8025 };
  const hours = { "4": ["18:00-02:00"] }; // Friday evening into Saturday
  const fri9pm = new Date("2027-02-05T18:00:00Z"); // 21:00 in Nairobi
  const sat1am = new Date("2027-02-05T22:00:00Z"); // 01:00 Saturday in Nairobi
  const sat3am = new Date("2027-02-06T00:00:00Z");
  it("reads opening hours in the city's time, across midnight", () => {
    expect(isOpenAt(hours, fri9pm, "Africa/Nairobi")).toBe(true);
    expect(isOpenAt(hours, sat1am, "Africa/Nairobi")).toBe(true);
    expect(isOpenAt(hours, sat3am, "Africa/Nairobi")).toBe(false);
    expect(isOpenAt(null, sat3am, "Africa/Nairobi")).toBeNull();
    expect(isOpenAt({ "0": ["bad"] }, sat3am, "Africa/Nairobi")).toBeNull();
  });
  it("passes near the venue while open, and fails far, closed or vague", () => {
    const at = { lat: -1.2652, lng: 36.8028 }; // about 55 m away
    expect(checkLocation({ phone: at, accuracyM: 20, venue, hours, at: fri9pm, timeZone: "Africa/Nairobi" })).toEqual({ passed: true, hoursKnown: true });
    expect(checkLocation({ phone: { lat: -1.28, lng: 36.82 }, accuracyM: 20, venue, hours, at: fri9pm, timeZone: "Africa/Nairobi" })).toEqual({ passed: false, why: "too_far" });
    expect(checkLocation({ phone: at, accuracyM: 20, venue, hours, at: sat3am, timeZone: "Africa/Nairobi" })).toEqual({ passed: false, why: "closed" });
    expect(checkLocation({ phone: at, accuracyM: 500, venue, hours, at: fri9pm, timeZone: "Africa/Nairobi" })).toEqual({ passed: false, why: "inaccurate" });
    expect(checkLocation({ phone: at, accuracyM: 20, venue, hours: null, at: sat3am, timeZone: "Africa/Nairobi" })).toEqual({ passed: true, hoursKnown: false });
  });
});

describe("moderation timings and notices", () => {
  it("sets the due time by category", () => {
    const t = new Date("2027-01-01T00:00:00Z");
    expect(dueBy("harm", t).toISOString()).toBe("2027-01-02T00:00:00.000Z");
    expect(dueBy("fraud", t).toISOString()).toBe("2027-01-04T00:00:00.000Z");
    expect(dueBy("dispute", t).toISOString()).toBe("2027-01-08T00:00:00.000Z");
  });
  it("tells the author why and offers one appeal, never naming the reporter", () => {
    expect(noticeText("takes", "remove", "fraud")).toMatch(/removed your Take.*fake or paid for.*appeal once/);
    expect(noticeText("takes", "hide", "harm", true)).toMatch(/phone number/);
  });
});
