import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Database-free guard. The pt26 migration replaces ranking.search in full and sorts after ps25's
 * 20261212091000_ps25_freshness.sql, so its copy must carry both sets of changes.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");
const sql = readFileSync(join(dir, "20261212150000_pt26_vibe_tags.sql"), "utf8");
const body = sql.slice(sql.indexOf("create or replace function ranking.search"));
const WINDOW = "(d.starts_at >= ev_from or (ev_explicit and coalesce(d.ends_at, d.starts_at) >= ev_from))";

describe("pt26 ranking.search carries ps25's start-time rule and its own changes", () => {
  it("has ps25's declarations", () => {
    expect(body).toContain("ev_explicit boolean := ranking.as_time(f ->> 'from') is not null;");
    expect(body).toContain("ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at);");
    expect(body).not.toContain("c.at - interval '3 hours'");
  });

  it("has ps25's window in the three event candidate branches and in the event rows step", () => {
    expect(body.split(WINDOW).length - 1).toBe(4);
    expect(body).toContain("and d.starts_at < ev_to\n        and " + WINDOW);
    expect(body).not.toContain("d.starts_at < ev_to and coalesce(d.ends_at, d.starts_at) >= ev_from");
  });

  it("has pt26's vibes, rating and grants", () => {
    expect(body).toContain("vibes text[] := array(select x from unnest(ranking.json_words(f -> 'vibes'))");
    expect(body).toContain("cardinality(vibes) = 0 or not exists (");
    expect(body).toContain("d.tag_slugs @> vibes");
    expect(body).toContain("min_r real :=");
    expect(body).toContain("revoke execute on function ranking.search(uuid, jsonb) from public, anon, authenticated;");
    expect(body).toContain("grant execute on function ranking.search(uuid, jsonb) to service_role;");
  });

  it("has ps13's going-out rule: everyday places come back only with category other", () => {
    expect(body).toContain("everyday boolean := coalesce('other' = any (ranking.json_words(f -> 'categories')), false);");
    // The four `(everyday or ...)` conditions: the meaning-search count and three place candidate branches.
    expect(body.split("(everyday or private.is_going_out(d.category, d.subcategory))").length - 1).toBe(4);
    // The two `case when is_going_out ... else everyday end` conditions: the chip branch and the final filter.
    expect(body).toContain("and case when private.is_going_out(d.category, d.subcategory)\n                   then cardinality(cats) = 0 or d.category = any (cats) else everyday end");
    expect(body).toContain("and case when private.is_going_out(p.category, p.subcategory)\n                 then cardinality(cats) = 0 or p.category = any (cats) else everyday end");
    expect(body.split("else everyday end").length - 1).toBe(2);
    // The old unconditional category tests are gone from those two places.
    expect(body).not.toContain("and (cardinality(cats) = 0 or d.category = any (cats))");
    expect(body).not.toContain("and (cardinality(cats) = 0 or p.category = any (cats))");
    // In all: the rule calls is_going_out six times and nothing else in the function does.
    expect(body.split("private.is_going_out(").length - 1).toBe(6);
  });

  it("going_out leaves everyday places out and is not a filter on its own", () => {
    expect(body).toContain("going_out boolean := coalesce(f ->> 'going_out' = 'true', false);");
    expect(body).toContain("and (not going_out or p.category <> 'other')");
    // Every place candidate branch with a limit has it, so everyday places cannot use up the limit.
    expect((body.match(/not going_out or d\.category <> 'other'/g) ?? []).length).toBeGreaterThanOrEqual(6);
    const placeOnly = body.slice(body.indexOf("place_only boolean"), body.indexOf("has_filters boolean;"));
    expect(placeOnly).not.toContain("going_out");
    const hasFilters = body.slice(body.indexOf("has_filters := "), body.indexOf("words := array"));
    expect(hasFilters).not.toContain("going_out");
  });
});
