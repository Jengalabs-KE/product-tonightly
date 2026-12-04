import type { Queryable } from "./db.js";

/**
 * How many of a person's friends are going to, or saved, each place and event in a list
 * (docs/product/20 part 6, the row "Friends going or saving"; docs/product/21 part 9).
 *
 * This is a thin call over `ranking.friend_counts`. The database holds every rule: the viewer's
 * personalisation consent, each friend's own sharing setting, blocks, suspended and deleted accounts,
 * past events and Plans, the pool floor (no number until the viewer has 5 friends who share), the follow age
 * (7 days) and the bands. What comes back is counts only. It never holds a person ID, handle or name, and
 * this file never asks for one.
 *
 * A count is a BAND, never an exact number: 0 (fewer than 2 friends), 2 ("at least 2", really 2 to 4) or
 * 5 ("at least 5"). The database does this; this file does it again on what it receives, so a driver or a
 * later change cannot let a 1, 3 or 4 through. The moment is always now: the call takes no time argument,
 * and the database clamps whatever it is given to now give or take 15 minutes.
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

/** One item with friends going or saving. Each side is a band: 0, 2 (at least 2) or 5 (at least 5). Never a name or an ID of a person. */
export interface FriendCount {
  kind: FriendCountKind;
  id: string;
  going: number;
  saved: number;
}

/** The most items one call reads (the database stops at the same number). */
export const FRIEND_COUNT_MAX_ITEMS = 500;

/** The least a count may be before it is shown, and the lowest band. The database applies it; it is repeated
 *  here so a driver or a future change cannot let a single friend through. */
export const FRIEND_COUNT_FLOOR = 2;

/** The top band: 5 means "at least 5". Nothing between 2 and 5, and nothing above 5, is ever shown. */
export const FRIEND_COUNT_TOP = 5;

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

/** The band rule again: under 2 is 0, 2 to 4 is 2, 5 or more is 5. Anything that is not a number is 0. */
function band(v: unknown): 0 | 2 | 5 {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : 0;
  if (!Number.isFinite(n)) return 0;
  const whole = Math.floor(n);
  if (whole >= FRIEND_COUNT_TOP) return 5;
  return whole >= FRIEND_COUNT_FLOOR ? 2 : 0;
}

/**
 * Friend counts for a list of places and events, for one signed-in person.
 *
 * - `viewerId` null, undefined or empty (signed out) gives `[]` with no query.
 * - An empty list, or a list with nothing valid in it, gives `[]` with no query.
 * - The answer holds only items that were asked about, only the four fields below, and only rows where at
 *   least one band is above 0. A row the database should not have sent is dropped here too, and a number
 *   that is not 0, 2 or 5 is moved down to its band (1 is 0; 3 and 4 are 2; 6 and more are 5).
 * - With the person's personalisation consent off or never answered, the database returns nothing, so this
 *   returns `[]`. Callers do not need to check consent themselves.
 *
 * There is no time argument: the counts are always for now (it decides which events and Plans are past).
 */
export async function readFriendCounts(
  db: Queryable,
  viewerId: string | null | undefined,
  items: readonly FriendCountItem[],
): Promise<FriendCount[]> {
  if (typeof viewerId !== "string" || viewerId === "") return [];
  const asked = cleanItems(items);
  if (asked.length === 0) return [];

  // One-word column names, so drivers that rename snake_case columns (the API's) read them the same.
  const { rows } = await db.query<{ kind: unknown; id: unknown; going: unknown; saved: unknown }>(
    "select kind, id, going, saved from ranking.friend_counts($1::uuid, $2::jsonb, $3::timestamptz)",
    [viewerId, JSON.stringify(asked), new Date().toISOString()],
  );

  const wanted = new Set(asked.map((a) => key(a.kind, a.id)));
  const seen = new Set<string>();
  const out: FriendCount[] = [];
  for (const r of rows) {
    if (!isKind(r.kind) || typeof r.id !== "string") continue;
    const k = key(r.kind, r.id);
    if (!wanted.has(k) || seen.has(k)) continue;
    const going = band(r.going);
    const saved = band(r.saved);
    if (going === 0 && saved === 0) continue;
    seen.add(k);
    // Built field by field: whatever else a row carries never leaves this function.
    out.push({ kind: r.kind, id: r.id, going, saved });
  }
  return out;
}
