/**
 * Link-out counts (plan/13 row LO, income line H9): how many people tapped through from a place or
 * event page to a ticket site, the venue's own site or a map, per day.
 *
 * Privacy by shape: a count row is place or event, target type, day and a number. Nothing else.
 * To count a person once per target per day the caller passes a `visitorKey`: an opaque, salted
 * hash the API makes from the account (or device) and the day. This module never sees a user id,
 * a device id or an IP address, and it keeps visitor keys only for the day they belong to, so they
 * cannot link one day's taps to the next.
 *
 * No imports: the API imports this file directly, and the phone app may read the types.
 */

/**
 * Where a link-out goes: the `outbound_link_tapped` kinds that leave the app (plan.ts) for a place
 * or event page. `ride` is the ride-app referral (docs/business/01 income line). Hotel offers are
 * not a target yet: they come with B25 (stays), when a hotel has a record to link from.
 */
export const LINKOUT_TARGETS = ["ticket", "venue_site", "directions", "ride"] as const;
export type LinkoutTarget = (typeof LINKOUT_TARGETS)[number];

export const LINKOUT_SUBJECTS = ["place", "event"] as const;
export type LinkoutSubjectKind = (typeof LINKOUT_SUBJECTS)[number];

export interface LinkoutSubject {
  kind: LinkoutSubjectKind;
  id: string;
}

export interface LinkoutClick {
  subject: LinkoutSubject;
  target: LinkoutTarget;
  /** The day as YYYY-MM-DD (see `linkoutDay`). */
  day: string;
  /** Salted hash for de-duplication, or null to count every tap. Never a raw id. */
  visitorKey: string | null;
  /**
   * Salted hash of the day and the caller's network, or null. Caps made-up visitor keys: one
   * network gets at most LINKOUT_MAX_KEYS_PER_NETWORK distinct keys per listing, target and day;
   * after that its taps count once between them. Never a raw IP.
   */
  networkKey?: string | null;
}

/** A shared Wi-Fi or carrier network has many real people; more distinct keys than this is a script. */
export const LINKOUT_MAX_KEYS_PER_NETWORK = 20;

/** The key a network's overflow taps share. */
export const overflowKey = (networkKey: string): string => `net:${networkKey}`;

export interface LinkoutDayCount {
  day: string;
  target: LinkoutTarget;
  clicks: number;
}

/** Where the counts live. The API's default keeps them in memory; a database store has the same shape. */
export interface LinkoutStore {
  /** Counts the click unless this visitor already tapped this target today. Returns true if counted. */
  record(click: LinkoutClick): Promise<boolean>;
  /** Day rows for one place or event, oldest day first, from `fromDay` to `toDay` inclusive. */
  daily(subject: LinkoutSubject, fromDay: string, toDay: string): Promise<LinkoutDayCount[]>;
}

export const isLinkoutTarget = (v: string): v is LinkoutTarget => (LINKOUT_TARGETS as readonly string[]).includes(v);
export const isLinkoutSubject = (v: string): v is LinkoutSubjectKind => (LINKOUT_SUBJECTS as readonly string[]).includes(v);

/**
 * The counting day for a moment, in a time zone (default Africa/Nairobi, the launch city), as
 * YYYY-MM-DD. A tap at 23:30 in Nairobi counts on that Nairobi day, not the next UTC day.
 */
export function linkoutDay(at: Date, timeZone = "Africa/Nairobi"): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Adds whole days to a YYYY-MM-DD day. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Totals per target over a list of day rows (for the place page's headline line). */
export function linkoutTotals(rows: readonly LinkoutDayCount[]): Record<LinkoutTarget, number> {
  const out = Object.fromEntries(LINKOUT_TARGETS.map((t) => [t, 0])) as Record<LinkoutTarget, number>;
  for (const r of rows) out[r.target] += r.clicks;
  return out;
}

const subjectKey = (s: LinkoutSubject) => `${s.kind}:${s.id}`;

/**
 * Counts in memory. Good for one API process and for tests; counts are lost on restart.
 * Visitor keys are kept per day and dropped once their day is more than `keepSeenDays` old.
 */
export class MemoryLinkoutStore implements LinkoutStore {
  /** subject -> "day|target" -> clicks */
  private readonly counts = new Map<string, Map<string, number>>();
  /** day -> set of "visitorKey|subject|target" */
  private readonly seen = new Map<string, Set<string>>();
  /** "day|network|subject|target" -> distinct visitor keys seen from that network */
  private readonly networks = new Map<string, Set<string>>();

  constructor(private readonly keepSeenDays = 2) {}

  async record(click: LinkoutClick): Promise<boolean> {
    const subject = subjectKey(click.subject);
    if (click.visitorKey !== null) {
      this.prune(click.day);
      let today = this.seen.get(click.day);
      if (!today) this.seen.set(click.day, (today = new Set()));
      let key = click.visitorKey;
      if (click.networkKey) {
        const net = `${click.networkKey}|${subject}|${click.target}`;
        const keys = this.networks.get(`${click.day}|${net}`) ?? new Set<string>();
        if (!keys.has(key) && keys.size >= LINKOUT_MAX_KEYS_PER_NETWORK) key = overflowKey(click.networkKey);
        else keys.add(key);
        this.networks.set(`${click.day}|${net}`, keys);
      }
      const k = `${key}|${subject}|${click.target}`;
      if (today.has(k)) return false;
      today.add(k);
    }
    let bySubject = this.counts.get(subject);
    if (!bySubject) this.counts.set(subject, (bySubject = new Map()));
    const k = `${click.day}|${click.target}`;
    bySubject.set(k, (bySubject.get(k) ?? 0) + 1);
    return true;
  }

  async daily(subject: LinkoutSubject, fromDay: string, toDay: string): Promise<LinkoutDayCount[]> {
    const rows: LinkoutDayCount[] = [];
    for (const [k, clicks] of this.counts.get(subjectKey(subject)) ?? []) {
      const [day, target] = k.split("|") as [string, LinkoutTarget];
      if (day >= fromDay && day <= toDay) rows.push({ day, target, clicks });
    }
    return rows.sort((a, b) => (a.day === b.day ? a.target.localeCompare(b.target) : a.day.localeCompare(b.day)));
  }

  /** What the store holds, for privacy tests: every string it keeps. */
  dump(): { counts: [string, [string, number][]][]; seen: [string, string[]][]; networks: [string, string[]][] } {
    return {
      counts: [...this.counts].map(([s, m]) => [s, [...m]]),
      seen: [...this.seen].map(([d, s]) => [d, [...s]]),
      networks: [...this.networks].map(([k, s]) => [k, [...s]]),
    };
  }

  private prune(today: string): void {
    const oldest = addDays(today, -this.keepSeenDays);
    for (const day of this.seen.keys()) if (day < oldest) this.seen.delete(day);
    for (const k of this.networks.keys()) if (k.slice(0, 10) < oldest) this.networks.delete(k);
  }
}
