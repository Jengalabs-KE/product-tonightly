import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCollectionCall } from "../../src/collections/run.ts";
import { canRunCollection, canUseCollections, collectionActions } from "../../src/collections/contract.ts";
import { NEVER_CHECK_BY_TEXT, parseCollections, sameRules } from "../../src/collections/defs.ts";
import { manualRules, neverProblem, readiness, venueProblems, type VenueFacts } from "../../src/collections/rules.ts";
import { TomlError, parseTomlTables } from "../../src/collections/toml.ts";
import { TOML } from "./harness.ts";

const NOW = new Date("2026-12-02T09:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const NAIROBI = "11111111-1111-4111-8111-111111111111";

function venue(over: Partial<VenueFacts> = {}): VenueFacts {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Fixture Kitchen",
    listing_status: "live",
    status: "open",
    last_verified: daysAgo(1),
    city_id: NAIROBI,
    category: "food",
    subcategory: null,
    booking_method: "whatsapp",
    age_limit: null,
    ...over,
  };
}

describe("collections.toml reader", () => {
  it("reads the 12 collections of the real file, whole", () => {
    const defs = parseCollections(readFileSync(TOML, "utf8"));
    expect(defs).toHaveLength(12);
    expect(new Set(defs.map((d) => d.slug)).size).toBe(12);
    const big = defs.find((d) => d.slug === "big-table")!;
    expect(big).toMatchObject({ title: "Tables for 8 or more", kind: "places", min_items: 12, max_items: 20, recheck_days: 30 });
    expect(big.must).toHaveLength(2);
    expect(big.never).toEqual([{ text: "walk-in only", check: "walk_in_only" }]);
    for (const d of defs) {
      expect(d.title.length).toBeLessThanOrEqual(80);
      expect(d.max_items).toBeGreaterThanOrEqual(d.min_items);
    }
    expect(defs.filter((d) => d.kind === "events").map((d) => d.slug)).toEqual(["live-music-week", "big-events-2027"]);
  });

  it("every never rule the screen reads by machine is worded exactly as in the file", () => {
    const texts = new Set(parseCollections(readFileSync(TOML, "utf8")).flatMap((d) => d.never.map((n) => n.text)));
    for (const text of Object.keys(NEVER_CHECK_BY_TEXT)) expect(texts.has(text), `"${text}" is not in collections.toml`).toBe(true);
  });

  it("refuses what it cannot read instead of loading half a rule", () => {
    expect(() => parseTomlTables('[[collection]]\nid = "a"\nmust = ["x", ]\nbad line', "collection")).toThrow(TomlError);
    expect(() => parseTomlTables('[other]\nx = 1', "collection")).toThrow(/only \[\[collection\]\]/);
    expect(() => parseTomlTables('[[collection]]\nid = "a"\nid = "b"', "collection")).toThrow(/set twice/);
    expect(() => parseTomlTables('[[collection]]\nid = "open', "collection")).toThrow(/not closed/);
    expect(() => parseTomlTables('[[collection]]\nn = 1.5', "collection")).toThrow(/cannot read the value/);
  });

  it("handles quotes, commas, brackets and # inside strings, and comments after values", () => {
    const [t] = parseTomlTables('[[collection]]\nid = "a#b" # comment\nlist = ["x, y", "say \\"hi\\"", "[z]"]\nn = 12 # twelve', "collection");
    expect(t).toEqual({ id: "a#b", list: ["x, y", 'say "hi"', "[z]"], n: 12 });
  });

  it("refuses a duplicate id or a maximum below the minimum", () => {
    const one = (extra: string) =>
      `[[collection]]\nid = "a"\ntitle = "T"\noccasion = "o"\nkind = "places"\nmin_items = 5\nmax_items = ${extra}\nrecheck_days = 7\nmust = []\nnever = []\n`;
    expect(() => parseCollections(one("9") + one("9"))).toThrow(/twice/);
    expect(() => parseCollections(one("3"))).toThrow(/maximum below its minimum/);
    expect(parseCollections(one("9"))).toHaveLength(1);
  });

  it("tells when the file has moved on from the loaded rules", () => {
    const [a] = parseCollections(readFileSync(TOML, "utf8"));
    expect(sameRules(a!, { ...a! })).toBe(true);
    expect(sameRules(a!, { ...a!, recheck_days: a!.recheck_days + 1 })).toBe(false);
  });
});

describe("venue checks (the screen's preview of what the database enforces)", () => {
  const def = { recheck_days: 14, never: [{ text: "walk-in only", check: "walk_in_only" as const }] };

  it("a checked, open, live venue passes", () => {
    expect(venueProblems(def, venue(), NAIROBI, NOW)).toEqual([]);
  });

  it("no check, or a check older than the re-check days, is refused with the reason", () => {
    expect(venueProblems(def, venue({ last_verified: null }), NAIROBI, NOW)).toEqual(["no person has checked it yet"]);
    expect(venueProblems(def, venue({ last_verified: daysAgo(20) }), NAIROBI, NOW)).toEqual([
      "its last check was 20 days ago, and this collection needs a check within 14 days",
    ]);
    expect(venueProblems(def, venue({ last_verified: daysAgo(13) }), NAIROBI, NOW)).toEqual([]);
    expect(venueProblems({ ...def, recheck_days: 30 }, venue({ last_verified: daysAgo(20) }), NAIROBI, NOW)).toEqual([]);
  });

  it("a 'never' rule it can read is refused with the rule's own words", () => {
    expect(venueProblems(def, venue({ booking_method: "walk_in" }), NAIROBI, NOW)).toEqual(['it breaks a "never" rule (walk-in only): it is walk-in only']);
  });

  it("reads each machine check from the venue's fields", () => {
    expect(neverProblem("adults_only", venue({ age_limit: 18 }))).toBe("it is 18+");
    expect(neverProblem("adults_only", venue({ age_limit: 0 }))).toBeNull();
    expect(neverProblem("adults_only", venue({ age_limit: null }))).toBeNull();
    expect(neverProblem("alcohol_main", venue({ category: "drinks" }))).toBe("its main business is alcohol");
    expect(neverProblem("alcohol_main", venue({ category: "food" }))).toBeNull();
    expect(neverProblem("club", venue({ category: "nightlife", subcategory: "clubs" }))).toBe("it is a club");
    expect(neverProblem("club", venue({ category: "nightlife", subcategory: "live-music" }))).toBeNull();
    expect(neverProblem(null, venue())).toBeNull();
  });

  it("hidden, closed and other-city venues are refused", () => {
    const p = venueProblems(def, venue({ listing_status: "hidden", status: "closed_temporarily", city_id: "33333333-3333-4333-8333-333333333333" }), NAIROBI, NOW);
    expect(p).toEqual(["its listing is hidden", "it is closed temporarily", "it is in another city than this collection"]);
  });
});

