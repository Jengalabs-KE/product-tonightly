/** Area advisories on the console: which are on today, which are coming, which were lifted (pure). */

export interface AdvisoryRow {
  id: string;
  area_id: string;
  area: string;
  first_day: string;
  last_day: string;
  level: "warn" | "hide";
  message: string;
  raised_by: string | null;
  raised_at: string;
  lifted_at: string | null;
}

/** Today's day in Nairobi, YYYY-MM-DD. */
export function nairobiDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** On today, coming later, and lifted (newest first). Rows already over are left out. */
export function splitAdvisories(rows: readonly AdvisoryRow[], today: string) {
  const live = rows.filter((r) => !r.lifted_at && r.last_day >= today);
  return {
    active: live.filter((r) => r.first_day <= today).sort((a, b) => a.last_day.localeCompare(b.last_day)),
    coming: live.filter((r) => r.first_day > today).sort((a, b) => a.first_day.localeCompare(b.first_day)),
    lifted: rows.filter((r) => r.lifted_at).sort((a, b) => (b.lifted_at ?? "").localeCompare(a.lifted_at ?? "")).slice(0, 10),
  };
}

/** Other advisories that are still on or coming for the same area on at least one of this one's days. */
export function overlapping(row: AdvisoryRow, live: readonly AdvisoryRow[]): AdvisoryRow[] {
  return live.filter((o) => o.id !== row.id && o.area_id === row.area_id && o.first_day <= row.last_day && o.last_day >= row.first_day);
}
