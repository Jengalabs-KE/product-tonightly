/** Columns and small helpers for the queue's discovery panel (kept apart from the component so tests can use them). */
export const ALERT_COLS = "id, key, severity, kind, message, first_at, last_at, times";
export const NIGHT_COLS = "id, city, night, started_at, finished_at, report";

export interface Alert {
  id: number;
  key: string;
  severity: "info" | "warn" | "critical";
  kind: string;
  message: string;
  first_at: string;
  last_at: string;
  times: number;
}

export interface Night {
  id: number;
  city: string;
  night: string;
  started_at: string;
  finished_at: string | null;
  report: Record<string, unknown> | null;
}

const SEVERITY_ORDER = { critical: 0, warn: 1, info: 2 } as const;

/** Critical first, then warnings, then notes; newest first inside each. */
export function sortAlerts(alerts: Alert[]): Alert[] {
  return [...alerts].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.last_at.localeCompare(a.last_at));
}

/** A whole number from a night report, or a dash when the report does not carry it. */
export function reportNumber(report: Record<string, unknown> | null, key: string): string {
  const v = report?.[key];
  return typeof v === "number" && Number.isFinite(v) ? String(Math.round(v)) : "—";
}

/** The report's `errors` is a list of messages (or a count). */
export function reportErrors(report: Record<string, unknown> | null): string {
  const v = report?.errors;
  if (Array.isArray(v)) return String(v.length);
  return typeof v === "number" ? String(v) : "—";
}
