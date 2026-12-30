/**
 * Opening hours as a person types and reads them: one line a day or a run of days, "Mon-Thu 09:00-17:00",
 * "Sat 12:00-15:00, 18:00-02:00", "Sun closed". Stored as the app reads them: {"mon": [["09:00","17:00"]], …}.
 */

const KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export type Week = Record<string, [string, string][]>;

const HOW = "Write one day a line, such as “Mon-Thu 09:00-17:00” or “Sun closed”.";

function time(s: string, end: boolean): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (min > 59 || h > 24 || (h === 24 && (min > 0 || !end))) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** The week a stored value holds, in either shape the app reads; only the days it names. Null when unread. */
export function storedWeek(hours: unknown): Week | null {
  if (!hours || typeof hours !== "object") return null;
  const h = hours as Record<string, unknown>;
  const week: Week = {};
  for (let d = 0; d < 7; d++) {
    const raw = h[KEYS[d]!] ?? h[String(d)];
    if (raw === undefined || raw === null) continue;
    if (!Array.isArray(raw)) return null;
    const ranges: [string, string][] = [];
    for (const r of raw) {
      const pair = Array.isArray(r) ? r : typeof r === "string" ? r.split("-") : [];
      if (pair.length !== 2) return null;
      ranges.push([String(pair[0]), String(pair[1])]);
    }
    week[KEYS[d]!] = ranges;
  }
  return Object.keys(week).length ? week : null;
}

/** The week as the lines a person types, one a day. A day the value does not name is shut, as the app reads it. */
export function weekLines(hours: unknown): string | null {
  const week = storedWeek(hours);
  if (!week) return null;
  return KEYS.map((k, i) => `${DAYS[i]} ${week[k]?.length ? week[k]!.map((r) => r.join("-")).join(", ") : "closed"}`).join("\n");
}

/** Special days as lines, "2027-01-01 closed (New Year)". Null when there are none, or they can not be read. */
export function specialLines(days: unknown): string | null {
  if (!Array.isArray(days) || days.length === 0) return null;
  const lines = days.map((d: { date?: unknown; ranges?: unknown; note?: unknown } | null) => {
    if (typeof d?.date !== "string" || !Array.isArray(d.ranges)) return null;
    const open = d.ranges.map((r) => (Array.isArray(r) ? r.join("-") : String(r))).join(", ");
    return `${d.date} ${open || "closed"}${typeof d.note === "string" && d.note ? ` (${d.note})` : ""}`;
  });
  return lines.includes(null) ? null : lines.join("\n");
}

/** The days the typed lines name. */
export function typedDays(text: string): Week {
  const out: Week = {};
  for (const line of text.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^([a-z]+)(?:\s*(?:-|–|to)\s*([a-z]+))?\s*:?\s+(.+)$/i.exec(line);
    const day = (s: string | undefined) => (s ? DAYS.findIndex((d) => s.toLowerCase().startsWith(d.toLowerCase())) : -1);
    const from = day(m?.[1]);
    const to = m?.[2] ? day(m[2]) : from;
    if (!m || from < 0 || to < 0) throw new Error(`“${line}” is not a day and its hours. ${HOW}`);
    let ranges: [string, string][] = [];
    if (!/^closed$/i.test(m[3]!.trim())) {
      ranges = m[3]!.split(/,|&|\band\b/).map((part) => {
        const [a, b, more] = part.split(/-|–|\bto\b/);
        const open = a === undefined ? null : time(a, false);
        const shut = b === undefined ? null : time(b, true);
        if (!open || !shut || more !== undefined) throw new Error(`“${line}”: give the times as 09:00-17:00, or “closed”.`);
        return [open, shut];
      });
    }
    // "Sat-Mon" runs round the end of the week.
    for (let d = from; ; d = (d + 1) % 7) {
      out[KEYS[d]!] = ranges;
      if (d === to) break;
    }
  }
  return out;
}

/**
 * The value to save: the typed days over the ones already known. Days not typed keep their hours; when none
 * are known, all seven are asked for, so that no day is taken to be shut by being left out. Special dates stay.
 */
export function savedHours(text: string, now: unknown): Record<string, unknown> {
  const typed = typedDays(text);
  const known = storedWeek(now);
  if (!known && KEYS.some((k) => !typed[k])) throw new Error("No hours are known yet, so give every day, Mon to Sun. Write “Sun closed” for a day it is shut.");
  const week: Week = {};
  for (const k of KEYS) week[k] = typed[k] ?? known?.[k] ?? [];
  const special = (now as { special?: unknown } | null)?.special;
  return special === undefined ? week : { ...week, special };
}
