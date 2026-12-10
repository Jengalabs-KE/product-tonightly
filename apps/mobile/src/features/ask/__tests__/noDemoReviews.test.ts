/**
 * Store-review demo data stays on staging only (checklist decision, plan/19 item 1.8).
 * Nothing that ships in a store build or a production database may carry review or Take text:
 *  - the phone bundle (fixture/world.json) holds places, events and posters only;
 *  - no migration or seed file inserts Takes or review rows.
 * The made-up places and events in the bundle are a separate matter and are not checked here.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import world from "../fixture/world.json";

const REPO = resolve(process.cwd(), "../..");
const FIXTURE = resolve(process.cwd(), "src/features/ask/fixture");

/** Keys that would hold what a person wrote about a place: review, Take, comment, rating, excerpt. */
const REVIEW_KEY = /review|take|comment|rating|stars|excerpt|quote|testimonial/i;

function badKeys(v: unknown, path = "$"): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => badKeys(x, `${path}[${i}]`));
  if (v && typeof v === "object") {
    return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => [...(REVIEW_KEY.test(k) ? [`${path}.${k}`] : []), ...badKeys(x, `${path}.${k}`)]);
  }
  return [];
}

describe("the phone bundle holds no review or Take text", () => {
  it("has only the made-up places, events and posters", () => {
    expect(Object.keys(world).sort()).toEqual(["anchor", "events", "note", "places", "posters"]);
  });
  it("no field anywhere in it is a review, Take, comment, rating or excerpt", () => {
    expect(badKeys(world)).toEqual([]);
  });
  it("the test would notice one (a review field added to a place)", () => {
    expect(badKeys({ places: [{ id: "x", review: "Lovely" }] })).toEqual(["$.places[0].review"]);
    expect(badKeys({ places: [{ id: "x", takes: [] }] })).toEqual(["$.places[0].takes"]);
  });
  it("the build script copies no reviews or Takes into it", () => {
    const src = readFileSync(join(FIXTURE, "build-world.mjs"), "utf8");
    // It reads only these tables from the fixtures world.
    expect([...new Set([...src.matchAll(/\bt\.(\w+)/g)].map((m) => m[1]))].sort()).toEqual(["events", "places"]);
  });
});

/** SQL with comments removed, so a comment that mentions "insert into takes" is not counted. */
function stripSql(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}
/** A "takedown" table is the record of things removed, not a Take. */
const INSERT_REVIEW = /insert\s+into\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?\w*(take(?!down)|review)\w*/i;

describe("no migration or seed inserts Takes or review rows", () => {
  const dir = join(REPO, "supabase", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql"));
  it("finds the migrations", () => {
    expect(files.length).toBeGreaterThan(10);
  });
  it("none of them inserts into a Take or review table", () => {
    const hits = files.filter((f) => INSERT_REVIEW.test(stripSql(readFileSync(join(dir, f), "utf8"))));
    expect(hits).toEqual([]);
  });
  it("the local seed file inserts nothing about Takes or reviews", () => {
    expect(INSERT_REVIEW.test(stripSql(readFileSync(join(REPO, "supabase", "seed.sql"), "utf8")))).toBe(false);
  });
  it("the check would notice one", () => {
    expect(INSERT_REVIEW.test("insert into public.takes (id) values (1);")).toBe(true);
    expect(INSERT_REVIEW.test("INSERT INTO place_review_excerpts select 1;")).toBe(true);
    expect(INSERT_REVIEW.test(stripSql("-- insert into takes\ninsert into public.cities values (1);"))).toBe(false);
    expect(INSERT_REVIEW.test("insert into public.discovery_takedowns (target) values (1);")).toBe(false);
  });
});
