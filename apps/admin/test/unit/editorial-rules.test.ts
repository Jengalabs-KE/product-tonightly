/**
 * The editorial lane's rules (ps29), with no database: the 10 to 20 count, the reason, duplicates,
 * the area, the venue checks and the month in Nairobi time. The method doc and the migration must say
 * the same numbers. Places and ids are made up.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_PICKS,
  MIN_PICKS,
  MONTHS_AHEAD,
  REASON_MAX,
  REASON_MIN,
  RECHECK_DAYS,
  TIME_ZONE,
  addMonths,
  addProblems,
  cleanReason,
  editorialMonth,
  monthProblem,
  monthState,
  placeProblems,
  publishProblem,
  reasonProblem,
  workableMonths,
  type PickPlace,
} from "../../src/editorial/rules.ts";

const ROOT = join(import.meta.dirname, "../../../..");
const AREA = "00000000-0000-4000-8000-00000000a001";
const OTHER_AREA = "00000000-0000-4000-8000-00000000a002";
const NOW = new Date("2026-12-15T09:00:00Z");
const day = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const GOOD_REASON = "New terrace menu, best at sunset on a Friday.";

const place = (n: number, over: Partial<PickPlace> = {}): PickPlace => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Fixture Place ${n}`,
  area_id: AREA,
  listing_status: "live",
  status: "open",
  last_verified: day(5),
  ...over,
});

describe("how many picks", () => {
  it("publish is refused with 9 or 21 picks and allowed with 10 and 20", () => {
    expect(MIN_PICKS).toBe(10);
    expect(MAX_PICKS).toBe(20);
    expect(publishProblem(9)).toBe("too few picks to publish: 9 of at least 10");
    expect(publishProblem(10)).toBeNull();
    expect(publishProblem(15)).toBeNull();
    expect(publishProblem(20)).toBeNull();
    expect(publishProblem(21)).toBe("too many picks to publish: 21 of at most 20");
    expect(publishProblem(0)).not.toBeNull();
  });

  it("monthState can publish only a full, clean, workable month", () => {
    const picks = (n: number) => Array.from({ length: n }, (_, i) => ({ published: false, place: place(i + 1) }));
    expect(monthState(picks(9), AREA, "2026-12-01", NOW).canPublish).toBe(false);
    expect(monthState(picks(10), AREA, "2026-12-01", NOW).canPublish).toBe(true);
    expect(monthState(picks(20), AREA, "2026-12-01", NOW).canPublish).toBe(true);
    expect(monthState(picks(21), AREA, "2026-12-01", NOW).canPublish).toBe(false);
    expect(monthState(picks(10), AREA, "2026-11-01", NOW).blockers).toContain("that month has ended");
    const closed = picks(10);
    closed[3] = { published: false, place: place(4, { status: "closed_permanently" }) };
    const s = monthState(closed, AREA, "2026-12-01", NOW);
    expect(s.canPublish).toBe(false);
    expect(s.blockers).toContain("Fixture Place 4: it is closed permanently");
  });

  it("a published month below 10 keeps showing and warns the curator", () => {
    const live = Array.from({ length: 9 }, (_, i) => ({ published: true, place: place(i + 1) }));
    const s = monthState(live, AREA, "2026-12-01", NOW);
    expect(s.published).toBe(true);
    expect(s.canPublish).toBe(false);
    expect(s.warning).toMatch(/live with 9 picks, below the 10/);
    expect(s.warning).toMatch(/keeps showing/);
    const full = Array.from({ length: 10 }, (_, i) => ({ published: true, place: place(i + 1) }));
    expect(monthState(full, AREA, "2026-12-01", NOW).warning).toBeNull();
  });
});

describe("the reason", () => {
  it("is required, trimmed and 10 to 200 characters", () => {
    expect(reasonProblem(undefined)).toBe("a reason is required");
    expect(reasonProblem("")).toBe("a reason is required");
    expect(reasonProblem("    ")).toBe("a reason is required");
    expect(reasonProblem("Too short")).toBe("the reason is too short (10 characters at least)");
    expect(reasonProblem("   Too short   ")).toBe("the reason is too short (10 characters at least)");
    expect(reasonProblem("x".repeat(10))).toBeNull();
    expect(reasonProblem("x".repeat(200))).toBeNull();
    expect(reasonProblem("x".repeat(201))).toBe("the reason is too long (200 characters at most)");
    expect(reasonProblem(`  ${"x".repeat(200)}  `)).toBeNull();
    expect(cleanReason("  New   menu,\n best at sunset  ")).toBe("New menu, best at sunset");
  });
});

describe("which places", () => {
  it("refuses a duplicate, a place outside the area and a bad reason", () => {
    const p = place(1);
    expect(addProblems(p, AREA, [], GOOD_REASON, NOW)).toEqual([]);
    expect(addProblems(p, AREA, [p.id], GOOD_REASON, NOW)).toContain("that place is already picked for this area and month");
    expect(addProblems(place(2, { area_id: OTHER_AREA }), AREA, [], GOOD_REASON, NOW)).toContain("it is not in this area");
    expect(addProblems(place(3, { area_id: null }), AREA, [], GOOD_REASON, NOW)).toContain("it is not in this area");
    expect(addProblems(p, AREA, [], "short", NOW)).toContain("the reason is too short (10 characters at least)");
    expect(addProblems(p, AREA, [], "", NOW)).toContain("a reason is required");
    const twenty = Array.from({ length: 20 }, (_, i) => place(100 + i).id);
    expect(addProblems(p, AREA, twenty, GOOD_REASON, NOW)).toContain("the month is full (20 picks at most)");
  });

  it("uses the collections' venue checks: live, not closed, not opted out, checked recently", () => {
    expect(placeProblems(place(1), AREA, NOW)).toEqual([]);
    expect(placeProblems(place(1, { listing_status: "hidden" }), AREA, NOW)).toEqual(["its listing is hidden"]);
    expect(placeProblems(place(1, { status: "closed_temporarily" }), AREA, NOW)).toEqual(["it is closed temporarily"]);
    expect(placeProblems(place(1, { opted_out: true }), AREA, NOW)).toEqual(["the venue opted out or paused"]);
    expect(placeProblems(place(1, { last_verified: null }), AREA, NOW)).toEqual(["no person has checked it yet"]);
    expect(placeProblems(place(1, { last_verified: day(RECHECK_DAYS - 1) }), AREA, NOW)).toEqual([]);
    expect(placeProblems(place(1, { last_verified: day(RECHECK_DAYS + 1) }), AREA, NOW)).toEqual([
      "its last check was 91 days ago, and picks need a check within 90 days",
    ]);
  });
});

describe("the month", () => {
  it("turns over at midnight Nairobi time, not UTC", () => {
    expect(TIME_ZONE).toBe("Africa/Nairobi");
    // 23:59:59 on 31 December in Nairobi is 20:59:59 UTC: still December.
    expect(editorialMonth(new Date("2026-12-31T20:59:59Z"))).toBe("2026-12-01");
    // Midnight in Nairobi is 21:00 UTC on 31 December: already January there, still December in UTC.
    expect(editorialMonth(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01-01");
    expect(editorialMonth(new Date("2026-12-31T21:00:00Z"), "UTC")).toBe("2026-12-01");
    expect(editorialMonth(new Date("2027-01-31T21:30:00Z"))).toBe("2027-02-01");
  });

  it("lets a curator work on this month and the next two only", () => {
    expect(MONTHS_AHEAD).toBe(2);
    expect(workableMonths(NOW)).toEqual(["2026-12-01", "2027-01-01", "2027-02-01"]);
    expect(monthProblem("2026-12-01", NOW)).toBeNull();
    expect(monthProblem("2027-02-01", NOW)).toBeNull();
    expect(monthProblem("2027-03-01", NOW)).toBe("you can prepare at most 2 months ahead");
    expect(monthProblem("2026-11-01", NOW)).toBe("that month has ended");
    expect(monthProblem("2026-12-15", NOW)).toBe("pick a month");
    expect(addMonths("2026-11-01", 2)).toBe("2027-01-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
  });
});

describe("the method doc and the database say the same", () => {
  const doc = readFileSync(join(ROOT, "docs/product/24-editorial-lane.md"), "utf8");
  const sql = readFileSync(join(ROOT, "supabase/migrations/20261209092900_ps29_editorial.sql"), "utf8");

  it("the method doc exists and names every rule's number", () => {
    expect(doc).toContain(`${MIN_PICKS} to ${MAX_PICKS} places per area`);
    expect(doc).toContain(`At least ${MIN_PICKS} and at most ${MAX_PICKS}`);
    expect(doc).toContain(`${REASON_MIN} to ${REASON_MAX} characters`);
    expect(doc).toContain(`${RECHECK_DAYS} days`);
    expect(doc).toContain(TIME_ZONE);
    expect(doc).toContain(`next **${MONTHS_AHEAD}** months`);
    expect(doc).toMatch(/There is no paid slot/);
    expect(doc).toMatch(/When a month is not published, the list is empty/);
    for (const heading of ["## Who picks", "## What makes a good pick", "## What makes a good reason", "## The monthly routine", "## What shows in the app"]) {
      expect(doc).toContain(heading);
    }
  });

  it("the migration enforces the same numbers and sentences", () => {
    expect(sql).toContain(`char_length(reason) between ${REASON_MIN} and ${REASON_MAX}`);
    expect(sql).toContain(`position between 1 and ${MAX_PICKS}`);
    expect(sql).toContain(`if n < ${MIN_PICKS} then`);
    expect(sql).toContain(`if n > ${MAX_PICKS} then`);
    expect(sql).toContain(`interval '${RECHECK_DAYS} days'`);
    expect(sql).toContain(`interval '${MONTHS_AHEAD} months'`);
    for (const sentence of [
      "a reason is required",
      `the reason is too short (${REASON_MIN} characters at least)`,
      `the reason is too long (${REASON_MAX} characters at most)`,
      "that place is already picked for this area and month",
      "it is not in this area",
      "the venue opted out or paused",
      "no person has checked it yet",
      `picks need a check within ${RECHECK_DAYS} days`,
      `too few picks to publish: % of at least ${MIN_PICKS}`,
      `too many picks to publish: % of at most ${MAX_PICKS}`,
      `the month is full (${MAX_PICKS} picks at most)`,
      "that month has ended",
    ]) {
      expect(sql, sentence).toContain(sentence);
    }
    // Only a removed or purged place loses its picks. A hidden listing can come back (appeal, undone
    // merge, rejected takedown), so the pick stays and the read leaves it out meanwhile.
    const trigger = /create trigger places_editorial_drop[\s\S]*?execute function/.exec(sql)?.[0] ?? "";
    expect(trigger).toContain("new.listing_status = 'removed'");
    expect(trigger).not.toContain("hidden");
    expect(doc).toMatch(/only a removed or purged place loses its picks/i);
    // The month is taken in the city's own time zone, never in UTC.
    expect(sql).toContain("date_trunc('month', p_at at time zone c.time_zone)");
  });
});
