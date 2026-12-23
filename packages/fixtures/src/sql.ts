import type { Tables, World } from "./world.js";

/**
 * Turns the fixture world into SQL inserts for Postgres with PostGIS.
 *
 * Column names follow `plan/02-data-model.md`. B08 writes the real
 * migrations; where its names differ, change `RENAME` below, not the
 * generators. Fixture-only helper fields are dropped (`DROP`).
 */

/** Insert order: every table comes after the tables it points at. */
export const TABLE_ORDER: readonly (keyof Tables)[] = [
  "cities", "areas", "categories", "tags", "sources",
  "users", "user_profiles", "user_sensitive", "taste_profiles", "consents", "staff_roles", "follows",
  "places", "place_external_ids", "place_sources", "place_field_values", "place_ratings_external", "place_review_excerpts",
  "menus", "menu_items", "place_tags", "place_stats", "venue_claims", "venue_staff", "venue_messaging_optins", "deals", "deposit_rules",
  "event_series", "events", "event_sources", "event_submissions",
  "crews", "crew_members",
  "plans", "plan_members", "plan_availability", "plan_private_needs", "pitches", "votes", "plan_results", "plan_messages", "party_details", "party_rsvps",
  "bookings", "booking_events", "booking_messages", "user_approvals",
  "square_ups", "square_up_shares", "payment_intents",
  "takes", "visits", "saves",
];

/** Fields that exist only to help tests. */
const DROP: Partial<Record<keyof Tables, readonly string[]>> = {
  places: ["fixture_key", "category", "area", "tag_slugs", "serves_alcohol", "diet_support", "allergen_data"],
  events: ["fixture_key", "category"],
  users: ["fixture_key"],
  crews: ["fixture_key"],
  plans: ["fixture_key"],
};

/** Column renames where the fixture name is clearer than the likely column name. */
const RENAME: Partial<Record<keyof Tables, Record<string, string>>> = {
  places: { group_capacity: "capacity_for_groups" },
  tags: { group: "tag_group" },
  users: { phone: "phone_plain_fixture" },
};

/** Columns that hold "a user or a named actor" (Tilly, system). Split into `<col>_user_id` and `<col>_kind`. */
const ACTOR: Partial<Record<keyof Tables, string>> = {
  pitches: "pitched_by",
  plan_messages: "author",
};

/** Columns stored as PostGIS geography. */
const POINTS = new Set(["location", "centre", "start_point"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function q(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

type ArrayKind = "json" | "uuid" | "text";

/** One array type per column, so an empty array gets the same type as a full one. */
function arrayKinds(rows: Record<string, unknown>[]): Map<string, ArrayKind> {
  const kinds = new Map<string, ArrayKind>();
  for (const r of rows) {
    for (const [k, v] of Object.entries(r)) {
      if (!Array.isArray(v) || v.length === 0) continue;
      const kind: ArrayKind = v.some((x) => typeof x !== "string") ? "json" : v.every((x) => UUID.test(x as string)) ? "uuid" : "text";
      const prev = kinds.get(k);
      kinds.set(k, prev === "json" || kind === "json" ? "json" : prev === "text" || kind === "text" ? "text" : "uuid");
    }
  }
  return kinds;
}

function literal(col: string, v: unknown, arrayKind: ArrayKind = "text"): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "string") return UUID.test(v) ? `${q(v)}::uuid` : q(v);
  if (POINTS.has(col) && typeof v === "object" && v && "lat" in v && "lng" in v) {
    const p = v as { lat: number; lng: number };
    return `ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326)::geography`;
  }
  if (col === "polygon" && Array.isArray(v)) {
    const ring = (v as [number, number][]).map(([x, y]) => `${x} ${y}`).join(", ");
    return `ST_GeogFromText(${q(`SRID=4326;POLYGON((${ring}))`)})`;
  }
  if (Array.isArray(v) && arrayKind !== "json") {
    const all = v as string[];
    return all.length ? `ARRAY[${all.map(q).join(", ")}]::${arrayKind}[]` : `'{}'::${arrayKind}[]`;
  }
  return `${q(JSON.stringify(v))}::jsonb`;
}

function rowToColumns(table: keyof Tables, row: Record<string, unknown>, kinds: Map<string, ArrayKind>): [string, string][] {
  const drop = new Set(DROP[table] ?? []);
  const rename = RENAME[table] ?? {};
  const actor = ACTOR[table];
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(row)) {
    if (drop.has(k)) continue;
    if (k === actor) {
      const isUser = typeof v === "string" && UUID.test(v);
      out.push([`${k}_user_id`, isUser ? literal(k, v) : "NULL"]);
      out.push([`${k}_kind`, q(isUser ? "user" : String(v))]);
      continue;
    }
    out.push([rename[k] ?? k, literal(k, v, kinds.get(k) ?? "text")]);
  }
  return out;
}

export interface SqlOptions {
  /** Rows per INSERT statement. */
  batch?: number;
  /** Start with TRUNCATE ... CASCADE of every fixture table. For throwaway databases only. */
  truncate?: boolean;
}

export function toSql(world: World, opts: SqlOptions = {}): string {
  const batch = opts.batch ?? 200;
  const parts: string[] = [
    "-- Tonightly fixture seed: one made-up Nairobi.",
    `-- Fixtures version ${world.meta.version}, seed "${world.meta.seed}", anchor ${world.meta.anchor}.`,
    "-- Every venue, person and phone number here is invented. Phone numbers use the fake range +254 000.",
    "-- Built for schema v1 (plan/02-data-model.md). Load into a throwaway database only, never one with testers in it.",
    "-- users.phone_plain_fixture holds the fake number in clear; the loader should encrypt it into users.phone.",
    "",
    "BEGIN;",
    "-- Never beside, or over, testers' data (pt3).",
    "DO $$ BEGIN IF to_regprocedure('private.refuse_if_testers()') IS NOT NULL THEN PERFORM private.refuse_if_testers(); END IF; END $$;",
    "",
  ];
  if (opts.truncate) {
    parts.push(`TRUNCATE ${[...TABLE_ORDER].reverse().join(", ")} CASCADE;`, "");
  }
  for (const table of TABLE_ORDER) {
    const rows = world.tables[table] as unknown as Record<string, unknown>[];
    if (!rows.length) continue;
    parts.push(`-- ${table}: ${rows.length} rows`);
    const kinds = arrayKinds(rows);
    for (let i = 0; i < rows.length; i += batch) {
      const chunk = rows.slice(i, i + batch).map((r) => rowToColumns(table, r, kinds));
      const cols = chunk[0]!.map(([c]) => c);
      for (const r of chunk) {
        const cs = r.map(([c]) => c).join(",");
        if (cs !== cols.join(",")) throw new Error(`rows in ${table} have different columns`);
      }
      parts.push(`INSERT INTO ${table} (${cols.join(", ")}) VALUES`);
      parts.push(chunk.map((r) => `  (${r.map(([, v]) => v).join(", ")})`).join(",\n") + ";");
    }
    parts.push("");
  }
  parts.push("COMMIT;", "");
  return parts.join("\n");
}
