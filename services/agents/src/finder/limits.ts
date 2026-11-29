/**
 * Per-user caps and the company-wide daily budget breaker (doc 17, "Depth levels and cost limits").
 * Counters reset at local midnight in the city.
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
}

export const MVP_LIMITS: FinderLimits = {
  requestsPerDay: 20,
  liveWebPerDay: 5,
  deepPerDay: 0,
  pagesPerRequest: 4,
  maxOptions: { app: 8, whatsapp: 3 },
  wallClockMs: { level2: 15_000, level3: 90_000 },
};

export const V1_LIMITS: FinderLimits = { ...MVP_LIMITS, deepPerDay: 2 };

type Counter = 'requests' | 'level2' | 'level3';

export class UserQuota {
  private counts = new Map<string, number>(); // `${day}|${user}|${counter}`
  constructor(
    private readonly clock: Clock,
    private readonly tz: CityTime,
    private readonly limits: FinderLimits,
  ) {}

  private key(userId: string, c: Counter) {
    return `${localDayKey(this.clock.now(), this.tz)}|${userId}|${c}`;
  }
  used(userId: string, c: Counter): number {
    return this.counts.get(this.key(userId, c)) ?? 0;
  }
  cap(c: Counter): number {
    return c === 'requests' ? this.limits.requestsPerDay : c === 'level2' ? this.limits.liveWebPerDay : this.limits.deepPerDay;
  }
  remaining(userId: string, c: Counter): number {
    return Math.max(0, this.cap(c) - this.used(userId, c));
  }
  take(userId: string, c: Counter): void {
    const k = this.key(userId, c);
    this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
  }
  /** For tests and the evaluation: set today's usage. */
  setUsed(userId: string, c: Counter, n: number): void {
    this.counts.set(this.key(userId, c), n);
  }
}

export interface BudgetAlert {
  level: 2 | 3;
  spentUsd: number;
  capUsd: number;
  kind: 'warning_70' | 'tripped_100';
}

/**
 * Daily spend cap per level for the whole company. Alerts at 70%.
 * At 100% that level is skipped and the answer says so honestly.
 */
export class BudgetBreaker {
  private spent = new Map<string, number>();
  private alerted = new Set<string>();
  readonly alerts: BudgetAlert[] = [];

  constructor(
    private readonly clock: Clock,
    private readonly tz: CityTime,
    private readonly capsUsd: Record<2 | 3, number> = { 2: 25, 3: 10 },
    private readonly onAlert?: (a: BudgetAlert) => void,
  ) {}

  private key(level: 2 | 3) {
    return `${localDayKey(this.clock.now(), this.tz)}|${level}`;
  }
  spentToday(level: 2 | 3): number {
    return this.spent.get(this.key(level)) ?? 0;
  }
  /** True when the level can still run a request of about `estimateUsd`. */
  allows(level: 2 | 3, estimateUsd: number): boolean {
    return this.spentToday(level) + estimateUsd <= this.capsUsd[level];
  }
  record(level: 2 | 3, usd: number): void {
    const k = this.key(level);
    const total = (this.spent.get(k) ?? 0) + usd;
    this.spent.set(k, total);
    const cap = this.capsUsd[level];
    for (const [ratio, kind] of [
      [0.7, 'warning_70'],
      [1, 'tripped_100'],
    ] as const) {
      const ak = `${k}|${kind}`;
      if (total >= cap * ratio && !this.alerted.has(ak)) {
        this.alerted.add(ak);
        const a: BudgetAlert = { level, spentUsd: total, capUsd: cap, kind };
        this.alerts.push(a);
        this.onAlert?.(a);
      }
    }
  }
  /** For tests and the evaluation. */
  setSpent(level: 2 | 3, usd: number): void {
    this.spent.set(this.key(level), usd);
  }
}

/** Rough cost of running a level once, used by the breaker before it starts. */
export const LEVEL_ESTIMATE_USD: Record<2 | 3, number> = { 2: 0.04, 3: 0.15 };
