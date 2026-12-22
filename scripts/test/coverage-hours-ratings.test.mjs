// PF44: the coverage query and the OpenStreetMap what-if, on made-up rows.
//
//   node --test scripts/test/coverage-hours-ratings.test.mjs
//
// The database part builds its own throwaway database from every migration (apps/api/scripts/test-db.sh)
// on the local Postgres container, and drops it at the end. It never touches another database. Without
// Docker and that container the database tests are skipped, and say so.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { query, render, total } from "../coverage-hours-ratings.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONTAINER = process.env.SUPABASE_DB_CONTAINER || "supabase_db_tonightly";
const DB = `tonightly_pf44_cov_${process.pid}`;

const hasDb = (() => {
  try {
    execFileSync("docker", ["inspect", CONTAINER], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const psql = (db, sql) =>
  execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db],
    { input: sql, encoding: "utf8" });

describe("the tables", () => {
  const cell = (over) => ({
    area: "westlands", kind: "food", places: 4, hours: 0, hours_sources: {}, hours_newest_days: null, hours_oldest_days: null,
    rating: 0, rating_sources: {}, rating_newest_days: null, rating_oldest_days: null, ...over,
  });
  const report = {
    city: "Nairobi", counted_at: "2026-12-22 23:00 Africa/Nairobi", events_listed: 0, shown: 9, demo_left_out: 2,
    closed_left_out: 1, everyday_left_out: 3, takes: 0, ratings_held_not_shown: {},
    areas: [{ key: "westlands", name: "Westlands" }, { key: "_rest", name: "Rest" }], kinds: [{ key: "food", name: "Food" }],
    cells: [
      cell({ hours: 1, hours_sources: { OpenStreetMap: 1 }, hours_newest_days: 3, hours_oldest_days: 3 }),
      cell({ area: "_rest", places: 5, hours: 2, hours_sources: { OpenStreetMap: 2 }, hours_newest_days: 0, hours_oldest_days: 40 }),
    ],
  };

  it("adds cells up, with every source and the oldest and newest age", () => {
    const t = total(report.cells);
    assert.deepEqual([t.places, t.hours, t.hoursSources], [9, 3, { OpenStreetMap: 3 }]);
    assert.deepEqual([Math.min(...t.hoursDays), Math.max(...t.hoursDays)], [0, 40]);
  });

  it("says when the first fill has not run, and how many demo venues were left out", () => {
    const text = render(report);
    assert.match(text, /Counted before the first fill \(PF16\)/);
    assert.match(text, /Left out: 2 demo venues/);
    assert.match(text, /\| Westlands \| 4 \| 1 \(25%\) \| OpenStreetMap 1 \| 3 to 3 days \| 0 \(0%\) \| none \| - \|/);
    assert.match(text, /\| Westlands \| 1 \/ 0 \/ 4 \|/);
    assert.doesNotMatch(render({ ...report, events_listed: 12 }), /before the first fill/);
  });
});

describe("on a throwaway database", { skip: hasDb ? false : `no ${CONTAINER} container` }, () => {
  let dir;
  let report;

  // Made-up places. [name, category, subcategory, area slug or null, lng, lat, status, listing]
  const PLACES = [
    ["Made Up Cafe", "food", "cafe", "westlands", 36.805, -1.265, "open", "live"],
    ["Made Up Grill", "food", "restaurant", "westlands", 36.81, -1.268, "open", "live"],
    ["Made Up Bar", "drinks", "bar", "kilimani", 36.785, -1.29, "open", "live"],
    ["Made Up Lounge", "drinks", "bar", "kilimani", 36.79, -1.292, "open", "live"],
    ["Made Up Far Cafe", "food", "cafe", null, 36.66, -1.44, "unverified", "live"],
    ["Made Up Shop", "other", "shop", "westlands", 36.806, -1.266, "open", "live"],
    ["Made Up Closed", "food", "restaurant", "westlands", 36.807, -1.267, "closed_permanently", "live"],
    ["Made Up Table (demo)", "food", "restaurant", "westlands", 36.808, -1.263, "open", "live"],
    ["Made Up Hidden", "food", "restaurant", "westlands", 36.809, -1.262, "open", "hidden"],
  ];
  const place = (name) => `(select id from public.places where name = '${name}')`;
  const source = (key) => `(select id from public.sources where key = '${key}')`;
  const week = JSON.stringify({ 0: ["09:00-17:00"], 4: ["18:00-02:00"] });
  const hoursValue = (name, key, value, daysOld) => `
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at)
    select ${place(name)}, 'hours', '${value}'::jsonb, id, licence_class, now() - interval '${daysOld} days 1 hour'
      from public.sources where key = '${key}';
    select private.recompute_place_fields(${place(name)}, '{}', false);`;

  before(() => {
    execFileSync("bash", [join(ROOT, "apps/api/scripts/test-db.sh")], { env: { ...process.env, TEST_DB_NAME: DB }, stdio: "pipe" });
    const rows = PLACES.map(([name, category, sub, area, lng, lat, status, listing]) => `
      insert into public.places (name, category, subcategory, location, status, listing_status, city_id, area_id, website, source_ids)
      select '${name}', '${category}', '${sub}', extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat}), 4326)::extensions.geography,
             '${status}', '${listing}', c.id,
             ${area ? `(select id from public.areas where city_id = c.id and slug = '${area}')` : "null"},
             ${name === "Made Up Lounge" ? "'https://www.lounge.example'" : "null"},
             jsonb_build_object('overture', '${name}')
        from public.cities c where c.slug = 'nairobi';`).join("\n");
    psql(DB, `
      ${rows}
      insert into public.sources (key, type, name, url_or_handle, licence_class) values
        ('made-up-vendor', 'vendor', 'Made-up vendor', 'https://vendor.example', 'vendor'),
        ('made-up-site', 'site', 'Made-up site', 'https://site.example', 'public_page');
      ${hoursValue("Made Up Cafe", "osm", week, 10)}
      -- Special days only: no week, so the screens say the hours are not known.
      ${hoursValue("Made Up Bar", "osm", JSON.stringify({ special: [{ date: "2026-12-25", ranges: [] }] }), 2)}
      -- Hours from a source that is then switched off: not shown, not counted.
      ${hoursValue("Made Up Far Cafe", "made-up-site", week, 1)}
      update public.sources set paused = true where key = 'made-up-site';
      -- Hours on places that must be left out.
      ${hoursValue("Made Up Shop", "osm", week, 1)}
      ${hoursValue("Made Up Table (demo)", "osm", week, 1)}
      insert into public.demo_venues (place_id, script, added_by) values (${place("Made Up Table (demo)")}, 'confirms', 'seed');
      -- Ratings: our own needs 5 Takes; the outside one needs the vendor switch; a partner's is held, not shown.
      insert into public.place_stats (place_id, tonightly_rating, take_count) values
        (${place("Made Up Bar")}, 4.2, 5), (${place("Made Up Lounge")}, 5.0, 2);
      update public.app_config set value = 'true' where key = 'vendor_sources' and scope = 'global';
      insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of) values
        (${place("Made Up Grill")}, ${source("made-up-vendor")}, 4.1, 80, current_date - 3),
        (${place("Made Up Cafe")}, ${source("partner")}, 3.9, 10, current_date - 3);
    `);
    report = query("coverage-hours-ratings.sql", { db: DB });
    dir = mkdtempSync(join(tmpdir(), "pf44-"));
  });

  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    execFileSync("docker", ["exec", CONTAINER, "psql", "-X", "-q", "-U", "supabase_admin", "-d", "postgres",
      "-c", `drop database if exists ${DB} with (force)`]);
  });

  const at = (area, kind) => report.cells.find((c) => c.area === area && c.kind === kind);

  it("counts only places the app shows, and says how many it left out", () => {
    assert.equal(report.shown, 5);
    assert.deepEqual([report.demo_left_out, report.closed_left_out, report.everyday_left_out], [1, 1, 1]);
    assert.equal(at("westlands", "food").places, 2);
    assert.equal(at("_rest", "food").places, 1);
    assert.equal(at("kilimani", "drinks").places, 2);
  });

  it("counts hours the screens can read, with their source and age", () => {
    assert.deepEqual([at("westlands", "food").hours, at("westlands", "food").hours_sources], [1, { OpenStreetMap: 1 }]);
    assert.deepEqual([at("westlands", "food").hours_newest_days, at("westlands", "food").hours_oldest_days], [10, 10]);
    assert.equal(at("kilimani", "drinks").hours, 0, "special days alone are not opening hours");
    assert.equal(at("_rest", "food").hours, 0, "a switched-off source does not count");
  });

  it("counts only ratings the app shows: enough Takes, or the outside tile", () => {
    assert.deepEqual([at("kilimani", "drinks").rating, at("kilimani", "drinks").rating_sources], [1, { "Plansy Takes": 1 }]);
    assert.equal(at("westlands", "food").rating, 1);
    assert.deepEqual(at("westlands", "food").rating_sources, { "Google (Made-up vendor)": 1 });
    assert.equal(at("westlands", "food").rating_newest_days, 3);
    assert.deepEqual(report.ratings_held_not_shown, { "Partner feeds (unspecified)": 1 });
  });

  it("works out what OpenStreetMap would add, and writes nothing", () => {
    const data = query("coverage-hours-ratings.export.sql", { db: DB });
    const node = (id, name, lng, lat, hours, amenity = "restaurant") =>
      ({ type: "node", id, lat, lon: lng, tags: { name, amenity, ...(hours ? { opening_hours: hours } : {}) } });
    writeFileSync(join(dir, "places.json"), JSON.stringify(data));
    writeFileSync(join(dir, "osm.json"), JSON.stringify({
      osm3s: { timestamp_osm_base: "2026-12-22T00:00:00Z" },
      elements: [
        node(1, "Made Up Grill", 36.81, -1.268, "Mo-Su 08:00-22:00"), // same place, readable hours
        node(2, "Made Up Lounge", 36.79, -1.292, "10:00-23:00", "bar"), // times with no days
        node(3, "Brand New Spot", 36.67, -1.43, "Mo-Fr 09:00-17:00"), // not one of ours
        node(4, "Another New Spot", 36.68, -1.42, null),
      ],
    }));
    const before = psql(DB, "select count(*) from public.place_field_values");
    const out = JSON.parse(execFileSync("python3",
      ["-I", "-B", join(ROOT, "scripts/coverage-hours-ratings.osm.py"), "count", join(dir, "places.json"), join(dir, "osm.json")],
      { encoding: "utf8" }));
    assert.equal(psql(DB, "select count(*) from public.place_field_values"), before);
    assert.deepEqual([out.osm_venues, out.osm_with_opening_hours_tag, out.osm_with_readable_hours], [4, 3, 2]);
    assert.deepEqual(out.shown_places_that_gain_hours, { total: 1, by_area: { westlands: 1 }, by_kind: { food: 1 } });
    assert.deepEqual(out.new_places_with_hours, { total: 1, by_area: { _rest: 1 }, by_kind: { food: 1 } });
    const daily = out.if_times_with_no_days_meant_every_day;
    assert.equal(daily.osm_with_readable_hours, 3);
    assert.deepEqual(daily.shown_places_that_gain_hours.by_area, { westlands: 1, kilimani: 1 });
    assert.deepEqual(out.shown_places_without_hours_with_own_website, { total: 1, by_area: { kilimani: 1 }, by_kind: { drinks: 1 } });
    assert.equal(out.distinct_websites, 1);
  });
});
