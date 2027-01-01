/**
 * B45 and B37r on the consumer web:
 * - no consumer page (plans and night aside, they belong to other parts) imports fixtures or a mock;
 * - every page that shows data reads it from the API (the typed client, or the Takes and privacy routes);
 * - the hand-made readers for the Takes and privacy routes accept the API's shapes and refuse others.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isDeletionStatus } from "../../me/privacy/_parts/rights-api";
import { byline, checkedText, excerptsTitle, httpsOnly, outsideDetail, outsideValue, average, ratingsLink, stars, takesCount, tapReaction, toDishes, toRatings, toTake } from "../takes";

const CONSUMER = resolve(import.meta.dirname, "../..");
const OWNED_ELSEWHERE = ["plans", "night"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return OWNED_ELSEWHERE.includes(relative(CONSUMER, p)) ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !n.endsWith(".test.ts") && !n.startsWith("vitest.config") ? [p] : [];
  });
}

/** Every import of a file, followed through the app's own modules under app/(consumer) and src/consumer. */
function importsOf(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  const text = readFileSync(file, "utf8");
  const specs = [...text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
  const out = [...specs];
  for (const s of specs) {
    const base = s.startsWith("@/") ? resolve(CONSUMER, "../..", s.slice(2)) : s.startsWith(".") ? resolve(file, "..", s) : null;
    if (!base) continue;
    for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx", ""]) {
      try {
        if (statSync(base + ext).isFile()) {
          out.push(...importsOf(base + ext, seen));
          break;
        }
      } catch {
        // try the next ending
      }
    }
  }
  return out;
}

