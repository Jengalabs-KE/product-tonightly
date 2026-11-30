/**
 * The gateway's state as plain rows, so it can live in the database (B22).
 *
 * The flows keep working on the in-memory stores. After each unit of work (one webhook event,
 * one command, one timer tick) the host takes a new snapshot, diffs it with the last one it
 * saved, and writes only the changed rows, in one transaction. On start, or after any failure,
 * it loads the snapshot back from the database. So the database is the truth and memory is a
 * cache that one process (the WhatsApp worker) holds at a time.
 *
 * Every value is JSON (dates as ISO strings), built with keys in a fixed order, so two equal
 * rows serialise to the same text and the diff can compare strings.
 */

export const SNAPSHOT_KINDS = [
  /** One person or venue number: sealed number, last seen, 24-hour windows, plan they last used. */
  'contact',
  /** Numbers that sent STOP. Kept after the contact goes, so we never message them by mistake. */
  'optout',
  /** Consent log rows (append-only except the retention purge). */
  'consent',
  /** When a contact's number was deleted: consent proof is kept a fixed time after this. */
  'consentGone',
  /** App member ref linked to a WhatsApp contact (the person turned on WhatsApp updates). */
  'link',
  /** Who is in which plan on WhatsApp. Key: plan|hash. */
  'thread',
  /** "Can't make it" marks. Key: plan|hash. */
  'threadOut',
  /** When each plan ends (thread retention). */
  'planEnd',
  /** The plan a contact last acted on. */
  'lastPlan',
  /** Opted-in venues. */
  'venue',
  /** Booking conversations with venues. */
  'booking',
  /** Posters waiting for the sender's yes (24 hours). Key: hash. */
  'pendingPoster',
  /** Delivery tracking for each message we sent. */
  'status',
  /** The cost of each message we sent. */
  'charge',
  /** Service messages counted per month (the free tier). */
  'serviceMonth',
  /** Budget alerts already sent (day:level). */
  'alert',
  /** Posters accepted per person per day. */
  'posterCount',
] as const;

export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number];

/** kind -> key -> row (JSON). */
export type Snapshot = { [K in SnapshotKind]: Map<string, unknown> };

export interface Change {
  kind: SnapshotKind;
  key: string;
  /** The new row, or null when the row was removed. */
  value: unknown | null;
}

export function emptySnapshot(): Snapshot {
  const s = {} as Snapshot;
  for (const k of SNAPSHOT_KINDS) s[k] = new Map();
  return s;
}

/** Rows that were added, changed or removed between two snapshots. */
export function diffSnapshots(prev: Snapshot, next: Snapshot): Change[] {
  const out: Change[] = [];
  for (const kind of SNAPSHOT_KINDS) {
    const a = prev[kind];
    const b = next[kind];
    for (const [key, value] of b) {
      const old = a.get(key);
      if (old === undefined || JSON.stringify(old) !== JSON.stringify(value)) out.push({ kind, key, value });
    }
    for (const key of a.keys()) if (!b.has(key)) out.push({ kind, key, value: null });
  }
  return out;
}

/** A deep copy that survives later changes to the live stores. */
export function cloneSnapshot(s: Snapshot): Snapshot {
  const c = emptySnapshot();
  for (const k of SNAPSHOT_KINDS) for (const [key, v] of s[k]) c[k].set(key, JSON.parse(JSON.stringify(v)));
  return c;
}

export const iso = (d: Date | undefined): string | undefined => (d ? d.toISOString() : undefined);
export const date = (s: string | undefined | null): Date | undefined => (s ? new Date(s) : undefined);

/** Drops undefined fields so equal rows serialise the same. */
export function compact<T extends Record<string, unknown>>(o: T): T {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}
