/**
 * The same rules the database applies in `private.track_events` (migration `…_b32_warehouse.sql`).
 * The client checks first so a bad call fails loudly in development and never leaves the phone in
 * production. The database checks again, because a client can be changed.
 */
import type { RejectReason, TrackedEvent } from "./contract.js";
import { SCREENS, TRACKING_PLAN, type EventSpec, type PropKind } from "./plan.js";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const VERSION_RE = /^[0-9A-Za-z.+_-]{1,24}$/;
/** The time format the database accepts (ISO 8601 with a zone). */
export const TIME_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9]{2}:?[0-9]{2})$/;
const SCREEN_SET = new Set<string>(SCREENS);
export const MAX_INT = 1_000_000;
export const PLATFORMS = ["ios", "android", "web", "whatsapp"] as const;
export const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
export const MAX_AHEAD_MS = 24 * 3600 * 1000;

const ID_FIELDS = ["session_id", "city_id", "area_id", "place_id", "event_id", "plan_id"] as const;
const ALLOWED_FIELDS = new Set<string>(["id", "name", "occurred_at", "platform", "app_version", "screen", "properties",
  ...ID_FIELDS]);

export function propOk(kind: PropKind, v: unknown): boolean {
  if (kind === "bool") return typeof v === "boolean";
  if (kind === "int") return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_INT;
  if (kind === "uuid") return typeof v === "string" && UUID_RE.test(v);
  return typeof v === "string" && (kind as readonly string[]).includes(v);
}

/** Checks one event. Returns null when it is fine, or the reason the database would give. */
export function checkEvent(e: unknown, now: Date = new Date(), from: "client" | "server" = "client"): RejectReason | null {
  if (typeof e !== "object" || e === null || Array.isArray(e)) return "bad_shape";
  const ev = e as Record<string, unknown>;
  for (const k of Object.keys(ev)) if (!ALLOWED_FIELDS.has(k)) return "bad_shape";
  if (typeof ev.id !== "string" || !UUID_RE.test(ev.id)) return "bad_id";
  if (typeof ev.name !== "string" || !Object.hasOwn(TRACKING_PLAN, ev.name)) return "unknown_event";
  if (from === "client" && (TRACKING_PLAN[ev.name as keyof typeof TRACKING_PLAN] as EventSpec).from === "server") {
    return "server_only";
  }
  if (typeof ev.occurred_at !== "string" || !TIME_RE.test(ev.occurred_at)) return "bad_time";
  const t = Date.parse(ev.occurred_at);
  if (Number.isNaN(t)) return "bad_time";
  if (t < now.getTime() - MAX_AGE_MS) return "too_old";
  if (t > now.getTime() + MAX_AHEAD_MS) return "in_future";
  if (typeof ev.platform !== "string" || !(PLATFORMS as readonly string[]).includes(ev.platform)) return "bad_platform";
  for (const f of ID_FIELDS) {
    const v = ev[f];
    if (v !== undefined && v !== null && (typeof v !== "string" || !UUID_RE.test(v))) return "bad_field";
  }
  if (ev.app_version != null && (typeof ev.app_version !== "string" || !VERSION_RE.test(ev.app_version))) return "bad_field";
  if (ev.screen != null && (typeof ev.screen !== "string" || !SCREEN_SET.has(ev.screen))) return "bad_field";
  const props = ev.properties ?? {};
  if (typeof props !== "object" || props === null || Array.isArray(props)) return "bad_shape";
  const spec = TRACKING_PLAN[ev.name as keyof typeof TRACKING_PLAN] as EventSpec;
  for (const [k, v] of Object.entries(props)) {
    if (!Object.hasOwn(spec.props, k)) return "unknown_property";
    const kind = spec.props[k]!;
    if (!propOk(kind, v)) return "bad_property";
  }
  for (const r of spec.required ?? []) if (!Object.hasOwn(props, r)) return "missing_property";
  return null;
}

/** Narrowing helper for code that builds events by hand (the worker, tests). */
export function isValidEvent(e: unknown, now?: Date, from: "client" | "server" = "client"): e is TrackedEvent {
  return checkEvent(e, now, from) === null;
}
