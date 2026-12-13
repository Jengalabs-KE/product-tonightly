import { describe, expect, it } from "vitest";
import { EditorialResponse } from "@tonightly/contracts";
import type { Db, Tx } from "../../../lib/db";
import { ApiError } from "../../../lib/errors";
import { editorialFor, editorialHandlers } from "../routes";

/**
 * GET /editorial (ps29) with a fake database: a small stand-in that answers the two statements the
 * route sends and applies their filters (area, month, published, showable, order) the way Postgres
 * would, so a filter left out of the SQL shows up as a wrong answer here. Places and ids are made up.
 * The same route against a real database: test/contract/editorial.test.ts.
 */

const AREA = "00000000-0000-4000-8000-0000000ea001";
const OTHER_AREA = "00000000-0000-4000-8000-0000000ea002";
const UNKNOWN_AREA = "00000000-0000-4000-8000-0000000ea0ff";

interface FakePick {
  areaId: string;
  month: string;
  published: boolean;
  /** What private.editorial_showable would answer: live, open, in the area, no takedown, not opted out. */
  showable: boolean;
  position: number;
  reason: string;
  name: string;
}

const placeId = (name: string) => `00000000-0000-4000-8000-${Buffer.from(name).toString("hex").slice(0, 12).padEnd(12, "0")}`;

function fakeDeps(picks: FakePick[], areas: Record<string, string> = { [AREA]: "Africa/Nairobi", [OTHER_AREA]: "Africa/Nairobi" }) {
  const calls: { text: string; values: unknown[] }[] = [];
  const roles: string[] = [];
  const tx = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ text, values });
    if (text.includes("from public.areas a join public.cities c")) {
      const id = values[0] as string;
      return id in areas ? [{ id, timeZone: areas[id] }] : [];
    }
    if (text.includes("from public.editorial_picks e join public.places p")) {
      const [area, month] = values as [string, string];
      let out = picks.filter((p) => p.areaId === area && p.month === month);
      if (/\be\.published\b/.test(text)) out = out.filter((p) => p.published);
      if (text.includes("private.editorial_showable(e.place_id, e.area_id)")) out = out.filter((p) => p.showable);
      if (text.includes("order by e.position")) out = [...out].sort((a, b) => a.position - b.position);
      return out.map((p) => ({
        position: p.position, reason: p.reason, id: placeId(p.name), name: p.name, category: "food", subcategory: null, lat: -1.27, lng: 36.8,
        areaId: p.areaId, priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false,
      }));
    }
    throw new Error(`unexpected statement: ${text}`);
  }) as unknown as Tx;
  const db = {
    service: async (actor: string | null, fn: (t: Tx) => Promise<unknown>) => {
      roles.push(`service:${actor}`);
      return fn(tx);
    },
  } as unknown as Db;
  return { deps: { db }, calls, roles };
}

const pick = (over: Partial<FakePick> & { name: string }): FakePick => ({
  areaId: AREA, month: "2026-12-01", published: true, showable: true, position: 1, reason: `Why ${over.name} this month, in a line.`, ...over,
});

const DEC = new Date("2026-12-15T09:00:00Z");

describe("GET /editorial", () => {
  it("gives only this month's published picks of live places, in order", async () => {
    const { deps } = fakeDeps([
      pick({ name: "Third", position: 3 }),
      pick({ name: "First", position: 1 }),
      pick({ name: "Closed now", position: 2, showable: false }),
      pick({ name: "Draft", position: 4, published: false }),
      pick({ name: "Last month", month: "2026-11-01", position: 1 }),
      pick({ name: "Next month", month: "2027-01-01", position: 1 }),
      pick({ name: "Other area", areaId: OTHER_AREA, position: 1 }),
      pick({ name: "Fourth", position: 5 }),
    ]);
    const out = await editorialFor(deps, AREA, DEC);
    expect(EditorialResponse.parse(out)).toEqual(out);
    expect(out.areaId).toBe(AREA);
    expect(out.month).toBe("2026-12-01");
    expect(out.items.map((i) => i.place.name)).toEqual(["First", "Third", "Fourth"]);
    // Left-out picks leave no gaps.
    expect(out.items.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(out.items[0]!.reason).toBe("Why First this month, in a line.");
    expect(out.items[0]!.place).toMatchObject({ id: placeId("First"), areaId: AREA, location: { lat: -1.27, lng: 36.8 }, distanceM: null });
  });

  it("gives an empty list when the month is not published: no filler, no last month", async () => {
    const { deps } = fakeDeps([
      pick({ name: "Draft one", published: false }),
      pick({ name: "Draft two", published: false, position: 2 }),
      pick({ name: "Last month", month: "2026-11-01" }),
    ]);
    expect(await editorialFor(deps, AREA, DEC)).toEqual({ areaId: AREA, month: "2026-12-01", items: [] });
    const none = fakeDeps([]);
    expect(await editorialFor(none.deps, AREA, DEC)).toEqual({ areaId: AREA, month: "2026-12-01", items: [] });
  });

  it("turns the month at midnight Nairobi time, not UTC", async () => {
    const picks = [pick({ name: "December pick", month: "2026-12-01" }), pick({ name: "January pick", month: "2027-01-01" })];
    const { deps, calls } = fakeDeps(picks);
    // 23:59:59 in Nairobi on 31 December.
    const before = await editorialFor(deps, AREA, new Date("2026-12-31T20:59:59Z"));
    expect(before.month).toBe("2026-12-01");
    expect(before.items.map((i) => i.place.name)).toEqual(["December pick"]);
    // Midnight in Nairobi; still 21:00 on 31 December in UTC.
    const after = await editorialFor(deps, AREA, new Date("2026-12-31T21:00:00Z"));
    expect(after.month).toBe("2027-01-01");
    expect(after.items.map((i) => i.place.name)).toEqual(["January pick"]);
    expect(calls.filter((c) => c.text.includes("editorial_picks")).map((c) => c.values[1])).toEqual(["2026-12-01", "2027-01-01"]);
  });

  it("uses the area's own city time zone", async () => {
    const { deps } = fakeDeps([], { [AREA]: "UTC" });
    expect((await editorialFor(deps, AREA, new Date("2026-12-31T21:00:00Z"))).month).toBe("2026-12-01");
  });

  it("refuses an area it does not know", async () => {
    const { deps } = fakeDeps([]);
    const err = await editorialFor(deps, UNKNOWN_AREA, DEC).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(404);
  });

  it("filters in the database, as the service key, and sends values only as parameters", async () => {
    const { deps, calls, roles } = fakeDeps([pick({ name: "First" })]);
    await editorialHandlers.getEditorial!({ deps, query: { areaId: AREA } } as never);
    expect(roles).toEqual(["service:null"]);
    const read = calls.find((c) => c.text.includes("editorial_picks"))!;
    expect(read.text).toContain("e.area_id = ? and e.month = ?::date and e.published and private.editorial_showable(e.place_id, e.area_id)");
    expect(read.text).toContain("order by e.position");
    expect(read.text).not.toContain(AREA);
    expect(read.values[0]).toBe(AREA);
  });
});
