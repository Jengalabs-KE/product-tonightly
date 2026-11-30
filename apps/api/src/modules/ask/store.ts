/**
 * Tilly's caps and breakers on the database (plan/03 section 7):
 *
 * - `DbUsage`: each signed-in person's meters in `usage_counters` (Asks, live Asks, voice seconds)
 *   and their Tilly spend this month. Check-and-count is one statement (migration b28_01).
 * - `DbBudget`: the company's spend per service per day in `budget_days`. `reserve` books an
 *   estimate before a paid step, all services or none; `settle` swaps it for the real cost and
 *   raises the 70% and 100% alerts once. A crash after `reserve` leaves the estimate booked: the
 *   breaker can over-count, never miss.
 * - `AnonUsage`: signed-out visitors have no row in `users`; their Asks are counted per IP and per
 *   device in `rate_limits`, and they get no live web search (no spend to count).
 *
 * Days are Nairobi days.
 */
import { hmac } from "../../lib/crypto";
import type { Deps } from "../../deps";
import { NAIROBI, byService, type BreakerState, type BudgetAlert, type BudgetPort, type Clock, type Meter, type Service, type SpendLine, type UsagePort } from "./agents";
import { localDay } from "./time";

const micro = (usd: number) => Math.max(0, Math.round(usd * 1_000_000));
const usd = (m: number | string | bigint) => Number(m) / 1_000_000;

function lines(ls: SpendLine[]): Record<string, number> {
  return Object.fromEntries(byService(ls).map((l) => [l.service, micro(l.usd)]));
}

export class DbUsage implements UsagePort {
  constructor(
    private readonly deps: Deps,
    private readonly clock: Clock,
  ) {}

  private day() {
    return localDay(this.clock.now(), NAIROBI);
  }

  async take(userId: string, meter: Meter, cap: number, n = 1): Promise<boolean> {
    const [row] = await this.deps.db.service(userId, (tx) => tx<{ ok: boolean }[]>`
      select private.b28_usage_take(${userId}, ${this.day()}::date, ${meter}, ${cap}, ${n}) as ok`);
    return row?.ok === true;
  }

  async used(userId: string, meter: Meter): Promise<number> {
    const [row] = await this.deps.db.service(userId, (tx) => tx<{ count: number }[]>`
      select count from public.usage_counters where user_id = ${userId} and day = ${this.day()}::date and meter = ${meter}`);
    return row?.count ?? 0;
  }

  async monthSpentUsd(userId: string): Promise<number> {
    const day = this.day();
    const from = `${day.slice(0, 7)}-01`;
    const [row] = await this.deps.db.service(userId, (tx) => tx<{ m: string }[]>`
      select coalesce(sum(cost_micro_usd), 0)::text as m from public.usage_counters
       where user_id = ${userId} and day >= ${from}::date and day < (${from}::date + interval '1 month')`);
    return usd(row?.m ?? 0);
  }

  async addSpend(userId: string, meter: Meter, amountUsd: number): Promise<void> {
    if (amountUsd <= 0) return;
    await this.deps.db.service(userId, (tx) => tx`select private.b28_usage_spend(${userId}, ${this.day()}::date, ${meter}, ${micro(amountUsd)})`);
  }
}

const RANK: Record<string, number> = { ok: 0, warn_70: 1, tripped: 2 };

export class DbBudget implements BudgetPort {
  constructor(
    private readonly deps: Deps,
    private readonly clock: Clock,
    private readonly onAlert?: (a: BudgetAlert) => void,
  ) {}

  private day() {
    return localDay(this.clock.now(), NAIROBI);
  }

