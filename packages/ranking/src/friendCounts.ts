import type { Queryable } from "./db.js";

/**
 * How many of a person's friends are going to, or saved, each place and event in a list
 * (docs/product/20 part 6, the row "Friends going or saving"; docs/product/21 part 9).
 *
 * This is a thin call over `ranking.friend_counts`. The database holds every rule: the viewer's
 * personalisation consent, each friend's own sharing setting, blocks, suspended and deleted accounts,
 * past events and Plans, and the floor of 2. What comes back is counts only. It never holds a person ID,
 * handle or name, and this file never asks for one.
 *
 * Call it with the service key (the ranking schema is not granted to the app roles), with the signed-in
 * person's ID. Signed out, or an empty list, returns nothing and does not touch the database.
 */

/** The two kinds of item a friend can be going to or have saved. */
export type FriendCountKind = "place" | "event";

export interface FriendCountItem {
  kind: FriendCountKind;
  id: string;
}

/** One item with at least 2 friends going or saving. A side under 2 is 0. Never a name or an ID of a person. */
export interface FriendCount {
  kind: FriendCountKind;
  id: string;
  going: number;
  saved: number;
}

/** The most items one call reads (the database stops at the same number). */
export const FRIEND_COUNT_MAX_ITEMS = 500;

/** The least a count may be before it is shown. The database applies it; it is repeated here so a driver or a
 *  future change cannot let a single friend through. */
export const FRIEND_COUNT_FLOOR = 2;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isKind(v: unknown): v is FriendCountKind {
  return v === "place" || v === "event";
}

function key(kind: string, id: string): string {
  return `${kind}:${id.toLowerCase()}`;
}

/** The items worth asking about: known kinds, real IDs, each once, at most FRIEND_COUNT_MAX_ITEMS. */
function cleanItems(items: readonly FriendCountItem[]): FriendCountItem[] {
  const seen = new Set<string>();
  const out: FriendCountItem[] = [];
  for (const it of items) {
    if (out.length >= FRIEND_COUNT_MAX_ITEMS) break;
    if (!it || !isKind(it.kind) || typeof it.id !== "string" || !UUID.test(it.id)) continue;
    const k = key(it.kind, it.id);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ kind: it.kind, id: it.id.toLowerCase() });
  }
  return out;
}

function count(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : 0;
  return Number.isFinite(n) && n >= FRIEND_COUNT_FLOOR ? Math.floor(n) : 0;
}

/**
 * Friend counts for a list of places and events, for one signed-in person.
 *
 * - `viewerId` null, undefined or empty (signed out) gives `[]` with no query.
 * - An empty list, or a list with nothing valid in it, gives `[]` with no query.
 * - The answer holds only items that were asked about, only the four fields below, and only rows where at
 *   least one count reaches 2. A row the database should not have sent is dropped here too.
 * - With the person's personalisation consent off or never answered, the database returns nothing, so this
 *   returns `[]`. Callers do not need to check consent themselves.
 *
 * `at` is the moment the counts are for (it decides which events and Plans are past); it defaults to now.
 */
export async function readFriendCounts(
  db: Queryable,
  viewerId: string | null | undefined,
  items: readonly FriendCountItem[],
  at: Date = new Date(),
): Promise<FriendCount[]> {
  if (typeof viewerId !== "string" || viewerId === "") return [];
  const asked = cleanItems(items);
  if (asked.length === 0) return [];
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new Error("readFriendCounts needs a valid time");

  // One-word column names, so drivers that rename snake_case columns (the API's) read them the same.
  const { rows } = await db.query<{ kind: unknown; id: unknown; going: unknown; saved: unknown }>(
    "select kind, id, going, saved from ranking.friend_counts($1::uuid, $2::jsonb, $3::timestamptz)",
    [viewerId, JSON.stringify(asked), at.toISOString()],
  );

  const wanted = new Set(asked.map((a) => key(a.kind, a.id)));
  const seen = new Set<string>();
  const out: FriendCount[] = [];
  for (const r of rows) {
    if (!isKind(r.kind) || typeof r.id !== "string") continue;
    const k = key(r.kind, r.id);
    if (!wanted.has(k) || seen.has(k)) continue;
    const going = count(r.going);
    const saved = count(r.saved);
    if (going === 0 && saved === 0) continue;
    seen.add(k);
    // Built field by field: whatever else a row carries never leaves this function.
    out.push({ kind: r.kind, id: r.id, going, saved });
  }
  return out;
}
