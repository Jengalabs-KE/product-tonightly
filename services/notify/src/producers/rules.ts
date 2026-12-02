import { addDays, isoWeek, localParts, zoned } from "../time";

/**
 * The pure rules behind the two AL producers (plan/13 row AL, docs/product/03 Q5 and Q8): when the
 * Thursday nudge may run, which weekend it is about, who has opted out, and the one-alert-per-place-
 * per-day cap for saved places. No database here, so the tests can run them on a fake clock.
 */

/** Thursday afternoon in the city: from 12:00 to 18:00 local time. The worker runs the job at 16:00. */
export const THURSDAY_FROM_MIN = 12 * 60;
export const THURSDAY_TO_MIN = 18 * 60;

export interface ThursdayWindow {
  /** The ISO week, the key of the once-a-week cap (`thursday_plan:<week>`). */
  week: string;
  /** Thursday's local date. */
  thursday: string;
  /** Friday, Saturday and Sunday: the weekend the nudge is about. */
  friday: string;
  saturday: string;
  sunday: string;
  /** Friday 00:00 to Monday 00:00 local time, for plans that have a time but no date. */
  weekendStart: Date;
  weekendEnd: Date;
  /** Saturday noon: the moment the ideas are picked for. */
  ideasAt: Date;
  /** The nudge is stale after Friday 21:00 (too late to plan the weekend from a lock screen). */
  expiresAt: Date;
}

/** The window if `now` is Thursday afternoon in `tz`, otherwise null (the producer does nothing). */
export function thursdayWindow(now: Date, tz: string): ThursdayWindow | null {
  const local = localParts(now, tz);
  if (local.weekday !== 3) return null; // 0 = Monday
  if (local.minuteOfDay < THURSDAY_FROM_MIN || local.minuteOfDay >= THURSDAY_TO_MIN) return null;
  const friday = addDays(local.date, 1);
  const saturday = addDays(local.date, 2);
  const sunday = addDays(local.date, 3);
  return {
    week: isoWeek(now, tz),
    thursday: local.date,
    friday,
    saturday,
    sunday,
    weekendStart: zoned(friday, "00:00", tz),
    weekendEnd: zoned(addDays(local.date, 4), "00:00", tz),
    ideasAt: zoned(saturday, "12:00", tz),
    expiresAt: zoned(friday, "21:00", tz),
  };
}

export const thursdayKey = (week: string) => `thursday_plan:${week}`;

// Opt-out ----------------------------------------------------------------------------------------

export interface PrefRow {
  push: boolean;
  whatsapp: boolean;
  mutedCrews?: string[] | null;
}

export interface OptOutInput {
  /** The latest answer to the notification consent (null: never asked). */
  notificationsGranted: boolean | null;
  /** The wording that answer was given on. */
  notificationsWording: string | null;
  /** Wordings that cover alerts and ideas (app_config `notify.limits.alert_wordings`). */
  alertWordings: readonly string[];
  /** The person's `all` row and the type's own row in notification_prefs. */
  all: PrefRow | null;
  own: PrefRow | null;
  /** The type may go by WhatsApp for this person today (Thursday ideas with the switch on). */
  whatsappPossible?: boolean;
  /** Offers: the latest answer to the marketing consent. */
  marketingNeeded?: boolean;
  marketingGranted?: boolean | null;
  /** The Crew the message is about, for muted Crews. */
  crewId?: string | null;
}

/**
 * Why this person must get nothing from an alert producer, or null if they may. It mirrors the
 * policy's consent and switch checks (src/policy.ts step 3 and 4), so an opted-out person gets no
 * row at all, not even a held-back one in Activity. The policy still checks again at send time.
 */
export function optOutReason(i: OptOutInput): string | null {
  if (i.notificationsGranted !== true) return "no notification consent";
  if (!i.alertWordings.includes((i.notificationsWording ?? "").toLowerCase())) return "consent does not cover alerts";
  if (i.marketingNeeded && i.marketingGranted !== true) return "no marketing consent";
  if (i.crewId && [...(i.all?.mutedCrews ?? []), ...(i.own?.mutedCrews ?? [])].includes(i.crewId)) return "crew muted";
  const push = (i.all?.push ?? true) && (i.own?.push ?? true);
  const whatsapp = Boolean(i.whatsappPossible) && (i.all?.whatsapp ?? true) && (i.own?.whatsapp ?? true);
  if (!push && !whatsapp) return "switched off";
  return null;
}

// Saved-place alerts -----------------------------------------------------------------------------

export interface SavedPlaceCandidate {
  userId: string;
  placeId: string;
  kind: "event" | "offer";
  /** Where the place came from: a save, or often visited (the name then stays off the lock screen). */
  via: string;
  /** The event's or the offer's id. */
  itemId: string;
  /** Events: when it starts (the soonest wins). Offers: null. */
  startsAt: Date | null;
  /** When the alert stops making sense. */
  expiresAt: Date;
}

/** One alert per person per place per local day: the cap and the dedupe key are the same thing. */
export const savedPlaceKey = (placeId: string, localDate: string) => `saved_place:${placeId}:${localDate}`;

/**
 * At most one alert per person per place per day. `taken` holds the keys already used today (a
 * real row or a dry-run one); a place that already had its alert today gets nothing more. For each
 * remaining person and place: a new event before an offer, the soonest event first, then by id so
 * the pick is stable.
 */
export function pickSavedPlaceAlerts(
  candidates: readonly SavedPlaceCandidate[],
  localDate: string,
  taken: ReadonlySet<string> = new Set(),
): (SavedPlaceCandidate & { dedupeKey: string })[] {
  const best = new Map<string, SavedPlaceCandidate>();
  for (const c of candidates) {
    const k = `${c.userId}|${savedPlaceKey(c.placeId, localDate)}`;
    if (taken.has(k)) continue;
    const cur = best.get(k);
    if (!cur || better(c, cur)) best.set(k, c);
  }
  return [...best.values()]
    .map((c) => ({ ...c, dedupeKey: savedPlaceKey(c.placeId, localDate) }))
    .sort((a, b) => (a.userId === b.userId ? a.placeId.localeCompare(b.placeId) : a.userId.localeCompare(b.userId)));
}

function better(a: SavedPlaceCandidate, b: SavedPlaceCandidate): boolean {
  if (a.kind !== b.kind) return a.kind === "event";
  if (a.via !== b.via) return a.via === "saves";
  const ta = a.startsAt?.getTime() ?? Infinity;
  const tb = b.startsAt?.getTime() ?? Infinity;
  if (ta !== tb) return ta < tb;
  return a.itemId < b.itemId;
}

/** The key `taken` uses: person and dedupe key. */
export const takenKey = (userId: string, dedupeKey: string) => `${userId}|${dedupeKey.replace(/^dry:/, "")}`;
