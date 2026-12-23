import { describe, expect, it } from "vitest";
import {
  addPitch,
  cantMakeIt,
  checkPlace,
  pitchLimit,
  pitchesLeft,
  pooledPlaceIds,
  removePitch,
  type Pitch,
} from "../src/index.js";
import { T0, member, pitch, place, plan } from "./fixtures.js";

describe("pitch limit", () => {
  it("is 3 up to 4 people, 2 for 5 to 8, 1 for 9 or more", () => {
    expect([1, 4, 5, 8, 9, 12].map((n) => pitchLimit(n))).toEqual([3, 3, 2, 2, 1, 1]);
  });
  it("the organiser can raise it to 5 but no further, and never above 1 for groups over 12", () => {
    expect(pitchLimit(6, 5)).toBe(5);
    expect(pitchLimit(6, 9)).toBe(5);
    expect(pitchLimit(3, 1)).toBe(3); // raise only
    expect(pitchLimit(13, 5)).toBe(1);
  });
});

describe("adding pitches", () => {
  const p = plan(["a", "b", "c"]);

  it("counts down: 2 of 3 left", () => {
    const r = addPitch([], pitch("x", "a"), { plan: p });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(pitchesLeft(r.pool, p, "a")).toEqual({ used: 1, limit: 3, left: 2 });
  });

  it("blocks a fourth pitch in a group of 3", () => {
    let pool: Pitch[] = [];
    for (const id of ["x", "y", "z"]) {
      const r = addPitch(pool, pitch(id, "a"), { plan: p });
      if (r.ok) pool = r.pool;
    }
    const r = addPitch(pool, pitch("w", "a"), { plan: p });
    expect(r).toMatchObject({ ok: false, reason: "limit_reached" });
  });

  it("de-dups by place and returns the existing pitch", () => {
    const first = addPitch([], pitch("x", "a"), { plan: p });
    if (!first.ok) throw new Error();
    const r = addPitch(first.pool, pitch("x", "b"), { plan: p });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("duplicate");
      expect(r.existing?.by).toBe("a");
    }
  });

  it("someone who can't make it cannot pitch, and their pitches stop counting", () => {
    const first = addPitch([], pitch("x", "c"), { plan: p });
    if (!first.ok) throw new Error();
    const out = cantMakeIt(p, "c", T0);
    expect(addPitch(first.pool, pitch("y", "c"), { plan: out })).toMatchObject({ ok: false, reason: "cant_make_it" });
    expect(pooledPlaceIds(first.pool, out)).toEqual([]);
  });

  it("concierge adds up to 3 picks, and none when turned off", () => {
    let pool: Pitch[] = [];
    for (const id of ["x", "y", "z"]) {
      const r = addPitch(pool, pitch(id, "concierge"), { plan: p });
      if (r.ok) pool = r.pool;
    }
    expect(pool).toHaveLength(3);
    expect(addPitch(pool, pitch("w", "concierge"), { plan: p })).toMatchObject({ reason: "concierge_limit" });
    const off = { ...p, conciergePicks: false };
    expect(addPitch([], pitch("w", "concierge"), { plan: off })).toMatchObject({ reason: "concierge_off" });
  });

  it("a guest's pitch counts with Tilly's picks off, and does not use up Tilly's picks", () => {
    const guest: Pitch = { ...pitch("g", "guest:g1"), guest: true };
    const off = { ...p, conciergePicks: false };
    expect(pooledPlaceIds([guest, pitch("t", "concierge")], off)).toEqual(["g"]);
    expect(addPitch([guest], pitch("g", "a"), { plan: off })).toMatchObject({ ok: false, reason: "duplicate" });
    let pool: Pitch[] = [guest];
    for (const id of ["x", "y", "z"]) {
      const r = addPitch(pool, pitch(id, "concierge"), { plan: p });
      if (r.ok) pool = r.pool;
    }
    expect(pool).toHaveLength(4);
  });

  it("a full pool of 12 replaces the suggester's own oldest pitch", () => {
    const ids = Array.from({ length: 12 }, (_, i) => `m${i}`);
    // 12 people: base limit 1, the organiser raised it to 5.
    const big = { ...plan(ids), pitchLimitOverride: 5 };
    let pool: Pitch[] = [];
    // m0 pitches 2, ten others pitch 1 each = 12.
    for (const [pl, by] of [["p0", "m0"], ["p1", "m0"], ...ids.slice(1, 11).map((m, i) => [`q${i}`, m])] as [string, string][]) {
      const r = addPitch(pool, pitch(pl, by), { plan: big });
      if (!r.ok) throw new Error(r.reason);
      pool = r.pool;
    }
    expect(pool).toHaveLength(12);
    const r = addPitch(pool, pitch("new", "m0"), { plan: big });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.replaced?.placeId).toBe("p0");
      expect(r.pool).toHaveLength(12);
    }
    expect(addPitch(pool, pitch("new2", "m11"), { plan: big })).toMatchObject({ reason: "pool_full" });
  });

  it("warns the suggester privately when a place breaks someone's limits, but keeps it", () => {
    const members = [member("a"), member("veg1", { diets: ["vegetarian"] })];
    const meat = place("grill", { diets: { vegetarian: false } });
    const r = addPitch([], pitch("grill", "a"), {
      plan: plan(["a", "veg1"]),
      check: () => checkPlace(meat, { members, window: plan(["a"]).suggestedWindow }),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.warning).toContain("it doesn't fit everyone's needs");
      expect(r.warning).not.toContain("vegetarian");
      expect(r.warning).not.toContain("veg1");
      expect(r.pool).toHaveLength(1);
    }
  });

  describe("the private warning never tells which personal limit it is", () => {
    const p2 = plan(["a", "b"]);
    const warn = (spot: Parameters<typeof place>[1], other: Parameters<typeof member>[1], mine: Parameters<typeof member>[1] = {}) => {
      const r = addPitch([], pitch("spot", "a"), {
        plan: p2,
        check: () => checkPlace(place("spot", spot), { members: [member("a", { is18Plus: true, ...mine }), member("b", { is18Plus: true, ...other })], window: p2.suggestedWindow }),
      });
      if (!r.ok) throw new Error(r.reason);
      return r.warning;
    };
    const kinds: [string, Parameters<typeof place>[1], Parameters<typeof member>[1]][] = [
      ["age", { adultsOnly: true }, { is18Plus: false }],
      ["budget", { pricePerHead: 5000 }, { budget: { cap: 1000 } }],
      ["diet", { diets: { vegetarian: false } }, { diets: ["vegetarian"] }],
      ["allergy", { allergenSafe: { peanut: false } }, { allergies: ["peanut"] }],
      ["not tonight", { tags: ["loud"] }, { notTonight: ["loud"] }],
      ["area", { areaId: "far" }, { cantTravelTo: ["far"] }],
    ];
    const same = "This place may not work for someone in the group: it doesn't fit everyone's needs. Keep it or swap it?";

    it.each(kinds)("%s, about someone else: the same words", (_k, spot, other) => {
      expect(warn(spot, other)).toBe(same);
    });

    it("two personal limits at once read as one", () => {
      expect(warn({ adultsOnly: true, pricePerHead: 5000 }, { is18Plus: false, budget: { cap: 1000 } })).toBe(same);
    });

    it.each(kinds)("%s, with a fact about the place: the fact is said, in the same order", (_k, spot, other) => {
      expect(warn({ ...spot, capacity: 1 }, other)).toBe("This place may not work for someone in the group: can't take a group of 2; it doesn't fit everyone's needs. Keep it or swap it?");
    });

    const says = (...reasons: string[]) => `This place may not work for someone in the group: ${reasons.join("; ")}. Keep it or swap it?`;
    const general = "it doesn't fit everyone's needs";
    const ownAge = "it's 18+ and you haven't told us you're 18 or older";
    const ownWords: Record<string, string> = {
      age: ownAge,
      budget: "it's over your budget",
      diet: "it has no vegetarian options for you",
      allergy: "it's not safe for your peanut allergy",
      "not tonight": "you said no loud tonight",
      area: "it's in an area you can't travel to",
    };

    it.each(kinds)("%s, about the suggester alone: named to them, with no hint of anyone else", (k, spot, mine) => {
      expect(warn(spot, {}, mine)).toBe(says(ownWords[k]!));
    });

    it.each(kinds)("%s, about the suggester and someone else: named, and the general words are added", (k, spot, needs) => {
      expect(warn(spot, needs, needs)).toBe(says(ownWords[k]!, general));
    });

    it.each(kinds)("%s of someone else, on an 18+ place: reads like their missing age answer, whether or not the suggester has answered", (_k, spot, other) => {
      const bar = { ...spot, adultsOnly: true };
      // The suggester has not answered: their own answer is named, and the rest is the same for every kind.
      expect(warn(bar, other, { is18Plus: false })).toBe(says(ownAge, general));
      // Once they have, only their own part goes. Nothing new appears.
      expect(warn(bar, other)).toBe(says(general));
    });

    it("the order of the suggester's own limits does not tell who shares them", () => {
      const spot = { diets: { vegetarian: false }, allergenSafe: { peanut: false }, tags: ["loud"] };
      const mine = { diets: ["vegetarian" as const], allergies: ["peanut"], notTonight: ["loud"] };
      const check = (other: Parameters<typeof member>[1]) => {
        const r = addPitch([], pitch("spot", "a"), {
          plan: p2,
          // The other person comes first, so the filter meets their limits first.
          check: () => checkPlace(place("spot", spot), { members: [member("b", other), member("a", mine)], window: p2.suggestedWindow }),
        });
        return r.ok ? r.warning : undefined;
      };
      const all = says(ownWords.diet!, ownWords.allergy!, ownWords["not tonight"]!, general);
      expect(check({ diets: ["vegetarian"] })).toBe(all);
      expect(check({ allergies: ["peanut"] })).toBe(all);
      expect(check({ notTonight: ["loud"] })).toBe(all);
    });

    it("a guest's limit counts as someone else's", () => {
      const r = addPitch([], pitch("spot", "a"), {
        plan: p2,
        check: () => checkPlace(place("spot", { diets: { vegetarian: false } }), { members: [member("a"), member("b")], limitOnly: [member("guest:g1", { diets: ["vegetarian"] })], window: p2.suggestedWindow }),
      });
      expect(r.ok && r.warning).toBe(same);
    });
  });

  it("only the suggester can take a pitch back", () => {
    const pool = [pitch("x", "a")];
    expect(() => removePitch(pool, pool[0]!.id, "b")).toThrow();
    expect(removePitch(pool, pool[0]!.id, "a")).toEqual([]);
  });
});
