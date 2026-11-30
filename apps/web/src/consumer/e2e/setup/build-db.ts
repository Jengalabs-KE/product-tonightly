// Builds the web app's own test database on the shared local Postgres server and fills it with the
// made-up Nairobi from @tonightly/fixtures (places and events, moved so "tonight" is today).
//
// The shared `postgres` database is never touched: other sessions reset it at any time. The schema
// comes from apps/api/scripts/test-db.sh (every migration, in order); the rows are mapped from the
// fixture world onto the real tables here, because the fixtures' own SQL targets a shadow schema.
//
// Usage: pnpm --filter @tonightly/web e2e:db      (about 15 s)
//        WEB_TEST_DB=other pnpm --filter @tonightly/web e2e:db
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWorld, middayAnchor } from "@tonightly/fixtures";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../..");
const DB = process.env.WEB_TEST_DB ?? "tonightly_web_test";
const CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_tonightly";

if (!/^[a-z_][a-z0-9_]{2,40}$/.test(DB) || DB === "postgres") throw new Error("WEB_TEST_DB must be a plain name and not 'postgres'");

const lit = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
const arr = (xs: readonly string[]) => (xs.length ? `array[${xs.map(lit).join(",")}]::text[]` : "'{}'::text[]");
const point = (p: { lat: number; lng: number } | null | undefined) =>
  p ? `extensions.st_setsrid(extensions.st_makepoint(${p.lng}, ${p.lat}), 4326)::extensions.geography` : "null";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** Fixture hours {"mon": [["08:00","22:00"]]} → the API's {"0": ["08:00-22:00"]} (0 = Monday). */
function hours(h: unknown): Record<string, string[]> | null {
  if (!h || typeof h !== "object") return null;
  const out: Record<string, string[]> = {};
  DAYS.forEach((d, i) => {
    const ranges = (h as Record<string, unknown>)[d];
    if (Array.isArray(ranges)) out[String(i)] = ranges.map((r) => (Array.isArray(r) ? `${r[0]}-${r[1]}` : String(r)));
  });
  return Object.keys(out).length ? out : null;
}

function psql(sql: string) {
  const r = spawnSync("docker", ["exec", "-i", CONTAINER, "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB], { input: sql, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`psql failed: ${r.stderr}`);
}

export function buildDb(anchor = new Date()) {
  const t0 = Date.now();
  const built = spawnSync("bash", [resolve(ROOT, "apps/api/scripts/test-db.sh")], { env: { ...process.env, TEST_DB_NAME: DB }, encoding: "utf8" });
  if (built.status !== 0) throw new Error(`test-db.sh failed: ${built.stderr || built.stdout}`);

  const world = buildWorld({ anchor: middayAnchor(anchor) });
  const t = world.tables as unknown as Record<string, Array<Record<string, unknown>>>;
  const areaSlug = new Map((t.areas ?? []).map((a) => [a.id as string, a.slug as string]));
  const cityRef = "(select id from public.cities where slug = 'nairobi')";
  const areaRef = (id: unknown) => (typeof id === "string" && areaSlug.get(id) ? `(select id from public.areas where slug = ${lit(areaSlug.get(id))} limit 1)` : "null");

  const lines: string[] = ["begin;"];
  const placeIds = new Set<string>();
  for (const p of t.places ?? []) {
    const loc = p.location as { lat: number; lng: number };
    // Getaways sit outside Nairobi: keep them out of the city's search.
    const inCity = p.category !== "getaways";
    placeIds.add(p.id as string);
    lines.push(
      `insert into public.places (id, name, category, subcategory, location, address, locality, country, phone, whatsapp, website, instagram, hours, price_band,
        price_per_head_minor, currency, booking_method, group_capacity, age_limit, description, status, listing_status, confidence, last_verified, first_seen,
        last_seen, opens_on, city_id, area_id, source_ids)
       values (${lit(p.id)}, ${lit(p.name)}, ${lit(p.category)}, ${lit(p.subcategory)}, ${point(loc)}, ${lit(p.address)}, ${lit(inCity ? "Nairobi" : null)}, 'KE',
        ${lit(p.phone)}, ${lit(p.whatsapp_number)}, ${lit(p.website)}, ${lit(p.instagram_handle)}, ${lit(hours(p.hours))}, ${lit(p.price_band)},
        ${lit(p.price_per_head_minor)}, ${lit(p.currency)}, ${lit(p.booking_method)}, ${lit(p.group_capacity)}, ${lit(p.age_limit)}, ${lit(p.description)},
        ${lit(p.status)}, ${lit(p.listing_status)}, ${lit(p.confidence)}, ${lit(p.last_verified)}, ${lit(p.first_seen)}, ${lit(p.last_seen)}, ${lit(p.opens_on)},
        ${inCity ? cityRef : "null"}, ${areaRef(p.area_id)}, ${lit({ fixture: p.fixture_key })});`,
    );
  }
  for (const e of t.events ?? []) {
    const placeId = typeof e.place_id === "string" && placeIds.has(e.place_id) ? e.place_id : null;
    lines.push(
      `insert into public.events (id, place_id, title, category, description, starts_at, ends_at, ticket_url, currency, first_seen, last_seen, city_id,
        subcategories, venue_text, venue_location, time_zone, price_tiers, price_from_minor, organiser_name, performers, age_limit, dress_code, status,
        listing_status, label, confidence, last_checked)
       values (${lit(e.id)}, ${lit(placeId)}, ${lit(e.title)}, ${lit(e.category === "other" ? "events" : e.category)}, ${lit(e.description)}, ${lit(e.starts_at)},
        ${lit(e.ends_at)}, ${lit(e.ticket_url)}, ${lit(e.currency)}, ${lit(e.first_seen)}, ${lit(e.first_seen)}, ${cityRef}, ${arr((e.subcategories as string[]) ?? [])},
        ${lit(e.venue_text ?? (placeId ? null : "Nairobi"))}, ${point(e.location as { lat: number; lng: number } | null)}, ${lit(e.time_zone ?? "Africa/Nairobi")},
        ${lit(e.price_tiers ?? [])}, ${lit(e.price_from_minor)}, ${lit(e.organiser)}, ${arr((e.performers as string[]) ?? [])}, ${lit(e.age_limit)},
        ${lit(e.dress_code)}, ${lit(e.status)}, ${lit(e.listing_status)}, ${lit(e.label)}, ${lit(e.confidence)}, ${lit(e.last_checked)});`,
    );
  }
  lines.push("commit;");
  psql(lines.join("\n"));
  return { db: DB, places: t.places?.length ?? 0, events: t.events?.length ?? 0, ms: Date.now() - t0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = buildDb();
  console.log(`Built ${r.db}: ${r.places} places, ${r.events} events (${Math.round(r.ms / 100) / 10} s).`);
}
