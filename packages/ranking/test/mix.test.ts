import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyMix, applyMixPages, pageBreaksMaximums, soldOutLast, type MixRules } from "../src/mix.js";
import type { FeedItem } from "../src/types.js";

function item(id: string, score: number, over: Partial<FeedItem> & { mix?: FeedItem["mix"] } = {}): FeedItem {
  return { kind: "place", id, score, parts: {}, flags: [], reason: {}, display: {}, mix: { category: "food" }, ...over };
}

const FOR_YOU: MixRules = { page: 10, minNewToYou: 2, maxEvents: 2, maxLists: 1, minNewPlaces: 1, minOutsideTop3: 1, proportional: true };

describe("applyMix", () => {
  it("keeps score order when no rule bites", () => {
    const items = [item("a", 0.9), item("b", 0.8), item("c", 0.7)];
    expect(applyMix(items, { page: 10 }).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("caps events and lists per page and moves the rest to later pages", () => {
    const items = [
      ...Array.from({ length: 5 }, (_, i) => item(`e${i}`, 0.99 - i / 100, { kind: "event" })),
      ...Array.from({ length: 3 }, (_, i) => item(`l${i}`, 0.95 - i / 100, { kind: "list" })),
      ...Array.from({ length: 20 }, (_, i) => item(`p${i}`, 0.5 - i / 100)),
    ];
    const out = applyMix(items, FOR_YOU);
    const first = applyMixPages(items, FOR_YOU)[0]!;
    expect(first.filter((i) => i.kind === "event")).toHaveLength(2);
    expect(first.filter((i) => i.kind === "list")).toHaveLength(1);
    expect(out).toHaveLength(items.length);
  });

  it("puts in new-to-you places and an exploration slot even when they score lower", () => {
    const seen = Array.from({ length: 15 }, (_, i) => item(`s${i}`, 0.9 - i / 100, { mix: { category: "food", new_to_viewer: false } }));
    const fresh = [
      item("n1", 0.2, { mix: { category: "food", new_to_viewer: true } }),
      item("n2", 0.1, { mix: { category: "food", new_to_viewer: true, new_place: true } }),
    ];
    const first = applyMix([...seen, ...fresh], { page: 10, minNewToYou: 2, minNewPlaces: 1 }).slice(0, 10);
    expect(first.map((i) => i.id)).toEqual(expect.arrayContaining(["n1", "n2"]));
  });

  it("limits one author to 3 of every 10", () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`t${i}`, 1 - i / 100, { kind: "take", mix: { author: i < 8 ? "u1" : `u${i}` } }));
    const pages = applyMixPages(items, { page: 10, maxPerAuthor: 3 });
    for (const p of pages) expect(p.filter((i) => i.mix.author === "u1").length).toBeLessThanOrEqual(3);
    expect(pages.flat()).toHaveLength(12);
  });

  it("moves sold-out events last", () => {
    const out = soldOutLast([item("a", 1, { mix: { sold_out: true } }), item("b", 0.5)]);
    expect(out.map((i) => i.id)).toEqual(["b", "a"]);
  });

  const arbItem = fc.record({
    id: fc.uuid(),
    score: fc.double({ min: 0, max: 1, noNaN: true }),
    kind: fc.constantFrom("place", "place", "place", "event", "list"),
    newToYou: fc.boolean(),
    newPlace: fc.boolean(),
    outside: fc.boolean(),
    category: fc.constantFrom("food", "drinks", "nightlife", "culture"),
    weight: fc.double({ min: 0, max: 1, noNaN: true }),
    author: fc.constantFrom("a", "b", "c", "d", "e"),
  });
  const toItems = (xs: fc.RecordValue<{ [k: string]: unknown }>[]) =>
    [...new Map(xs.map((x) => [x.id as string, x])).values()].map((x) =>
      item(x.id as string, x.score as number, {
        kind: x.kind as FeedItem["kind"],
        mix: {
          category: x.category as string,
          new_to_viewer: x.newToYou as boolean,
          new_place: x.newPlace as boolean,
          outside_top3: x.outside as boolean,
          author: x.author as string,
          cat_weight: x.weight,
        } as FeedItem["mix"],
      }),
    );

  it("property: never breaks a maximum, keeps every item at most once, and is deterministic", () => {
    fc.assert(
      fc.property(fc.array(arbItem, { maxLength: 60 }), (xs) => {
        const items = toItems(xs);
        const rules: MixRules = { ...FOR_YOU, maxPerAuthor: 4 };
        const pages = applyMixPages(items, rules);
        const out = pages.flat();
        expect(new Set(out.map((i) => i.id)).size).toBe(out.length);
        expect(out).toHaveLength(items.length);
        for (const page of pages) {
          expect(page.length).toBeLessThanOrEqual(10);
          expect(pageBreaksMaximums(page, rules)).toEqual([]);
        }
        expect(applyMix([...items].reverse(), rules).map((i) => i.id)).toEqual(out.map((i) => i.id));
      }),
      { numRuns: 300 },
    );
  });

  it("property: a minimum is met on the first page whenever the pool allows it", () => {
    fc.assert(
      fc.property(fc.array(arbItem, { minLength: 10, maxLength: 60 }), (xs) => {
        const items = toItems(xs);
        const rules: MixRules = { page: 10, minNewToYou: 2, minNewPlaces: 1, minOutsideTop3: 1 };
        const first = applyMixPages(items, rules)[0] ?? [];
        const avail = (f: (i: FeedItem) => boolean) => items.filter(f).length;
        const got = (f: (i: FeedItem) => boolean) => first.filter(f).length;
        const newToYou = (i: FeedItem) => i.kind === "place" && i.mix.new_to_viewer === true;
        const newPlace = (i: FeedItem) => i.kind === "place" && i.mix.new_place === true;
        const outside = (i: FeedItem) => i.mix.outside_top3 === true;
        expect(got(newToYou)).toBeGreaterThanOrEqual(Math.min(2, avail(newToYou)));
        expect(got(newPlace)).toBeGreaterThanOrEqual(Math.min(1, avail(newPlace)));
        expect(got(outside)).toBeGreaterThanOrEqual(Math.min(1, avail(outside)));
      }),
      { numRuns: 300 },
    );
  });
});
