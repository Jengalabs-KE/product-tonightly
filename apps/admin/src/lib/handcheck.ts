/**
 * The 100-place hand check (plan/19 row 2.11, plan/17 N7) and the area rows of the Data quality page.
 * Pure functions: the page and the tests use them; the database draws with the same rule
 * (private.admin_hand_check_draw in supabase/migrations/20261209110000_ps2011_01_data_quality.sql).
 */

/** The row key for "rest of the city box" (plan/18 section 3). Real area slugs never start with "_". */
export const REST_AREA_KEY = "_rest";

/** The sprint's pass mark: 9 in 10 places checked by hand pass (plan/17 "Data"). */
export const PASS_MARK = 0.9;

/** How many places one draw takes, and the founder's share of them (one in five: 20 of 100). */
export const SAMPLE_SIZE = 100;
export const FOUNDER_SHARE = 5;

export interface AreaSupply {
  areaKey: string;
  areaName: string;
  /** Live going-out places the draw can take in this area. */
  available: number;
}

export interface AreaShare extends AreaSupply {
  quota: number;
}

export interface Allocation {
  shares: AreaShare[];
  target: number;
  drawn: number;
  /** Fewer places in all than the target: the draw takes them all. */
  short: boolean;
  /** Areas that could not fill an equal share and gave the rest to the others. */
  shortAreas: string[];
  /** The equal share each area would get with enough places. */
  equalShare: number;
}

/**
 * Shares `target` equally across the areas, in their order. An area with too few gives what it
 * cannot fill to the others (equal shares again; earlier rows take the odd places). Fewer than
 * `target` in all: every available place is drawn. Same rule as the database's draw.
 */
export function allocate(areas: readonly AreaSupply[], target: number = SAMPLE_SIZE): Allocation {
  const avail = areas.map((a) => Math.max(0, Math.floor(Number(a.available) || 0)));
  const quota = avail.map(() => 0);
  const total = avail.reduce((s, n) => s + n, 0);
  const want = Math.max(0, Math.floor(target));
  let remaining = Math.min(want, total);
  while (remaining > 0) {
    const open = quota.filter((q, i) => q < avail[i]!).length;
    const base = Math.floor(remaining / open);
    for (let i = 0; i < quota.length && remaining > 0; i++) {
      if (quota[i]! < avail[i]!) {
        const add = Math.min(Math.max(base, 1), avail[i]! - quota[i]!);
        quota[i] = quota[i]! + add;
        remaining -= add;
      }
    }
  }
  const equalShare = areas.length ? Math.floor(want / areas.length) : 0;
  const shares = areas.map((a, i) => ({ ...a, available: avail[i]!, quota: quota[i]! }));
  const drawn = quota.reduce((s, n) => s + n, 0);
  return {
    shares,
    target: want,
    drawn,
    short: drawn < want,
    shortAreas: shares.filter((s) => s.available < equalShare).map((s) => s.areaName),
    equalShare,
  };
}

/** How many of a draw are the founder's: one in five, rounded up (20 of 100). */
export function founderCount(drawn: number): number {
  return Math.ceil(Math.max(0, drawn) / FOUNDER_SHARE);
}

/**
 * Which drawn places are the founder's: round-robin across areas (the first of each area, then the
 * second of each, …), so the founder's share is spread like the whole sample. Same rule as the database.
 */
export function founderPicks<T extends { areaOrder: number; areaKey: string; position: number }>(items: readonly T[], count: number = founderCount(items.length)): T[] {
  const rankInArea = new Map<T, number>();
  const byArea = new Map<string, T[]>();
  for (const it of items) byArea.set(it.areaKey, [...(byArea.get(it.areaKey) ?? []), it]);
  for (const list of byArea.values()) [...list].sort((a, b) => a.position - b.position).forEach((it, i) => rankInArea.set(it, i));
  return [...items].sort((a, b) => rankInArea.get(a)! - rankInArea.get(b)! || a.areaOrder - b.areaOrder).slice(0, Math.max(0, count));
}

export interface Answers {
  is_open: boolean | null;
  right_spot: boolean | null;
  right_category: boolean | null;
  hours_right: boolean | null;
}

/** A place passes only when all four answers are yes; null while any answer is missing. */
export function placePasses(a: Answers): boolean | null {
  const all = [a.is_open, a.right_spot, a.right_category, a.hours_right];
  if (all.some((v) => v === null || v === undefined)) return null;
  return all.every((v) => v === true);
}

export interface Tally {
  total: number;
  checked: number;
  passed: number;
  unchecked: number;
  /** passed / checked; null when nothing is checked yet. */
  rate: number | null;
  /** True once every place is checked and the rate reaches the mark. */
  meetsMark: boolean;
  /** Some places are still unchecked: the rate can still move. */
  provisional: boolean;
}

export function tally(items: readonly Answers[], mark: number = PASS_MARK): Tally {
  let checked = 0;
  let passed = 0;
  for (const it of items) {
    const p = placePasses(it);
    if (p === null) continue;
    checked++;
    if (p) passed++;
  }
  const total = items.length;
  const rate = checked ? passed / checked : null;
  const provisional = checked < total;
  return { total, checked, passed, unchecked: total - checked, rate, meetsMark: !provisional && total > 0 && rate !== null && rate >= mark, provisional };
}

export interface AreaTally extends Tally {
  areaKey: string;
  areaName: string;
}

/** The tally per area (in the order areas first appear, by areaOrder) and overall. */
export function tallyByArea<T extends Answers & { areaKey: string; areaName: string; areaOrder: number }>(
  items: readonly T[],
  mark: number = PASS_MARK,
): { areas: AreaTally[]; overall: Tally } {
  const groups = new Map<string, { name: string; order: number; list: T[] }>();
  for (const it of items) {
    const g = groups.get(it.areaKey) ?? { name: it.areaName, order: it.areaOrder, list: [] };
    g.list.push(it);
    groups.set(it.areaKey, g);
  }
  const areas = [...groups.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([areaKey, g]) => ({ areaKey, areaName: g.name, ...tally(g.list, mark) }));
  return { areas, overall: tally(items, mark) };
}

/** "9 of 10 (90%)", "none checked", with "provisional" while any is unchecked. */
export function describeTally(t: Tally): string {
  if (t.total === 0) return "none drawn";
  if (t.checked === 0) return "none checked yet";
  const pctText = `${Math.round((t.rate ?? 0) * 100)}%`;
  const base = `${t.passed} of ${t.checked} pass (${pctText})`;
  if (t.provisional) return `${base}, provisional: ${t.unchecked} unchecked`;
  return `${base}, ${t.meetsMark ? "meets" : "below"} the 9 in 10 mark`;
}

/** A share of a whole for a table cell: "0%" when the part is zero, "none" when the whole is zero. Never divides by zero. */
export function shareOf(part: unknown, whole: unknown): string {
  const p = Number(part ?? 0) || 0;
  const w = Number(whole ?? 0) || 0;
  if (w <= 0) return "none";
  return `${Math.round((p / w) * 100)}%`;
}
