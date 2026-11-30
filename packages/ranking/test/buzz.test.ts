import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buzzAllowedWith, buzzText, countText, roundDownTwoFigures, type BuzzLabel } from "../src/buzz.js";
import { createRanking } from "../src/client.js";
import type { Queryable } from "../src/db.js";

const base: Pick<BuzzLabel, "label" | "mentions" | "families" | "rising" | "plansyPeople" | "ticket"> = {
  label: "talked_about",
  mentions: 127,
  families: ["instagram", "plansy"],
  rising: false,
  plansyPeople: 0,
  ticket: null,
};

describe("roundDownTwoFigures", () => {
  it("rounds down to the ten below 100 and to two figures above", () => {
    expect(roundDownTwoFigures(127)).toBe(120);
    expect(roundDownTwoFigures(1340)).toBe(1300);
    expect(roundDownTwoFigures(47)).toBe(40);
    expect(roundDownTwoFigures(15)).toBe(10);
    expect(roundDownTwoFigures(100)).toBe(100);
    expect(roundDownTwoFigures(999)).toBe(990);
    expect(roundDownTwoFigures(7)).toBe(7);
    expect(roundDownTwoFigures(0)).toBe(0);
    expect(roundDownTwoFigures(-3)).toBe(0);
    expect(roundDownTwoFigures(Number.NaN)).toBe(0);
  });
  it("never overstates and keeps at least nine tenths of the count", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 5_000_000 }), (n) => {
      const r = roundDownTwoFigures(n);
      return r <= n && (n < 10 ? r === n : r > n * 0.5 && (n < 100 || r >= n * 0.9));
    }));
  });
  it("writes counts with a plus and thousands separators", () => {
    expect(countText(127)).toBe("120+");
    expect(countText(1340)).toBe("1,300+");
  });
});

describe("buzzText", () => {
  it("words Talked about with its sources", () => {
    expect(buzzText(base)).toEqual({
      icon: "flame",
      pill: "120+ this week",
      line: "120+ mentions this week · Instagram, Plansy",
      spoken: "120 plus mentions this week on Instagram and Plansy.",
    });
  });
  it("says when it is up from last week", () => {
    const t = buzzText({ ...base, rising: true })!;
    expect(t.line).toBe("120+ mentions this week · Instagram, Plansy · up from last week");
    expect(t.spoken).toMatch(/, up from last week\.$/);
  });
  it("names at most three sources", () => {
    const t = buzzText({ ...base, families: ["instagram", "press", "whatsapp", "plansy"] })!;
    expect(t.line).toBe("120+ mentions this week · Instagram, news and guides, forwarded posters");
    expect(t.spoken).toContain("on Instagram, news and guides and forwarded posters.");
  });
  it("words Selling fast with the ticket site", () => {
    const t = buzzText({ ...base, label: "selling_fast", mentions: 0, families: [], ticket: { signal: "few_left", source: "Mookh", seenAt: "2027-02-05T15:00:00Z" } })!;
    expect(t).toEqual({ icon: "ticket", pill: "Selling fast", line: "Selling fast · Mookh", spoken: "Selling fast: Mookh shows few tickets left." });
  });
  it("words Saved on Plansy", () => {
    const t = buzzText({ ...base, label: "saved_on_plansy", mentions: 16, families: ["plansy"], plansyPeople: 43 })!;
    expect(t.pill).toBe("Saved by 40+");
    expect(t.line).toBe("Saved by 40+ people on Plansy this week");
  });
  it("shows nothing rather than a thin or broken label", () => {
    expect(buzzText({ ...base, mentions: 4 })).toBeNull();
    expect(buzzText({ ...base, families: [] })).toBeNull();
    expect(buzzText({ ...base, label: "selling_fast", ticket: null })).toBeNull();
    expect(buzzText({ ...base, label: "saved_on_plansy", plansyPeople: 3 })).toBeNull();
    expect(buzzText({ ...base, label: "nonsense" as never })).toBeNull();
  });
  it("keeps the pill to 32 characters for any count", () => {
    fc.assert(fc.property(fc.integer({ min: 10, max: 2_000_000_000 }), fc.boolean(), (n, rising) => {
      for (const label of ["talked_about", "saved_on_plansy", "selling_fast"] as const) {
        const t = buzzText({ ...base, label, mentions: n, plansyPeople: n, rising, ticket: { signal: "tier_sold_out", source: "Ticketsasa", seenAt: "" } });
        if (t && t.pill.length > 32) return false;
      }
      return true;
    }));
  });
});

describe("buzzAllowedWith", () => {
  it("lets sold out, cancelled and not re-checked warnings win", () => {
    expect(buzzAllowedWith(["sold_out"])).toBe(false);
    expect(buzzAllowedWith(["not_rechecked"])).toBe(false);
    expect(buzzAllowedWith(["cancelled", "18_plus"])).toBe(false);
    expect(buzzAllowedWith(["18_plus", "offer"])).toBe(true);
    expect(buzzAllowedWith([])).toBe(true);
  });
});

describe("ranking.buzz", () => {
  const calls: { text: string; values?: unknown[] }[] = [];
  const db: Queryable = {
    async query(text, values) {
      calls.push({ text, values });
      if (text.includes("ranking.buzz_labels")) {
        return {
          rows: [{
            kind: "place",
            id: "p1",
            buzz: {
              label: "talked_about", mentions: 127, families: ["instagram", "plansy"], rising: true, plansy_people: 40, ticket: null,
              by_family: { instagram: { mentions: 87, voices: 41, points: 60 } }, newest_at: "2027-02-05T15:00:00Z", as_of: "2027-02-05T16:00:00Z",
            },
          }],
        } as never;
      }
      if (text.includes("ranking.buzz_sources")) {
        return { rows: [{ family: "instagram", channel: "mention", source: "Instagram", url: "https://example.test/p/1", mentions: 1, observed_at: new Date("2027-02-05T15:00:00Z") }] } as never;
      }
      return { rows: [] } as never;
    },
  };
  it("asks for places and events only, and maps the labels by kind and id", async () => {
    const r = createRanking({ db });
    const m = await r.buzz([{ kind: "place", id: "p1" }, { kind: "list", id: "l1" }, { kind: "event", id: "e1" }]);
    const sent = JSON.parse(String(calls.at(-1)!.values![0]));
    expect(sent).toEqual([{ kind: "place", id: "p1" }, { kind: "event", id: "e1" }]);
    expect(m.get("place:p1")).toMatchObject({ label: "talked_about", mentions: 127, rising: true, plansyPeople: 40, byFamily: { instagram: { voices: 41 } } });
    expect(m.has("event:e1")).toBe(false);
  });
  it("does not call the database for a page with nothing to label", async () => {
    const before = calls.length;
    expect((await createRanking({ db }).buzz([{ kind: "list", id: "l1" }])).size).toBe(0);
    expect(calls.length).toBe(before);
  });
  it("reads the buzz sheet with credit links", async () => {
    const s = await createRanking({ db }).buzzSources("place", "p1");
    expect(s).toEqual([{ family: "instagram", channel: "mention", source: "Instagram", url: "https://example.test/p/1", mentions: 1, observedAt: "2027-02-05T15:00:00.000Z" }]);
  });
});
