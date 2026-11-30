/** Times are shown in the city's time zone (Nairobi first), money in whole shillings. */
export const DEFAULT_TZ = "Africa/Nairobi";

export function formatTime(iso: string | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDay(iso: string | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", { timeZone: tz, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d);
}

/** "in 3 h 20 min", "12 min ago". */
export function relative(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "—";
  const ms = new Date(iso).getTime() - now.getTime();
  if (Number.isNaN(ms)) return "—";
  const past = ms < 0;
  const mins = Math.round(Math.abs(ms) / 60_000);
  const text =
    mins < 60 ? `${mins} min` : mins < 48 * 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${Math.round(mins / 1440)} days`;
  return past ? `${text} ago` : `in ${text}`;
}

export function money(minor: number | string | null | undefined, currency = "KES"): string {
  if (minor === null || minor === undefined || minor === "") return "—";
  const n = Number(minor) / 100;
  if (!Number.isFinite(n)) return "—";
  return `${currency === "KES" ? "KSh" : currency} ${n.toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;
}

export function usd(micro: number | string | null | undefined): string {
  if (micro === null || micro === undefined) return "—";
  const n = Number(micro) / 1_000_000;
  if (!Number.isFinite(n)) return "—";
  return `$${n.toFixed(2)}`;
}

export function pct(part: number, whole: number): string {
  if (!whole) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

/** Plain text for a JSON value in a table cell. */
export function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

/** Today's date in Nairobi (UTC+3 all year), as YYYY-MM-DD. */
export function nairobiToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** An event in the next 3 days whose sources nobody re-checked for 48 hours (plan/03 section 10.3). */
export function isStaleEvent(e: { starts_at?: unknown; last_checked?: unknown }, now: Date = new Date()): boolean {
  const starts = new Date(String(e.starts_at)).getTime();
  const checked = e.last_checked ? new Date(String(e.last_checked)).getTime() : 0;
  const t = now.getTime();
  return starts > t && starts - t < 3 * 86_400_000 && t - checked > 48 * 3_600_000;
}
