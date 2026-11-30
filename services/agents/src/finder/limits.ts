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

/** Money booked against one person's month before a paid step; settled with the real cost after. */
export interface SpendHold {
  userId: string;
  meter: Meter;
  /** The local day the hold was booked on (settled on the same day, even past midnight). */
  day: string;
  usd: number;
}

export interface UsagePort {
  /** Counts `n` uses of `meter` today if that keeps it at or under `cap`. False (and nothing counted) otherwise. */
  take(userId: string, meter: Meter, cap: number, n?: number): Promise<boolean>;
  used(userId: string, meter: Meter): Promise<number>;
  /** This person's Tilly spend this month (city time), in USD, holds included. */
  monthSpentUsd(userId: string): Promise<number>;
  /**
   * Books `usd` against the person's month if the month (spend and open holds) stays at or under
   * `capUsd`, in one step. Null, and nothing booked, otherwise. This is what makes the monthly cap hard.
   */
  reserveSpend(userId: string, meter: Meter, usd: number, capUsd: number): Promise<SpendHold | null>;
  /** Swaps a hold for the real cost. */
  settleSpend(hold: SpendHold, actualUsd: number): Promise<void>;
  /** Adds spend that had no hold (it already happened). */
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

/** Company spend booked before a paid step, on the day it was booked. */
export interface BudgetHold {
  day: string;
  lines: SpendLine[];
}

export interface BudgetPort {
  /**
   * Books every line, or none. Null when any service would go over its cap (or is tripped). A
   * refusal because settled spend plus this step would pass the cap trips the service (and raises
   * the 100% alert once).
   */
  reserve(lines: SpendLine[]): Promise<BudgetHold | null>;
  /** Swaps a reservation for the real spend, on the reservation's day. Alerts fire here, once each. */
  settle(hold: BudgetHold, actual: SpendLine[]): Promise<void>;
  /** Records spend that had no reservation (it cannot be refused: it already happened). */
  record(actual: SpendLine[]): Promise<void>;
  state(service: Service): Promise<BreakerState>;
}

/** Start caps from plan/03 section 7: $5 a day per service in the build ($15 beta, $40 launch, set in app_config). */
export const BUILD_CAPS_USD: Record<Service, number> = { tier_s: 5, tier_l: 5, stt: 5, search: 5, pages: 5, social: 5 };

export interface StepEstimates {
  classify: SpendLine[];
  extract: SpendLine[];
  level2: SpendLine[];
  level3: SpendLine[];
  takeDraft: SpendLine[];
}

/**
 * The most one step can cost, booked before it runs, from the configured prices: the longest input
 * each call accepts (characters / 4, plus the fixed instructions), its output limit, the most calls
 * the step makes, and half again for languages that use more tokens. A step should never settle
 * above its booking, so the caps hold.
 */
export function stepEstimates(o: { inPerM: number; outPerM: number; searchPerCall: number; pagesPerRequest: number; socialPerPull?: number }): StepEstimates {
  const call = (inTokens: number, outTokens: number) => ((inTokens * o.inPerM + outTokens * o.outPerM) / 1_000_000) * 1.5;
  const classify = call(250 + 500 / 4 + 60, 300); // finder/classify.ts: 500 characters, 300 tokens out
  const extract = call(150 + 6000 / 4 + 60, 600); // guardrails/untrusted.ts: 6,000 characters, 600 tokens out
  return {
    classify: [{ service: 'tier_s', usd: classify }],
    extract: [{ service: 'tier_s', usd: extract }],
    level2: [
      { service: 'search', usd: o.searchPerCall },
      { service: 'tier_s', usd: extract * o.pagesPerRequest },
    ],
    level3: [
      { service: 'social', usd: o.socialPerPull ?? 0.12 },
      { service: 'tier_s', usd: extract * 10 },
    ],
    takeDraft: [{ service: 'tier_s', usd: call(200 + 4000 / 4, 700) }], // review/helper.ts: 4,000 characters, 700 out
  };
}

/** The estimates at the planning prices (tier S $0.08 / $0.35, Brave $0.005). */
export const STEP_ESTIMATE: StepEstimates = stepEstimates({ inPerM: 0.08, outPerM: 0.35, searchPerCall: 0.005, pagesPerRequest: 4 });

/** A cost that is not a number means "we cannot know": the booked estimate stands for it. */
export function keepHoldWhereUnknown(hold: BudgetHold, actual: SpendLine[]): SpendLine[] {
  return actual.map((l) => (Number.isFinite(l.usd) ? l : { service: l.service, usd: hold.lines.find((h) => h.service === l.service)?.usd ?? 0 }));
}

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
  async reserveSpend(userId: string, meter: Meter, usd: number, capUsd: number): Promise<SpendHold | null> {
    const k = this.monthKey(userId);
    const now = this.spend.get(k) ?? 0;
    if (!(usd >= 0) || now + usd > capUsd) return null;
    this.spend.set(k, now + usd);
    return { userId, meter, day: localDayKey(this.clock.now(), this.tz), usd };
  }
  async settleSpend(hold: SpendHold, actualUsd: number): Promise<void> {
    const k = `${hold.day.slice(0, 7)}|${hold.userId}`;
    this.spend.set(k, Math.max(0, (this.spend.get(k) ?? 0) - hold.usd + (Number.isFinite(actualUsd) ? actualUsd : hold.usd)));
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
  private reserved = new Map<string, number>();
  private alerted = new Set<string>();
  private forced = new Set<string>();
  private tripped = new Set<string>();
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
  private key(s: Service, day = this.day()) {
    return `${day}|${s}`;
  }
  /** Settled spend today (open reservations not included). */
  spentToday(s: Service): number {
    return this.spent.get(this.key(s)) ?? 0;
  }
  private reservedToday(s: Service, day = this.day()): number {
    return this.reserved.get(this.key(s, day)) ?? 0;
  }
  async state(s: Service): Promise<BreakerState> {
    if (this.forced.has(this.key(s)) || this.tripped.has(this.key(s))) return 'tripped';
    const spent = this.spentToday(s);
    const cap = this.caps[s];
    return spent >= cap ? 'tripped' : spent >= cap * 0.7 ? 'warn_70' : 'ok';
  }
  async reserve(lines: SpendLine[]): Promise<BudgetHold | null> {
    const merged = byService(lines);
    const day = this.day();
    for (const l of merged) {
      const k = this.key(l.service, day);
      if (this.forced.has(k) || this.tripped.has(k)) return null;
      if (!(l.usd >= 0)) return null;
      const settled = this.spent.get(k) ?? 0;
      if (settled + l.usd > this.caps[l.service]) {
        // Real spend leaves no room for even this step: the breaker trips (and says so once).
        this.tripped.add(k);
        this.alert(l.service, day, 'tripped_100');
        return null;
      }
      if (settled + this.reservedToday(l.service, day) + l.usd > this.caps[l.service]) return null;
    }
    for (const l of merged) this.reserved.set(this.key(l.service, day), this.reservedToday(l.service, day) + l.usd);
    return { day, lines: merged };
  }
  async settle(hold: BudgetHold, actual: SpendLine[]): Promise<void> {
    for (const l of hold.lines) this.reserved.set(this.key(l.service, hold.day), Math.max(0, this.reservedToday(l.service, hold.day) - l.usd));
    this.add(keepHoldWhereUnknown(hold, actual), hold.day);
  }
  async record(actual: SpendLine[]): Promise<void> {
    this.add(actual, this.day());
  }
  private add(actual: SpendLine[], day: string) {
    for (const l of byService(actual)) {
      const k = this.key(l.service, day);
      const usd = Number.isFinite(l.usd) && l.usd > 0 ? l.usd : 0;
      const total = (this.spent.get(k) ?? 0) + usd;
      this.spent.set(k, total);
      if (total >= this.caps[l.service] * 0.7) this.alert(l.service, day, 'warning_70');
      if (total >= this.caps[l.service]) this.alert(l.service, day, 'tripped_100');
    }
  }
  private alert(s: Service, day: string, kind: BudgetAlert['kind']) {
    const ak = `${this.key(s, day)}|${kind}`;
    if (this.alerted.has(ak)) return;
    this.alerted.add(ak);
    const a: BudgetAlert = { service: s, day, spentUsd: this.spent.get(this.key(s, day)) ?? 0, capUsd: this.caps[s], kind };
    this.alerts.push(a);
    this.onAlert?.(a);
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
