/**
 * Loads the seed SQL into a throwaway Postgres to prove it runs: syntax,
 * casts, insert order and foreign keys.
 *
 * The real schema is B08's job, so this builds a "shadow" schema from the
 * fixture rows themselves (column types from the values, foreign keys from
 * column names). PostGIS is stubbed when it is not installed.
 *
 *   npm run check:sql -- "postgres://postgres@localhost:5433/postgres"
 *   npm run check:sql -- --print   (only prints the shadow schema)
 *
 * It creates and drops its own database, named fixtures_check.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TABLE_ORDER, toSql } from "../sql.js";
import { buildWorld, type Tables } from "../world.js";

const FK: Record<string, string> = {
  place_id: "places", user_id: "users", plan_id: "plans", crew_id: "crews", area_id: "areas", city_id: "cities",
  category_id: "categories", source_id: "sources", event_id: "events", booking_id: "bookings", menu_id: "menus",
  pitch_id: "pitches", series_id: "event_series", square_up_id: "square_ups", tag_id: "tags", parent_id: "categories",
  organiser_id: "users", author_id: "users", payer_id: "users", requested_by: "users", created_by: "users",
  follower_id: "users", followed_id: "users", host_id: "users", claimed_by: "users", submitter_user_id: "users",
  winning_pitch_id: "pitches", approval_id: "user_approvals", linked_event_id: "events", usual_place_id: "places",
  home_area_id: "areas", pitched_by_user_id: "users", author_user_id: "users",
};

/** Tables keyed by another table's id instead of their own. */
const KEY: Partial<Record<keyof Tables, string>> = {
  place_stats: "place_id", user_profiles: "user_id", user_sensitive: "user_id", taste_profiles: "user_id", party_details: "plan_id",
};

function typeOf(literal: string): string {
  if (literal === "TRUE" || literal === "FALSE") return "boolean";
  if (literal.endsWith("::uuid")) return "uuid";
  if (literal.endsWith("::uuid[]")) return "uuid[]";
  if (literal.endsWith("::text[]")) return "text[]";
  if (literal.endsWith("::jsonb")) return "jsonb";
  if (literal.endsWith("::geography") || literal.startsWith("ST_GeogFromText")) return "geography";
  if (/^-?\d+(\.\d+)?$/.test(literal)) return "numeric";
  return "text";
}

export function shadowSchema(sql: string): string {
  const cols = new Map<string, Map<string, string>>();
  const re = /INSERT INTO (\w+) \(([^)]*)\) VALUES\n([\s\S]*?);\n/g;
  for (const m of sql.matchAll(re)) {
    const table = m[1]!;
    const names = m[2]!.split(", ");
    const firstRows = m[3]!.split("\n").slice(0, 400);
    const types = cols.get(table) ?? new Map<string, string>();
    for (const line of firstRows) {
      const values = splitValues(line.trim().replace(/^\(/, "").replace(/\),?$/, ""));
      values.forEach((v, i) => {
        const name = names[i]!;
        if (v !== "NULL" && !types.has(name)) types.set(name, typeOf(v));
      });
    }
    for (const n of names) if (!types.has(n)) types.set(n, FK[n] || n.endsWith("_id") ? "uuid" : "text");
    cols.set(table, types);
  }
  const out = [
    "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN",
    "  CREATE DOMAIN geography AS text;",
    "  CREATE FUNCTION ST_MakePoint(float8, float8) RETURNS text LANGUAGE sql AS 'SELECT ''POINT('' || $1 || '' '' || $2 || '')''';",
    "  CREATE FUNCTION ST_SetSRID(text, int) RETURNS text LANGUAGE sql AS 'SELECT $1';",
    "  CREATE FUNCTION ST_GeogFromText(text) RETURNS text LANGUAGE sql AS 'SELECT $1';",
    "ELSE CREATE EXTENSION postgis; END IF; END $$;",
  ];
  for (const table of TABLE_ORDER) {
    const types = cols.get(table);
    if (!types) continue;
    const key = KEY[table] ?? "id";
    const defs = [...types].map(([n, t]) => {
      const fk = FK[n] && FK[n] !== table && cols.has(FK[n]!) ? ` REFERENCES ${FK[n]}(${KEY[FK[n] as keyof Tables] ?? "id"})` : "";
      return `  ${n} ${n === key ? "uuid PRIMARY KEY" : t}${n === key ? "" : fk}`;
    });
    out.push(`CREATE TABLE ${table} (\n${defs.join(",\n")}\n);`);
  }
  return out.join("\n") + "\n";
}

/** Split a VALUES row on top-level commas (outside quotes and brackets). */
function splitValues(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inQ = false;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (inQ) {
      cur += c;
      if (c === "'" && s[i + 1] === "'") cur += s[++i];
      else if (c === "'") inQ = false;
      continue;
    }
    if (c === "'") inQ = true;
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const sql = toSql(buildWorld());
  const schema = shadowSchema(sql);
  if (args.includes("--print")) {
    process.stdout.write(schema);
    return;
  }
  const url = args[0] ?? process.env.FIXTURES_DATABASE_URL;
  if (!url) throw new Error("give a Postgres URL (a throwaway server) or set FIXTURES_DATABASE_URL");
  const dir = mkdtempSync(join(tmpdir(), "fixtures-sql-"));
  writeFileSync(join(dir, "schema.sql"), schema);
  writeFileSync(join(dir, "seed.sql"), sql);
  const psql = (target: string, ...rest: string[]) => execFileSync("psql", [target, "-v", "ON_ERROR_STOP=1", "-q", ...rest], { stdio: ["ignore", "pipe", "inherit"] }).toString();
  psql(url, "-c", "DROP DATABASE IF EXISTS fixtures_check", "-c", "CREATE DATABASE fixtures_check");
  const db = url.replace(/\/[^/?]*(\?|$)/, "/fixtures_check$1");
  try {
    psql(db, "-f", join(dir, "schema.sql"));
    psql(db, "-f", join(dir, "seed.sql"));
    const counts = psql(db, "-At", "-c", "SELECT (SELECT count(*) FROM places) || ' places, ' || (SELECT count(*) FROM events) || ' events, ' || (SELECT count(*) FROM users) || ' people, ' || (SELECT count(*) FROM plans) || ' plans'");
    console.log(`Seed SQL loaded cleanly: ${counts.trim()}`);
  } finally {
    psql(url, "-c", "DROP DATABASE IF EXISTS fixtures_check");
  }
}

if (process.argv[1] && /check-sql\.(ts|js)$/.test(process.argv[1])) main();
