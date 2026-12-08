import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EVENT_GRACE_AFTER_START_MS,
  PHOTO_MAX_AGE_DAYS,
  TAKE_MAX_AGE_DAYS,
  dateInZone,
  eventWindow,
  isEventCurrent,
  isPhotoCurrent,
  isTakeCurrent,
  placeCheckedLine,
  showOn,
  suggestFrom,
} from "../rules";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

const AT = new Date("2026-12-09T18:00:00Z");
const min = 60_000;
const day = 86_400_000;
const ago = (ms: number) => new Date(AT.getTime() - ms).toISOString();
const ahead = (ms: number) => new Date(AT.getTime() + ms).toISOString();

describe("events drop at start time", () => {
  it("an event starting in one minute is current; one that started one minute ago is not", () => {
    expect(isEventCurrent({ startsAt: ahead(min) }, AT)).toBe(true);
    expect(isEventCurrent({ startsAt: ago(min) }, AT)).toBe(false);
    expect(isEventCurrent({ startsAt: AT.toISOString() }, AT)).toBe(true); // starting this instant
  });
  it("compares instants, not wall-clock text in different zones", () => {
    // 21:01 in Nairobi is 18:01 UTC: one minute after AT.
    expect(isEventCurrent({ startsAt: "2026-12-09T21:01:00+03:00" }, AT)).toBe(true);
    expect(isEventCurrent({ startsAt: "2026-12-09T20:59:00+03:00" }, AT)).toBe(false);
  });
  it("only pushed screens drop it: the event page, saved events and plans still open", () => {
    const started = { kind: "event" as const, startsAt: ago(min) };
    for (const s of ["browse", "search", "feed", "suggestion"] as const) expect(showOn(s, started, AT)).toBe(false);
    for (const s of ["event_page", "saved", "plan"] as const) expect(showOn(s, started, AT)).toBe(true);
  });
});

describe("the event window a list asks for (query inputs)", () => {
  it("no `from`: starts from now on, 14 days ahead by default", () => {
    expect(eventWindow({}, AT, 14)).toEqual({ from: AT.toISOString(), to: ahead(14 * day), explicit: false });
  });
  it("an explicit range is honoured unchanged", () => {
    const q = { from: "2026-12-08T15:00:00Z", to: "2026-12-09T03:00:00Z" };
    expect(eventWindow(q, AT, 14)).toEqual({ ...q, explicit: true });
    expect(eventWindow({ from: q.from }, AT, 14)).toEqual({ from: q.from, to: ahead(14 * day), explicit: true });
  });
  it("Tilly's suggestions never start before now, even when the window opened earlier", () => {
    expect(suggestFrom(undefined, AT)).toBe(AT.toISOString());
    expect(suggestFrom(ago(3 * 3_600_000), AT)).toBe(AT.toISOString());
    expect(suggestFrom(ahead(day), AT)).toBe(ahead(day));
  });
});

describe("Takes and photos: 90 days in what is pushed at people", () => {
  it("a Take of 89 days is current; 91 days is not", () => {
    expect(isTakeCurrent({ createdAt: ago(89 * day) }, AT)).toBe(true);
    expect(isTakeCurrent({ createdAt: ago(91 * day) }, AT)).toBe(false);
  });
  it("the place page, ratings, the author's profile and export are unaffected", () => {
    const old = { kind: "take" as const, createdAt: ago(91 * day) };
    expect(showOn("feed", old, AT)).toBe(false);
    expect(showOn("suggestion", old, AT)).toBe(false);
    for (const s of ["place_page", "ratings", "own_profile", "export"] as const) expect(showOn(s, old, AT)).toBe(true);
  });
  it("a user photo follows the same rule; a venue's own photo never ages out", () => {
    expect(isPhotoCurrent({ origin: "user", createdAt: ago(89 * day) }, AT)).toBe(true);
    expect(isPhotoCurrent({ origin: "user", createdAt: ago(91 * day) }, AT)).toBe(false);
    expect(isPhotoCurrent({ origin: "venue", createdAt: ago(900 * day) }, AT)).toBe(true);
    expect(showOn("place_page", { kind: "photo", origin: "user", createdAt: ago(91 * day) }, AT)).toBe(true);
  });
});

describe("the place page's check line", () => {
  it("says Checked <date> only for a check by a person, in the city's time zone", () => {
    // 22:30 UTC on 4 Dec is 01:30 on 5 Dec in Nairobi.
    expect(placeCheckedLine({ lastVerified: "2026-12-04T22:30:00Z", lastSeen: null })).toBe("Checked 5 Dec 2026");
    expect(dateInZone("2026-12-04T22:30:00Z", "UTC")).toBe("4 Dec 2026");
  });
  it("never calls a source's last listing a check", () => {
    const line = placeCheckedLine({ lastVerified: null, lastSeen: "2026-12-01T10:00:00Z" });
    expect(line).toBe("Not checked yet · seen in a source 1 Dec 2026");
    expect(line.startsWith("Checked")).toBe(false);
  });
  it("says Not checked yet when there is nothing", () => {
    expect(placeCheckedLine({ lastVerified: null, lastSeen: null })).toBe("Not checked yet");
  });
});

describe("the code, the SQL and the method doc hold the same numbers", () => {
  const sql = read("supabase/migrations/20261209092500_ps25_freshness.sql");
  const doc = read("docs/product/23-freshness-and-area.md");
  it("90 days, no grace after start", () => {
    expect(TAKE_MAX_AGE_DAYS).toBe(90);
    expect(PHOTO_MAX_AGE_DAYS).toBe(90);
    expect(EVENT_GRACE_AFTER_START_MS).toBe(0);
  });
  it("the SQL: take_max_age is 90 days; event_pool and search drop events at start", () => {
    expect(sql).toMatch(/ranking\.take_max_age\(\) returns interval\s+language sql immutable parallel safe as \$\$ select interval '90 days' \$\$/);
    expect(sql).toContain("and d.starts_at < to_t and d.starts_at >= from_t");
    expect(sql).toContain("ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at);");
    expect(sql).not.toMatch(/k\.created_at > c\.at - interval '180 days'/);
  });
  it("the doc states the same numbers", () => {
    expect(doc).toContain("TAKE_MAX_AGE_DAYS = 90");
    expect(doc).toContain("90 days after it was posted");
    expect(doc).toContain("`ranking.take_max_age()` is 90 days");
    expect(doc).toContain("An event starting in one minute is current; one that started one minute ago is not.");
  });
});

describe("every list uses the rule (query inputs, read from the source)", () => {
  it("GET /events builds its window with eventWindow (no fixed 6-hour look-back)", () => {
    const src = read("apps/api/src/modules/places/routes.ts");
    expect(src).toContain("const w = eventWindow(query, new Date(), 14);");
    expect(src).not.toContain("now() - interval '6 hours'");
  });
  it("Tilly's event query starts at suggestFrom and drops started events", () => {
    const src = read("apps/api/src/modules/ask/catalog.ts");
    expect(src).toContain("const from = suggestFrom(q.from, now);");
    expect(src).toContain("starts_at >= ${from}::timestamptz");
    expect(src).toContain("isEventCurrent({ startsAt: e.start }, now)");
  });
  it("feeds pass the area to the SQL", () => {
    expect(read("packages/ranking/src/client.ts")).toContain("area_id: req.areaId,");
    expect(read("apps/api/src/modules/places/discovery.ts")).toContain("areaId: q.areaId,");
  });
});