  async reserve(ls: SpendLine[]): Promise<boolean> {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ ok: boolean }[]>`
      select private.b28_budget_reserve(${this.day()}::date, ${tx.json(lines(ls))}) as ok`);
    return row?.ok === true;
  }

  async settle(reserved: SpendLine[], actual: SpendLine[]): Promise<void> {
    await this.apply(lines(reserved), lines(actual));
  }

  async record(actual: SpendLine[]): Promise<void> {
    if (!actual.length) return;
    await this.apply({}, lines(actual));
  }

  private async apply(reserved: Record<string, number>, actual: Record<string, number>): Promise<void> {
    if (!Object.keys(reserved).length && !Object.keys(actual).length) return;
    const day = this.day();
    const rows = await this.deps.db.service(null, (tx) => tx<{ service: string; spendMicroUsd: string; capMicroUsd: string; beforeState: string; afterState: string }[]>`
      select service, spend_micro_usd::text, cap_micro_usd::text, before_state, after_state
        from private.b28_budget_settle(${day}::date, ${tx.json(reserved)}, ${tx.json(actual)})`);
    for (const r of rows) {
      if ((RANK[r.afterState] ?? 0) <= (RANK[r.beforeState] ?? 0)) continue;
      const a: BudgetAlert = {
        service: r.service as Service,
        day,
        spentUsd: usd(r.spendMicroUsd),
        capUsd: usd(r.capMicroUsd),
        kind: r.afterState === "tripped" ? "tripped_100" : "warning_70",
      };
      // The founder and ops are told through the log alert until B21's console shows breakers (STATUS request).
      this.deps.log.warn("tilly budget breaker", { service: a.service, day: a.day, kind: a.kind, spentUsd: a.spentUsd, capUsd: a.capUsd });
      this.onAlert?.(a);
    }
  }

  async state(s: Service): Promise<BreakerState> {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ breakerState: BreakerState; forcedTrip: boolean; spend: string; cap: string }[]>`
      select breaker_state, forced_trip, spend_micro_usd::text as spend, private.b28_service_cap(${s})::text as cap
        from public.budget_days where day = ${this.day()}::date and service = ${s}`);
    if (!row) return "ok";
    if (row.forcedTrip || Number(row.spend) >= Number(row.cap)) return "tripped";
    return row.breakerState;
  }

  /** The ops switch: trip a service for today whatever its spend (the breaker demo uses it too). */
  async force(s: Service, tripped: boolean): Promise<void> {
    await this.deps.db.service(null, (tx) => tx`select private.b28_budget_force(${this.day()}::date, ${s}, ${tripped})`);
  }
}

/** Signed-out visitors: Asks counted per IP and per device; no live search, no spend. */
export class AnonUsage implements UsagePort {
  static readonly ASKS_PER_DAY = 10;

  constructor(
    private readonly deps: Deps,
    private readonly subjects: string[],
  ) {}

  async take(_userId: string, meter: Meter, cap: number): Promise<boolean> {
    if (meter !== "asks") return false;
    const max = Math.min(cap, AnonUsage.ASKS_PER_DAY);
    const results = await this.deps.db.service(null, async (tx) => {
      const out: boolean[] = [];
      for (const s of this.subjects) {
        const bucket = hmac(this.deps.config.hashKey, `ask.anon.day:${s}`).slice(0, 40);
        const [row] = await tx<{ allowed: boolean }[]>`select allowed from private.rate_limit_hit(${bucket}, 86400, ${max})`;
        out.push(row?.allowed === true);
      }
      return out;
    });
    return results.every(Boolean);
  }

  /** Asks used today by the busiest of this visitor's IP and device. */
  async used(_userId: string, meter: Meter): Promise<number> {
    if (meter !== "asks") return 0;
    const buckets = this.subjects.map((s) => hmac(this.deps.config.hashKey, `ask.anon.day:${s}`).slice(0, 40));
    const [row] = await this.deps.db.service(null, (tx) => tx<{ n: number }[]>`
      select coalesce(max(hits), 0)::int as n from public.rate_limits
       where bucket = any(${buckets}) and window_start = to_timestamp(floor(extract(epoch from now()) / 86400) * 86400)`);
    return Math.min(row?.n ?? 0, AnonUsage.ASKS_PER_DAY);
  }

  async monthSpentUsd(): Promise<number> {
    return 0;
  }

  async addSpend(): Promise<void> {
    // Visitors' Asks are answered from data (and the parse); the company breaker still counts it.
  }
}
