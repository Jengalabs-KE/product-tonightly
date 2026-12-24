/**
 * The takedown clock (plan/03 section 11.2): due 24 hours after it arrived, alerts at 4, 12 and
 * 20 hours, the founder at 20 hours. Values come from app_config `takedown` when present.
 */
export interface TakedownRule {
  hours: number;
  alerts_h: number[];
  founder_alert_h: number;
}

export const DEFAULT_TAKEDOWN_RULE: TakedownRule = { hours: 24, alerts_h: [4, 12, 20], founder_alert_h: 20 };

export type ClockLevel = "ok" | "alert" | "founder" | "overdue" | "closed";

export interface Clock {
  level: ClockLevel;
  /** Milliseconds left until due (negative when overdue). */
  leftMs: number;
  hoursOpen: number;
  label: string;
}

const CLOSED = new Set(["removed", "corrected", "rejected"]);

export function isClosedTakedown(state: string): boolean {
  return CLOSED.has(state);
}

/** The state in words. A hidden request with no listing ticked hides nothing, so it does not say "hidden". */
export function takedownState(t: { state?: unknown; targets?: unknown }): string {
  const covers = Array.isArray(t.targets) && t.targets.some((x) => !!x && typeof x === "object");
  return t.state === "hidden" && !covers ? "no listing ticked: hides nothing" : String(t.state ?? "—");
}

export function takedownClock(
  t: { received_at: string; due_at: string; state: string },
  now: Date = new Date(),
  rule: TakedownRule = DEFAULT_TAKEDOWN_RULE,
): Clock {
  const received = new Date(t.received_at).getTime();
  const due = new Date(t.due_at).getTime();
  const leftMs = due - now.getTime();
  const hoursOpen = (now.getTime() - received) / 3_600_000;
  if (CLOSED.has(t.state)) return { level: "closed", leftMs, hoursOpen, label: `Closed: ${t.state}` };
  if (leftMs <= 0) return { level: "overdue", leftMs, hoursOpen, label: `Overdue by ${hm(-leftMs)}` };
  const firstAlert = Math.min(...rule.alerts_h);
  const level: ClockLevel = hoursOpen >= rule.founder_alert_h ? "founder" : hoursOpen >= firstAlert ? "alert" : "ok";
  return { level, leftMs, hoursOpen, label: `${hm(leftMs)} left` };
}

export function hm(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

export function parseTakedownRule(v: unknown): TakedownRule {
  if (!v || typeof v !== "object") return DEFAULT_TAKEDOWN_RULE;
  const o = v as Record<string, unknown>;
  const hours = typeof o.hours === "number" ? o.hours : DEFAULT_TAKEDOWN_RULE.hours;
  const alerts =
    Array.isArray(o.alerts_h) && o.alerts_h.length > 0 && o.alerts_h.every((x) => typeof x === "number")
      ? (o.alerts_h as number[])
      : DEFAULT_TAKEDOWN_RULE.alerts_h;
  const founder = typeof o.founder_alert_h === "number" ? o.founder_alert_h : DEFAULT_TAKEDOWN_RULE.founder_alert_h;
  return { hours, alerts_h: alerts, founder_alert_h: founder };
}
