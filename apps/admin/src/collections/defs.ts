import { z } from "zod";
import { parseTomlTables, type TomlTable } from "./toml.ts";

/**
 * The rules of a collection, as ops/collections/collections.toml states them. The file is the
 * founder's; the console reads it only to load the rules into the database (the founder's
 * "Load the rules" button). From then on the database holds them and enforces them.
 */

/** The `never` rules the database can read from a venue's own fields. Anything else is confirmed by a person. */
export const NEVER_CHECKS = ["walk_in_only", "adults_only", "alcohol_main", "club"] as const;
export type NeverCheck = (typeof NEVER_CHECKS)[number];

/** The exact wording in collections.toml → the check that reads it. A rule not listed here is a person's call. */
export const NEVER_CHECK_BY_TEXT: Readonly<Record<string, NeverCheck>> = {
  "walk-in only": "walk_in_only",
  "18+ venues (decision #6)": "adults_only",
  "venues whose main business is alcohol": "alcohol_main",
  "clubs that open after 22:00 only": "club",
};

export const neverRule = z.object({ text: z.string().trim().min(1), check: z.enum(NEVER_CHECKS).nullable() });
export type NeverRule = z.infer<typeof neverRule>;

export const collectionDef = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(1).max(80),
  occasion: z.string().trim().min(1),
  promise: z.string().default(""),
  kind: z.enum(["places", "events"]),
  min_items: z.number().int().min(1),
  max_items: z.number().int().min(1),
  recheck_days: z.number().int().min(1),
  must: z.array(z.string().min(1)).default([]),
  prefer: z.array(z.string()).default([]),
  never: z.array(neverRule).default([]),
  spread: z.string().default(""),
  publish_by: z.string().default(""),
});
export type CollectionDef = z.infer<typeof collectionDef>;

function str(t: TomlTable, key: string): string {
  const v = t[key];
  if (typeof v !== "string") throw new Error(`collections.toml: ${String(t.id ?? "?")} needs ${key} as text`);
  return v;
}
function int(t: TomlTable, key: string): number {
  const v = t[key];
  if (typeof v !== "number") throw new Error(`collections.toml: ${String(t.id ?? "?")} needs ${key} as a number`);
  return v;
}
function list(t: TomlTable, key: string): string[] {
  const v = t[key];
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Error(`collections.toml: ${String(t.id ?? "?")} needs ${key} as a list`);
  return v;
}

/** The text of collections.toml → one rule set per `[[collection]]`. Refuses a file it cannot read whole. */
export function parseCollections(source: string): CollectionDef[] {
  const defs = parseTomlTables(source, "collection").map((t) =>
    collectionDef.parse({
      slug: str(t, "id"),
      title: str(t, "title"),
      occasion: str(t, "occasion"),
      promise: typeof t.promise === "string" ? t.promise : "",
      kind: str(t, "kind"),
      min_items: int(t, "min_items"),
      max_items: int(t, "max_items"),
      recheck_days: int(t, "recheck_days"),
      must: list(t, "must"),
      prefer: list(t, "prefer"),
      never: list(t, "never").map((text) => ({ text, check: NEVER_CHECK_BY_TEXT[text] ?? null })),
      spread: typeof t.spread === "string" ? t.spread : "",
      publish_by: typeof t.publish_by === "string" ? t.publish_by : "",
    }),
  );
  const seen = new Set<string>();
  for (const d of defs) {
    if (seen.has(d.slug)) throw new Error(`collections.toml: ${d.slug} is listed twice`);
    seen.add(d.slug);
    if (d.max_items < d.min_items) throw new Error(`collections.toml: ${d.slug} has a maximum below its minimum`);
  }
  return defs;
}

/** True when two rule sets say the same thing (used to tell the founder the file has moved on from the database). */
export function sameRules(a: CollectionDef, b: CollectionDef): boolean {
  return JSON.stringify(collectionDef.parse(a)) === JSON.stringify(collectionDef.parse(b));
}
