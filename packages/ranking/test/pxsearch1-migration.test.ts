import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Database-free guard. The pxsearch1 migration replaces ranking.search in full, so its copy must carry
 * what the earlier steps gave it, and every place filter must stand before the cuts. What the lists
 * hold is tested on the database (supabase/tests/pxsearch1_filters_before_cut_test.sql).
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");
const sql = readFileSync(join(dir, "20261224090700_pxsearch1_01_filters_before_cut.sql"), "utf8");
const body = sql.slice(sql.indexOf("create or replace function ranking.search"));
/** Without the comments. */
const code = body.replace(/--.*$/gm, "");
const between = (from: string, to: string) => code.slice(code.indexOf(from), code.indexOf(to));

describe("pxsearch1 ranking.search", () => {
  it("cuts nothing before the filters, and filters nothing after the cuts", () => {
    expect(between("with cand as (", "ok as materialized (")).not.toMatch(/\blimit\b/);
    const ok = between("ok as materialized (", "fit as (");
    for (const f of ["bookable", "max_price", "max_band", "min_r", "open_at", "max_travel", "tags_all", "vibes", "area_ids", "subs", "cats", "want_diets", "want_free", "radius_m", "exclude_ids", "listing_status", "closed_permanently", "place_breaks", "going_out"]) expect(ok).toContain(f);
    expect(between("rows as materialized (", "final as (")).not.toMatch(/\n\s+where /);
  });

  it("gives every cut an end to its order, so the rows kept are the same each time", () => {
    const fit = between("fit as (", "rows as materialized (");
    const orders = fit.match(/order by [\s\S]*?\blimit\b/g) ?? [];
    expect(orders).toHaveLength(4);
    for (const o of orders) expect(o).toMatch(/o\.place_id\s+limit$/);
    expect(fit).toMatch(/order by o\.by_words desc, o\.location operator\(extensions\.<->\) c\.origin, o\.place_id/);
  });

  it("takes an event's travel limit before the 60 closest in meaning are counted", () => {
    const events = code.slice(code.indexOf("from ranking.event_docs d"));
    const rows = events.slice(0, events.indexOf("final as ("));
    expect(rows).toContain("max_travel is null");
    expect(events.slice(events.indexOf("final as ("))).not.toContain("max_travel");
  });

  it("carries the event window (ps25), the going-out rule (ps13), the 18+ line (pxanyage) and the rights", () => {
    expect(body.split("(d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))").length - 1).toBe(5);
    expect(body).toContain("then cardinality(cats) = 0 or p.category = any (cats) else everyday end");
    expect(body).toContain("ranking.age_flag(greatest((x.e).age_limit, (x.e).venue_age_limit)),");
    expect(body).not.toContain("then 'adults_only' end");
    expect(body).toContain("revoke execute on function ranking.search(uuid, jsonb) from public, anon, authenticated;");
    expect(body).toContain("grant execute on function ranking.search(uuid, jsonb) to service_role;");
  });
});