describe("consumer pages use real routes", () => {
  const pages = files(CONSUMER);

  it("finds the pages", () => {
    const names = pages.map((p) => relative(CONSUMER, p));
    expect(names).toContain("page.tsx");
    expect(names).toContain(join("me", "privacy", "page.tsx"));
    expect(names.some((n) => n.startsWith("plans") || n.startsWith("night"))).toBe(false);
  });

  it.each(files(CONSUMER).map((p) => [relative(CONSUMER, p), p]))("%s imports no fixtures or mocks, directly or through its imports", (_name, p) => {
    const bad = importsOf(p).filter((s) => /fixtures|_mock|\bmock\b|-mock|party-mock/i.test(s));
    expect(bad).toEqual([]);
  });

  it("each data page reads from the API", () => {
    const dataPages = ["page.tsx", "explore/places-explore.tsx", "events/page.tsx", "sitemap.ts",
      "places/[placeId]/[[...slug]]/page.tsx", "events/[eventId]/[[...slug]]/page.tsx",
      "cards/place/[placeId]/route.tsx", "cards/event/[eventId]/route.tsx"];
    for (const p of dataPages) {
      const text = readFileSync(join(CONSUMER, p), "utf8");
      expect({ p, api: /serverApi\(/i.test(text) }).toEqual({ p, api: true });
    }
    // /explore shows that place search unless the v3 or fixtures setting is on (lib/config.ts, off by default).
    const explore = readFileSync(join(CONSUMER, "explore/page.tsx"), "utf8");
    expect(explore).toMatch(/if \(source === null\) return PlacesExplore\(/);
    // Ask has its own caller: the API's streaming POST /ask (src/consumer/lib/ask.ts), from the browser.
    expect(readFileSync(join(CONSUMER, "ask/page.tsx"), "utf8")).toMatch(/<AskHeld\s+linked=\{linked\}/);
    expect(readFileSync(join(CONSUMER, "ask/AskHeld.tsx"), "utf8")).toMatch(/<AskAnswer key=\{question\.id\} text=\{question\.text\} /);
    expect(readFileSync(join(CONSUMER, "ask/AskAnswer.tsx"), "utf8")).toMatch(/askTilly\(text, \{ baseUrl: API_URL,/);
    const place = readFileSync(join(CONSUMER, "places/[placeId]/[[...slug]]/page.tsx"), "utf8");
    expect(place).toMatch(/placeTakes\(place\.id, viewer\)/);
    expect(place).toMatch(/placeRatings\(place\.id, viewer\)/);
    expect(place).not.toMatch(/No takes from friends yet/);
    const privacy = readFileSync(join(CONSUMER, "me/privacy/_parts/PrivacyScreen.tsx"), "utf8");
    expect(privacy).toMatch(/<DataRights parties=\{parties\} \/>/);
    expect(privacy).not.toMatch(/arrive here before the public launch/);
  });
});

describe("Takes readers", () => {
  const take = {
    id: "0b9a4c1e-1111-4a4a-8a8a-000000000001", target: { kind: "place", placeId: "0b9a4c1e-1111-4a4a-8a8a-000000000002" },
    author: { id: "0b9a4c1e-1111-4a4a-8a8a-000000000003", handle: "made_up", firstName: "Asha", photoPath: null },
    formerUser: false, mine: false, overall: 4.5, criteria: {}, text: "Great nyama choma.", language: "en", tags: ["good-for-groups"],
    customTags: [], photos: [], verification: { level: "v2", badge: null }, isSafetyReport: false, status: "live",
    commentsOff: false, commentCount: 0, reactions: { counts: {}, mine: [] }, reply: null,
    createdAt: "2026-12-01T18:00:00.000Z", editedAt: null,
  };

  it("reads a Take and names its author the way others see it", () => {
    const t = toTake(take)!;
    expect(t).toMatchObject({ id: take.id, overall: 4.5, text: "Great nyama choma.", verification: { level: "v2", badge: null } });
    expect(byline(t)).toBe("Asha");
    expect(byline(toTake({ ...take, author: null, formerUser: true })!)).toBe("Former user");
    expect(byline(toTake({ ...take, author: { ...take.author, firstName: null } })!)).toBe("@made_up");
  });

  it("T31: reads a Take's dishes and reaction counts, dropping anything odd", () => {
    const t = toTake({ ...take, dishes: ["Mbuzi choma", 7, "Chips masala", "Dawa", "Extra"], reactions: { counts: { yummy: 3, helpful: -1, found_it: "2" }, mine: [] } })!;
    expect(t.dishes).toEqual(["Mbuzi choma", "Chips masala", "Dawa"]);
    expect(t.reactions).toEqual({ yummy: 3 });
    expect(toTake(take)!.dishes).toEqual([]);
  });

  it("T31: a quick reaction toggles on and off and never goes below zero", () => {
    const on = tapReaction({ yummy: 2 }, [], "yummy");
    expect(on).toEqual({ counts: { yummy: 3 }, mine: ["yummy"], on: true });
    const off = tapReaction(on.counts, on.mine, "yummy");
    expect(off).toEqual({ counts: { yummy: 2 }, mine: [], on: false });
    expect(tapReaction({}, ["helpful"], "helpful").counts.helpful).toBe(0);
  });

  it("T31: reads Popular here and words the count", () => {
    expect(toDishes({ dishes: [{ name: " Mbuzi choma ", takes: 4 }, { name: "", takes: 2 }, { name: "Dawa", takes: 0 }, { name: "Chips", takes: "3" }] })).toEqual([{ name: "Mbuzi choma", takes: 4 }]);
    expect(toDishes(null)).toEqual([]);
    expect(takesCount(1)).toBe("1 Take");
    expect(takesCount(22)).toBe("22 Takes");
  });

  it("refuses a broken Take", () => {
    expect(toTake(null)).toBeNull();
    expect(toTake({ ...take, overall: "4" })).toBeNull();
    expect(toTake({ ...take, id: 7 })).toBeNull();
  });

  it("reads ratings, with or without a Friends row", () => {
    const r = toRatings({ placeId: take.target.placeId, tonightly: { state: "rated", label: "4.2", rating: 4.2, count: 12, verifiedShare: 0.5, byLevel: {}, spread: {}, criteria: [] }, friends: null, removedForRules: null, howRatingsWork: "x" })!;
    expect(r.tonightly).toEqual({ state: "rated", label: "4.2", rating: 4.2, count: 12 });
    expect(r.friends).toBeNull();
    expect(toRatings({ tonightly: { state: "odd" } })).toBeNull();
    expect(stars(4.24)).toBe("4.0");
    expect(stars(4.26)).toBe("4.5");
    expect(average(4.26)).toBe("4.3"); // U34
  });
});

describe("outside rating on the place page (plan/19 row 2.7)", () => {
  const base = { tonightly: { state: "rated", label: "4.2", rating: 4.2, count: 12 }, friends: { rating: 4, count: 2 }, removedForRules: null, howRatingsWork: "x" };
  const outside = {
    source: "fixture-vendor", label: "Google", via: "third-party data", rating: 4.4, count: 1210, checkedOn: "2026-11-12",
    moreUrl: "https://www.google.com/maps/search/?api=1&query=P&query_place_id=ChIJabcdefghijklmnop",
    excerpts: [{ author: "A Google Maps reviewer", text: "Lovely terrace.", rating: 5, date: "2026-11-07" }],
  };
  const reviewsLink = { text: "Read reviews on Google Maps", url: "https://www.google.com/maps/search/?api=1&query=P&query_place_id=ChIJabcdefghijklmnop", source: "Google Maps" };

  it("still reads an older answer without the new fields: no outside row, no link", () => {
    const r = toRatings(base)!;
    expect(r.outside).toBeNull();
    expect(r.reviewsLink).toBeNull();
    expect(ratingsLink(r)).toBeNull();
    expect(r.tonightly.rating).toBe(4.2);
  });

  it("shows the outside row with its source, number, count, via and checked date, and its own link", () => {
    const r = toRatings({ ...base, outside, reviewsLink })!;
    expect(r.outside).toMatchObject({ label: "Google", rating: 4.4, count: 1210 });
    expect(outsideValue(r.outside!)).toBe("4.4 from 1,210 ratings");
    // The words carry the year once the day is in another year than the check, so the clock is held.
    try {
      vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
      expect(outsideDetail(r.outside!)).toBe("via third-party data, checked 12 Nov");
      vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
      expect(outsideDetail(r.outside!)).toBe("via third-party data, checked 12 Nov 2026");
    } finally {
      vi.useRealTimers();
    }
    expect(ratingsLink(r)).toEqual({ text: "See on Google", url: outside.moreUrl });
    // Never averaged: each row keeps its own number.
    expect(r.tonightly.rating).toBe(4.2);
    expect(r.friends).toEqual({ rating: 4, count: 2 });
  });

  it("credits excerpts with the fixed line and the source, and keeps no other field", () => {
    const r = toRatings({ ...base, outside: { ...outside, excerpts: [{ ...outside.excerpts[0], name: "Jane Example", profileUrl: "https://x.test" }] } })!;
    expect(r.outside!.excerpts).toEqual([{ author: "A Google Maps reviewer", text: "Lovely terrace.", rating: 5, date: "2026-11-07" }]);
    expect(excerptsTitle(r.outside!)).toBe("From Google");
    expect(checkedText(r.outside!.excerpts[0]!.date, new Date("2026-12-01T00:00:00Z"))).toBe("7 Nov");
    expect(checkedText(r.outside!.excerpts[0]!.date, new Date("2027-12-01T00:00:00Z"))).toBe("7 Nov 2026"); // U55
    const many = toRatings({ ...base, outside: { ...outside, excerpts: Array.from({ length: 7 }, () => outside.excerpts[0]) } })!;
    expect(many.outside!.excerpts).toHaveLength(5);
  });

  it("shows Read reviews on Google Maps when there is no outside row", () => {
    const r = toRatings({ ...base, outside: null, reviewsLink })!;
    expect(ratingsLink(r)).toEqual({ text: "Read reviews on Google Maps", url: reviewsLink.url });
  });

  it("drops non-https links and a malformed outside item", () => {
    expect(toRatings({ ...base, reviewsLink: { ...reviewsLink, url: "javascript:alert(1)" } })!.reviewsLink).toBeNull();
    expect(toRatings({ ...base, outside: { ...outside, moreUrl: "http://example.com" } })!.outside!.moreUrl).toBeNull();
    expect(toRatings({ ...base, outside: { ...outside, rating: "4.4" } })!.outside).toBeNull();
    expect(toRatings({ ...base, outside: { ...outside, label: "" } })!.outside).toBeNull();
    expect(httpsOnly("https://example.com/a")).toBe("https://example.com/a");
  });

  it("an outside row with no link and no count still reads", () => {
    const r = toRatings({ ...base, outside: { ...outside, moreUrl: null, count: null, via: null, checkedOn: null }, reviewsLink })!;
    expect(outsideValue(r.outside!)).toBe("4.4");
    expect(outsideDetail(r.outside!)).toBe("");
    expect(ratingsLink(r)).toBeNull();
  });
});

describe("privacy route readers", () => {
  it("accepts the deletion status the API sends and nothing else", () => {
    expect(isDeletionStatus({ scheduled: false, deleteAt: null, keepTakes: false, dueBy: null })).toBe(true);
    expect(isDeletionStatus({ scheduled: true, deleteAt: "2026-12-09T10:00:00.000Z", keepTakes: true, dueBy: "2026-12-10" })).toBe(true);
    expect(isDeletionStatus({ scheduled: "yes" })).toBe(false);
    expect(isDeletionStatus(null)).toBe(false);
  });
});
