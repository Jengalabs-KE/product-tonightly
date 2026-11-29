import { localDay, localMonth } from '../util/clock.js';
import { REST_OF_AFRICA, type RateCard } from './rates.js';

export type BillingCategory = 'utility' | 'marketing' | 'authentication' | 'service';

export type BudgetLevel = 'ok' | 'warn' | 'over' | 'hard_stop';

export interface SpendCheck {
  allowed: boolean;
  level: BudgetLevel;
  estimateUsd: number;
  reason?: string;
}

interface Charge {
  day: string;
  category: BillingCategory;
  estimateUsd: number;
  /** Set when a status webhook tells us the real outcome. */
  settled?: 'billed' | 'free' | 'refunded';
}

export interface DailyReport {
  day: string;
  budgetUsd: number;
  spentUsd: number;
  percent: number;
  level: BudgetLevel;
  counts: Record<BillingCategory, number>;
  spendByCategory: Record<BillingCategory, number>;
  serviceThisMonth: number;
}

/**
 * Counts messages by category and estimates spend against a daily budget (Nairobi day).
 * - At 70% of the budget an alert fires once a day.
 * - At 100% only essential messages go out (booking messages, "It's on", booking results,
 *   reminders on the day). Everything else falls back to app push.
 * - At 150% (hard stop) only free messages go out (replies inside the free tier and STOP confirmations).
 * Spend is estimated at send time and settled from Meta's status webhooks: a failed message is
 * refunded and a message Meta marks as not billable is free.
 */
export class CostMeter {
  private readonly charges = new Map<string, Charge>();
  private readonly serviceCount = new Map<string, number>();
  private readonly alerted = new Set<string>();
  readonly hardStopRatio = 1.5;
  readonly warnRatio = 0.7;

  constructor(
    private budgetUsd: number,
    private readonly onAlert: (level: 'warn' | 'over' | 'hard_stop', report: DailyReport) => void = () => {},
    private readonly rates: RateCard = REST_OF_AFRICA,
    private readonly timeZone = 'Africa/Nairobi',
  ) {}

  setBudget(usd: number): void {
    this.budgetUsd = usd;
  }

  /** What a message would cost. Utility inside an open window is free; service is free up to the monthly allowance. */
  estimate(category: BillingCategory, windowOpen: boolean, now: Date): number {
    switch (category) {
      case 'utility':
        return windowOpen ? 0 : this.rates.utility;
      case 'marketing':
        return this.rates.marketing;
      case 'authentication':
        return this.rates.authentication;
      case 'service': {
        const used = this.serviceCount.get(localMonth(now, this.timeZone)) ?? 0;
        return used < this.rates.serviceFreePerMonth ? 0 : this.rates.service;
      }
    }
  }

  check(category: BillingCategory, opts: { essential: boolean; windowOpen: boolean }, now: Date): SpendCheck {
    const estimateUsd = this.estimate(category, opts.windowOpen, now);
    const level = this.level(now);
    if (estimateUsd === 0) return { allowed: true, level, estimateUsd };
    if (level === 'hard_stop') return { allowed: false, level, estimateUsd, reason: 'daily WhatsApp budget hard stop reached' };
    if (level === 'over' && !opts.essential) return { allowed: false, level, estimateUsd, reason: 'daily WhatsApp budget used up; only essential messages go out' };
    return { allowed: true, level, estimateUsd };
  }

  /** Call once the API has accepted the message. */
  record(messageId: string, category: BillingCategory, estimateUsd: number, now: Date): void {
    this.charges.set(messageId, { day: localDay(now, this.timeZone), category, estimateUsd });
    if (category === 'service') {
      const m = localMonth(now, this.timeZone);
      this.serviceCount.set(m, (this.serviceCount.get(m) ?? 0) + 1);
    }
    this.maybeAlert(now);
  }

  /** Settle from a status webhook. Meta bills per delivered message. */
  settle(messageId: string, status: string, pricing?: { billable: boolean; category: string; type?: string }): void {
    const c = this.charges.get(messageId);
    if (!c || c.settled === 'refunded' || c.settled === 'free') return;
    if (status === 'failed') {
      c.settled = 'refunded';
      return;
    }
    if (pricing && pricing.billable === false) {
      c.settled = 'free';
      return;
    }
    if (status === 'delivered' || status === 'read') {
      if (pricing && isCategory(pricing.category) && pricing.category !== c.category && c.category !== 'service') {
        // Meta re-classified the template (for example utility judged as marketing).
        c.category = pricing.category;
        c.estimateUsd = pricing.category === 'marketing' ? this.rates.marketing : pricing.category === 'utility' ? this.rates.utility : c.estimateUsd;
      }
      c.settled = 'billed';
    }
  }

  report(now: Date): DailyReport {
    const day = localDay(now, this.timeZone);
    const counts = zero();
    const spend = zero();
    for (const c of this.charges.values()) {
      if (c.day !== day || c.settled === 'refunded') continue;
      counts[c.category] += 1;
      if (c.settled !== 'free') spend[c.category] += c.estimateUsd;
    }
    const spentUsd = round(Object.values(spend).reduce((a, b) => a + b, 0));
    const percent = this.budgetUsd > 0 ? round((spentUsd / this.budgetUsd) * 100) : 100;
    return {
      day,
      budgetUsd: this.budgetUsd,
      spentUsd,
      percent,
      level: levelFor(spentUsd, this.budgetUsd, this.warnRatio, this.hardStopRatio),
      counts,
      spendByCategory: mapValues(spend, round),
      serviceThisMonth: this.serviceCount.get(localMonth(now, this.timeZone)) ?? 0,
    };
  }

  level(now: Date): BudgetLevel {
    return this.report(now).level;
  }

  private maybeAlert(now: Date): void {
    const r = this.report(now);
    if (r.level === 'ok') return;
    const key = `${r.day}:${r.level}`;
    if (this.alerted.has(key)) return;
    this.alerted.add(key);
    this.onAlert(r.level, r);
  }

  /** Retention: charges are aggregated; drop per-message rows older than the given day. */
  sweep(beforeDay: string): number {
    let removed = 0;
    for (const [id, c] of this.charges) {
      if (c.day < beforeDay) {
        this.charges.delete(id);
        removed++;
      }
    }
    return removed;
  }
}

function levelFor(spent: number, budget: number, warn: number, hard: number): BudgetLevel {
  if (budget <= 0) return 'hard_stop';
  if (spent >= budget * hard) return 'hard_stop';
  if (spent >= budget) return 'over';
  if (spent >= budget * warn) return 'warn';
  return 'ok';
}

function isCategory(x: string): x is BillingCategory {
  return x === 'utility' || x === 'marketing' || x === 'authentication' || x === 'service';
}

function zero(): Record<BillingCategory, number> {
  return { utility: 0, marketing: 0, authentication: 0, service: 0 };
}

function mapValues(r: Record<BillingCategory, number>, f: (n: number) => number): Record<BillingCategory, number> {
  return { utility: f(r.utility), marketing: f(r.marketing), authentication: f(r.authentication), service: f(r.service) };
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
