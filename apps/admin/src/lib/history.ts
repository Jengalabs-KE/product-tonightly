/**
 * What a listing's saved versions changed. A version row holds the listing as it was before a change, and
 * one edit writes several rows at one moment: they are read together, once, against what came after them.
 */
import { FIELD_NAME, inWords } from "./words.ts";

type Row = Record<string, unknown>;

export interface Change {
  key: string;
  at: string;
  changed_by: unknown;
  changed_role: unknown;
  op: string;
  /** The facts that differ, in the order pages name them. Null when the earlier version was not read. */
  fields: string[] | null;
  before: Row;
}

/** Kept by the machine on every write; they say nothing a person changed. */
const BOOKKEEPING = new Set(["last_checked", "last_verified", "confidence"]);
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Newest first. `history` is the listing's version rows; `current` is the listing as it is now. A fact is
 * compared only where both versions were read with it: the listing is read with fewer than a version holds.
 */
export function changesOf(history: Row[], current: Row): Change[] {
  const groups = new Map<string, Row[]>();
  for (const h of history) {
    const key = `${String(h.valid_to)}|${String(h.changed_by)}|${String(h.op)}`;
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  const newestFirst = [...groups.values()]
    .map((rows) => rows.sort((a, b) => Number(a.history_id) - Number(b.history_id))[0]!)
    .sort((a, b) => Date.parse(String(b.valid_to)) - Date.parse(String(a.valid_to)) || Number(b.history_id) - Number(a.history_id));
  let after: Row = current;
  return newestFirst.map((first) => {
    const before = first.row_data && typeof first.row_data === "object" ? (first.row_data as Row) : null;
    const fields = before ? Object.keys(FIELD_NAME).filter((k) => !BOOKKEEPING.has(k) && k in before && k in after && !same(before[k], after[k])) : null;
    if (before) after = before;
    return { key: `h${String(first.history_id)}`, at: String(first.valid_to), changed_by: first.changed_by, changed_role: first.changed_role, op: String(first.op), fields, before: before ?? {} };
  });
}

/** "Changed: title, starts." `was` says the words for an earlier value worth naming (a status). */
export function changeWords(c: Change, was: Record<string, (v: unknown) => string> = {}): string {
  if (c.op !== "update") return c.op === "insert" ? "Added" : c.op === "delete" ? "Record deleted" : c.op;
  if (!c.fields) return "Updated";
  if (c.fields.length === 0) return "Updated; no fact listed here changed";
  return `Changed: ${c.fields.map((f) => (was[f] && f in c.before ? `${inWords(FIELD_NAME, f)} (was ${was[f]!(c.before[f])})` : inWords(FIELD_NAME, f))).join(", ")}`;
}
