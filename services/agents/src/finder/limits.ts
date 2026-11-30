/**
 * Per-user caps and the company breakers (plan/03 section 7).
 *
 * Two ports, so the same finder runs on memory (tests, the evaluation, dev) and on the database
 * (the API: `usage_counters` and `budget_days`, apps/api/src/modules/ask/store.ts):
 *
 * - UsagePort: each person's daily meters (Asks, live Asks, pages, large-model turns) and their
 *   spend this month. `take` checks and counts in one step, so two Asks at the same moment cannot
 *   both slip under a cap.
 * - BudgetPort: the company's spend per service per day. `reserve` books an estimate for every
 *   service a step will use, all or none, before the step runs; `settle` swaps the estimate for the
 *   real cost. At 70% of a cap an alert goes out; at 100% the breaker trips and the finder answers
 *   from our data and cache only.
 *
 * Days and months are the city's local days (Nairobi, UTC+3).
 */
import type { Clock, CityTime } from '../util/clock.js';
import { localDayKey } from '../util/clock.js';

export interface FinderLimits {
  requestsPerDay: number;
  liveWebPerDay: number; // level 2
  deepPerDay: number; // level 3: 0 at MVP, 2 in V1 (signed in, phone verified)
  pagesPerRequest: number;
  maxOptions: { app: number; whatsapp: number };
  wallClockMs: { level2: number; level3: number };
  /** Hard cap on one user's Tilly spend per calendar month, in USD (plan 03, section 7). */
  monthlySpendUsd: number;
}

export const MVP_LIMITS: FinderLimits = {
  requestsPerDay: 20,
  liveWebPerDay: 5, // founder decision #18
  deepPerDay: 0,
  pagesPerRequest: 4,
  maxOptions: { app: 8, whatsapp: 3 },
  wallClockMs: { level2: 15_000, level3: 90_000 },
  monthlySpendUsd: 0.5,
};

export const V1_LIMITS: FinderLimits = { ...MVP_LIMITS, deepPerDay: 2 };

/** The meters in `usage_counters` (plus `deep_asks` and `voice_seconds`, added by migration b28_01). */
export type Meter = 'asks' | 'live_asks' | 'deep_asks' | 'large_turns' | 'pages' | 'voice_seconds';

export interface UsagePort {
  /** Counts `n` uses of `meter` today if that keeps it at or under `cap`. False (and nothing counted) otherwise. */
  take(userId: string, meter: Meter, cap: number, n?: number): Promise<boolean>;
  used(userId: string, meter: Meter): Promise<number>;
  /** This person's Tilly spend this month (city time), in USD. */
  monthSpentUsd(userId: string): Promise<number>;
  /** Adds spend to today's row of a meter. */
  addSpend(userId: string, meter: Meter, usd: number): Promise<void>;
}

/** The paid services a breaker guards (plan/03 section 7: model tiers, search, page reading). */
export const SERVICES = ['tier_s', 'tier_l', 'stt', 'search', 'pages', 'social'] as const;
export type Service = (typeof SERVICES)[number];

export interface SpendLine {
  service: Service;
  usd: number;
}

export type BreakerState = 'ok' | 'warn_70' | 'tripped';

export interface BudgetAlert {
  service: Service;
  day: string;
  spentUsd: number;
  capUsd: number;
  kind: 'warning_70' | 'tripped_100';
}

export interface BudgetPort {
  /** Books every line, or none. False when any service would go over its cap (or is already tripped). */
  reserve(lines: SpendLine[]): Promise<boolean>;
  /** Swaps a reservation for the real spend. Alerts fire here. */
  settle(reserved: SpendLine[], actual: SpendLine[]): Promise<void>;
  /** Records spend that had no reservation (it cannot be refused: it already happened). */
  record(actual: SpendLine[]): Promise<void>;
  state(service: Service): Promise<BreakerState>;
}

/** Start caps from plan/03 section 7: $5 a day per service in the build ($15 beta, $40 launch, set in app_config). */
export const BUILD_CAPS_USD: Record<Service, number> = { tier_s: 5, tier_l: 5, stt: 5, search: 5, pages: 5, social: 5 };

/** Rough cost of one step, booked before it runs (open-model prices, plan/03 sections 1 and 7). */
export const STEP_ESTIMATE: { classify: SpendLine[]; level2: SpendLine[]; level3: SpendLine[] } = {
  classify: [{ service: 'tier_s', usd: 0.001 }],
  // One search ($0.005), up to 4 pages read by us (a hosted reader would cost about $0.004 each), 4 extractions on S.
  level2: [
    { service: 'search', usd: 0.005 },
    { service: 'pages', usd: 0.016 },
    { service: 'tier_s', usd: 0.004 },
  ],
  level3: [
    { service: 'social', usd: 0.12 },
    { service: 'tier_s', usd: 0.01 },
  ],
};

export function totalUsd(lines: SpendLine[]): number {
  return lines.reduce((s, l) => s + l.usd, 0);
}

/** Lines merged by service. */
export function byService(lines: SpendLine[]): SpendLine[] {
  const m = new Map<Service, number>();
  for (const l of lines) m.set(l.service, (m.get(l.service) ?? 0) + l.usd);
  return [...m].map(([service, usd]) => ({ service, usd }));
}

// ---------- memory implementations (tests, evaluation, dev) ----------

type LegacyCounter = 'requests' | 'level2' | 'level3';
const LEGACY: Record<LegacyCounter, Meter> = { requests: 'asks', level2: 'live_asks', level3: 'deep_asks' };

