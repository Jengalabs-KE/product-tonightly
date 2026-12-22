#!/usr/bin/env node
// PF44: how many places have opening hours and a rating, by area and kind, from which source and how old.
// Read only. Run again after the first data fill (PF16):
//
//   node scripts/coverage-hours-ratings.mjs                          the tables, from staging, as markdown
//   node scripts/coverage-hours-ratings.mjs --json                   the same numbers as JSON
//   node scripts/coverage-hours-ratings.mjs --export-places FILE     the places, for the OpenStreetMap what-if
//                                                                    (scripts/coverage-hours-ratings.osm.py)
// Options: --db NAME (default tonightly_staging), --city SLUG (default nairobi). The database is reached
// through `docker exec` into the server's Postgres container (SUPABASE_DB_CONTAINER), so no password is
// read or written here.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const NAME = /^[a-z][a-z0-9_-]{1,62}$/;

/** Runs one of the SQL files in a read-only transaction and returns its JSON object. */
export function query(file, { db = "tonightly_staging", city = "nairobi" } = {}) {
  if (!NAME.test(db) || !NAME.test(city)) throw new Error("the database and city are plain names");
  const container = process.env.SUPABASE_DB_CONTAINER || "supabase_db_tonightly";
  const sql = `begin transaction read only;\n${readFileSync(join(HERE, file), "utf8")}\ncommit;\n`;
  const out = execFileSync(
    "docker",
    ["exec", "-i", "-e", "PGOPTIONS=-c default_transaction_read_only=on", container,
      "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-v", `city=${city}`, "-U", "postgres", "-d", db],
    { input: sql, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  return JSON.parse(out);
}

const n = (x) => x.toLocaleString("en-GB");
const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "-");

/** Adds up the cells that pass `keep`: places, hours, ratings, their sources and ages. */
export function total(cells, keep = () => true) {
  const sum = { places: 0, hours: 0, rating: 0, hoursSources: {}, ratingSources: {}, hoursDays: [], ratingDays: [] };
  for (const c of cells.filter(keep)) {
    sum.places += c.places;
    sum.hours += c.hours;
    sum.rating += c.rating;
    for (const [k, v] of Object.entries(c.hours_sources)) sum.hoursSources[k] = (sum.hoursSources[k] ?? 0) + v;
    for (const [k, v] of Object.entries(c.rating_sources)) sum.ratingSources[k] = (sum.ratingSources[k] ?? 0) + v;
    for (const d of [c.hours_newest_days, c.hours_oldest_days]) if (d !== null) sum.hoursDays.push(d);
    for (const d of [c.rating_newest_days, c.rating_oldest_days]) if (d !== null) sum.ratingDays.push(d);
  }
  return sum;
}

const sources = (map) => Object.entries(map).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${n(v)}`).join(", ") || "none";
const ages = (days) => (days.length ? `${Math.min(...days)} to ${Math.max(...days)} days` : "-");

function summary(first, rows, cells, field) {
  const head = `| ${first} | Places | With hours | Hours from | Hours age | With a rating | Rating from | Rating age |`;
  const line = (label, t) =>
    `| ${label} | ${n(t.places)} | ${n(t.hours)} (${pct(t.hours, t.places)}) | ${sources(t.hoursSources)} | ${ages(t.hoursDays)} | ` +
    `${n(t.rating)} (${pct(t.rating, t.places)}) | ${sources(t.ratingSources)} | ${ages(t.ratingDays)} |`;
  return [head, "| --- | ---: | ---: | --- | --- | ---: | --- | --- |",
    ...rows.map((r) => line(r.name, total(cells, (c) => c[field] === r.key))),
    line("**All**", total(cells))].join("\n");
}

/** Areas down, kinds across; each cell is "with hours / with a rating / places". */
export function grid(report) {
  const kinds = report.kinds ?? [];
  const cell = (t) => `${n(t.hours)} / ${n(t.rating)} / ${n(t.places)}`;
  return [
    `| Area | ${kinds.map((k) => k.name).join(" | ")} |`,
    `| --- |${kinds.map(() => " ---: |").join("")}`,
    ...report.areas.map((a) =>
      `| ${a.name} | ${kinds.map((k) => cell(total(report.cells, (c) => c.area === a.key && c.kind === k.key))).join(" | ")} |`),
  ].join("\n");
}

export function render(report) {
  const fill = report.events_listed === 0
    ? "Counted before the first fill (PF16): no events are listed yet."
    : `${n(report.events_listed)} live events are listed.`;
  const held = Object.keys(report.ratings_held_not_shown).length ? sources(report.ratings_held_not_shown) : "none";
  return [
    `## Coverage in ${report.city}, counted ${report.counted_at}`,
    "",
    fill,
    `Places the app shows: ${n(report.shown)}. Left out: ${n(report.demo_left_out)} demo venues, ` +
      `${n(report.closed_left_out)} closed for good, ${n(report.everyday_left_out)} everyday places (shops, offices, clinics), ` +
      "which show only when asked for.",
    `Takes on these places: ${n(report.takes)}. Ratings held but not shown on any screen: ${held}.`,
    "",
    "### By area",
    "",
    summary("Area", report.areas, report.cells, "area"),
    "",
    "### By kind of place",
    "",
    summary("Kind", report.kinds ?? [], report.cells, "kind"),
    "",
    "### By area and kind (with hours / with a rating / places)",
    "",
    grid(report),
    "",
  ].join("\n");
}

function main(argv) {
  const opts = {};
  let json = false;
  let exportTo = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--db") opts.db = argv[++i];
    else if (argv[i] === "--city") opts.city = argv[++i];
    else if (argv[i] === "--export-places" && argv[i + 1]) exportTo = argv[++i];
    else throw new Error(`unknown option ${argv[i]}`);
  }
  if (exportTo) {
    const data = query("coverage-hours-ratings.export.sql", opts);
    writeFileSync(exportTo, JSON.stringify(data));
    console.log(`wrote ${data.places.length} places to ${exportTo}`);
    return;
  }
  const report = query("coverage-hours-ratings.sql", opts);
  console.log(json ? JSON.stringify(report, null, 2) : render(report));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