describe("rules a person confirms", () => {
  it("lists every must and each never no field can show, with stable keys", () => {
    const defs = parseCollections(readFileSync(TOML, "utf8"));
    const fri = manualRules(defs.find((d) => d.slug === "friday-westlands")!);
    expect(fri.map((r) => r.key)).toEqual(["must:0", "must:1", "must:2", "never:0"]);
    const big = manualRules(defs.find((d) => d.slug === "big-table")!);
    expect(big.map((r) => r.key)).toEqual(["must:0", "must:1"]); // its only never is read from the venue
    const fam = manualRules(defs.find((d) => d.slug === "family-saturday")!);
    expect(fam.some((r) => r.kind === "never")).toBe(false);
  });
});

describe("readiness of a collection", () => {
  const def = { min_items: 3, max_items: 4, recheck_days: 14, never: [] };
  const v = (n: number, over: Partial<VenueFacts> = {}) => venue({ id: `00000000-0000-4000-8000-00000000000${n}`, name: `Venue ${n}`, ...over });

  it("cannot publish below the minimum", () => {
    const r = readiness(def, [v(1), v(2)], NAIROBI, NOW);
    expect(r.canPublish).toBe(false);
    expect(r.blockers).toEqual(["2 of at least 3 venues"]);
  });

  it("can publish at the minimum with every member fresh", () => {
    expect(readiness(def, [v(1), v(2), v(3)], NAIROBI, NOW)).toMatchObject({ canPublish: true, blockers: [], failing: [] });
  });

  it("names a member that went stale or closed, and warns about one that runs out within 3 days", () => {
    const r = readiness(def, [v(1), v(2, { last_verified: daysAgo(30) }), v(3, { last_verified: daysAgo(12) }), v(4, { status: "closed_permanently" })], NAIROBI, NOW);
    expect(r.canPublish).toBe(false);
    expect(r.failing.map((f) => f.name)).toEqual(["Venue 2", "Venue 4"]);
    expect(r.dueSoon).toEqual([{ id: v(3).id, name: "Venue 3", days: 2 }]);
  });

  it("is over the maximum with too many venues", () => {
    const r = readiness(def, [v(1), v(2), v(3), v(4), v(5)], NAIROBI, NOW);
    expect(r.blockers[0]).toMatch(/over the maximum of 4/);
  });
});

describe("the door", () => {
  it("builds the SQL call with the actor first and a fixed function name", () => {
    const call = buildCollectionCall("collection.add", { collectionId: "c", placeId: "p", confirmed: ["must:0"] });
    expect(call.text).toBe("select private.admin_collection_add($1::uuid, $2, $3, $4::text[]) as result");
    expect(call.values).toEqual(["c", "p", ["must:0"]]);
    const define = buildCollectionCall("collection.define", { definitions: [{ slug: "a" }] });
    expect(define.text).toBe("select private.admin_collection_define($1::uuid, $2::jsonb) as result");
    expect(define.values).toEqual(['[{"slug":"a"}]']);
  });

  it("only curators and the founder can use the screen; publishing needs the curator role", () => {
    expect(canUseCollections(["curator"])).toBe(true);
    expect(canUseCollections(["founder"])).toBe(true);
    expect(canUseCollections(["ops"])).toBe(false);
    expect(canUseCollections(["moderator"])).toBe(false);
    expect(canUseCollections([])).toBe(false);
    for (const name of ["collection.publish", "collection.unpublish", "collection.add", "collection.remove", "collection.start"] as const) {
      expect(canRunCollection(name, ["curator"])).toBe(true);
      expect(canRunCollection(name, ["ops", "moderator"])).toBe(false);
    }
    expect(canRunCollection("collection.define", ["curator"])).toBe(false);
    expect(canRunCollection("collection.define", ["founder"])).toBe(true);
  });

  it("checks the input before anything reaches the database", () => {
    const add = collectionActions["collection.add"].input;
    expect(add.safeParse({ collectionId: "nope", placeId: "nope" }).success).toBe(false);
    expect(add.safeParse({ collectionId: NAIROBI, placeId: NAIROBI, confirmed: ["must:0", "never:2"] }).success).toBe(true);
    expect(add.safeParse({ collectionId: NAIROBI, placeId: NAIROBI, confirmed: ["anything"] }).success).toBe(false);
    expect(collectionActions["collection.unpublish"].input.safeParse({ collectionId: NAIROBI, reason: "ab" }).success).toBe(false);
    expect(collectionActions["collection.remove"].input.safeParse({ collectionId: NAIROBI, placeId: NAIROBI, reason: "Closed down" }).success).toBe(true);
  });
});