/** Per-user meters in memory. Same rules as the database version. */
export class UserQuota implements UsagePort {
  private counts = new Map<string, number>(); // `${day}|${user}|${meter}`
  private spend = new Map<string, number>(); // `${month}|${user}` -> USD
  constructor(
    private readonly clock: Clock,
    private readonly tz: CityTime,
    private readonly limits: FinderLimits = MVP_LIMITS,
  ) {}

  private key(userId: string, m: Meter) {
    return `${localDayKey(this.clock.now(), this.tz)}|${userId}|${m}`;
  }
  private monthKey(userId: string) {
    return `${localDayKey(this.clock.now(), this.tz).slice(0, 7)}|${userId}`;
  }
  async take(userId: string, meter: Meter, cap: number, n = 1): Promise<boolean> {
    const k = this.key(userId, meter);
    const now = this.counts.get(k) ?? 0;
    if (now + n > cap) return false;
    this.counts.set(k, now + n);
    return true;
  }
  async used(userId: string, meter: Meter): Promise<number> {
    return this.counts.get(this.key(userId, meter)) ?? 0;
  }
  async monthSpentUsd(userId: string): Promise<number> {
    return this.spend.get(this.monthKey(userId)) ?? 0;
  }
  async addSpend(userId: string, _meter: Meter, usd: number): Promise<void> {
    const k = this.monthKey(userId);
    this.spend.set(k, (this.spend.get(k) ?? 0) + usd);
  }

  // Sync helpers for tests and the evaluation.
  monthSpent(userId: string): number {
    return this.spend.get(this.monthKey(userId)) ?? 0;
  }
  setMonthSpent(userId: string, usd: number): void {
    this.spend.set(this.monthKey(userId), usd);
  }
  setUsed(userId: string, c: LegacyCounter | Meter, n: number): void {
    const m = (LEGACY as Record<string, Meter>)[c] ?? (c as Meter);
    this.counts.set(this.key(userId, m), n);
  }
  remaining(userId: string, c: LegacyCounter): number {
    const cap = c === 'requests' ? this.limits.requestsPerDay : c === 'level2' ? this.limits.liveWebPerDay : this.limits.deepPerDay;
    return Math.max(0, cap - (this.counts.get(this.key(userId, LEGACY[c])) ?? 0));
  }
}

/** The company breaker in memory: one cap per service per day. Alerts at 70%, trips at 100%. */
export class BudgetBreaker implements BudgetPort {
  private spent = new Map<string, number>();
  private alerted = new Set<string>();
  private forced = new Set<string>();
  readonly alerts: BudgetAlert[] = [];
  readonly caps: Record<Service, number>;

  constructor(
    private readonly clock: Clock,
    private readonly tz: CityTime,
    caps: Partial<Record<Service, number>> = {},
    private readonly onAlert?: (a: BudgetAlert) => void,
  ) {
    this.caps = { ...BUILD_CAPS_USD, ...caps };
  }

  private day() {
    return localDayKey(this.clock.now(), this.tz);
  }
  private key(s: Service) {
    return `${this.day()}|${s}`;
  }
  spentToday(s: Service): number {
    return this.spent.get(this.key(s)) ?? 0;
  }
  async state(s: Service): Promise<BreakerState> {
    if (this.forced.has(this.key(s))) return 'tripped';
    const spent = this.spentToday(s);
    const cap = this.caps[s];
    return spent >= cap ? 'tripped' : spent >= cap * 0.7 ? 'warn_70' : 'ok';
  }
  async reserve(lines: SpendLine[]): Promise<boolean> {
    const merged = byService(lines);
    for (const l of merged) {
      if (this.forced.has(this.key(l.service))) return false;
      if (this.spentToday(l.service) + l.usd > this.caps[l.service]) return false;
    }
    for (const l of merged) this.spent.set(this.key(l.service), this.spentToday(l.service) + l.usd);
    return true;
  }
  async settle(reserved: SpendLine[], actual: SpendLine[]): Promise<void> {
    for (const l of byService(reserved)) this.spent.set(this.key(l.service), Math.max(0, this.spentToday(l.service) - l.usd));
    await this.record(actual);
    // A service that was reserved but not used still gets its alert check.
    for (const l of byService(reserved)) this.alert(l.service);
  }
  async record(actual: SpendLine[]): Promise<void> {
    for (const l of byService(actual)) {
      this.spent.set(this.key(l.service), this.spentToday(l.service) + l.usd);
      this.alert(l.service);
    }
  }
  private alert(s: Service) {
    const total = this.spentToday(s);
    const cap = this.caps[s];
    for (const [ratio, kind] of [
      [0.7, 'warning_70'],
      [1, 'tripped_100'],
    ] as const) {
      const ak = `${this.key(s)}|${kind}`;
      if (total >= cap * ratio && !this.alerted.has(ak)) {
        this.alerted.add(ak);
        const a: BudgetAlert = { service: s, day: this.day(), spentUsd: total, capUsd: cap, kind };
        this.alerts.push(a);
        this.onAlert?.(a);
      }
    }
  }

  // Sync helpers for tests, the evaluation and the breaker demo.
  setSpent(s: Service, usd: number): void {
    this.spent.set(this.key(s), usd);
  }
  /** Trips a service for today whatever its spend (the ops "trip it now" switch). */
  trip(s: Service): void {
    this.forced.add(this.key(s));
  }
}
