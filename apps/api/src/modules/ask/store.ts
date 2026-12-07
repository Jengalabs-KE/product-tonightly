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
import { NAIROBI, RUNG_BUCKETS, byService, keepHoldWhereUnknown, rungOfOutcome, type BreakerState, type BudgetAlert, type BudgetHold, type BudgetPort, type Clock, type Meter, type RungBucket, type Service, type SpendHold, type SpendLine, type UsagePort } from "./agents";
import { localDay } from "./time";

const micro = (usd: number) => Math.max(0, Math.round(usd * 1_000_000));
const usd = (m: number | string | bigint) => Number(m) / 1_000_000;

function asMicro(ls: SpendLine[]): Record<string, number> {
  // A cost that is not a number is booked as zero here; the caller's hold keeps the estimate.
  return Object.fromEntries(byService(ls).map((l) => [l.service, Number.isFinite(l.usd) ? micro(l.usd) : 0]));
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

  async reserveSpend(userId: string, meter: Meter, usd: number, capUsd: number): Promise<SpendHold | null> {
    const day = this.day();
    const [row] = await this.deps.db.service(userId, (tx) => tx<{ ok: boolean }[]>`
      select private.b28_month_reserve(${userId}, ${day}::date, ${meter}, ${micro(usd)}, ${micro(capUsd)}) as ok`);
    return row?.ok ? { userId, meter, day, usd } : null;
  }

  async settleSpend(hold: SpendHold, actualUsd: number): Promise<void> {
    // A cost that is not a number keeps the whole hold: never less than was booked.
    const actual = Number.isFinite(actualUsd) ? actualUsd : hold.usd;
    await this.deps.db.service(hold.userId, (tx) => tx`
      select private.b28_month_settle(${hold.userId}, ${hold.day}::date, ${hold.meter}, ${micro(hold.usd)}, ${micro(actual)})`);
  }

  async addSpend(userId: string, meter: Meter, amountUsd: number): Promise<void> {
    if (!(amountUsd > 0)) return;
    await this.deps.db.service(userId, (tx) => tx`select private.b28_usage_spend(${userId}, ${this.day()}::date, ${meter}, ${micro(amountUsd)})`);
  }
}


export class DbBudget implements BudgetPort {
  constructor(
    private readonly deps: Deps,
    private readonly clock: Clock,
    private readonly onAlert?: (a: BudgetAlert) => void,
  ) {}

  private day() {
    return localDay(this.clock.now(), NAIROBI);
  }

  async reserve(ls: SpendLine[]): Promise<BudgetHold | null> {
    const day = this.day();
    const lines = byService(ls);
    const [row] = await this.deps.db.service(null, (tx) => tx<{ ok: boolean; alerts: string[] }[]>`
      select ok, alerts from private.b28_budget_reserve(${day}::date, ${tx.json(asMicro(lines))})`);
    for (const s of row?.alerts ?? []) await this.alert({ service: s as Service, day, kind: "tripped_100" });
    return row?.ok ? { day, lines } : null;
  }

  async settle(hold: BudgetHold, actual: SpendLine[]): Promise<void> {
    await this.apply(hold.day, asMicro(hold.lines), asMicro(keepHoldWhereUnknown(hold, actual)));
  }

  async record(actual: SpendLine[]): Promise<void> {
    if (!actual.length) return;
    await this.apply(this.day(), {}, asMicro(actual));
  }

  private async apply(day: string, reserved: Record<string, number>, actual: Record<string, number>): Promise<void> {
    if (!Object.keys(reserved).length && !Object.keys(actual).length) return;
    const rows = await this.deps.db.service(null, (tx) => tx<{ service: string; alert: string | null }[]>`
      select service, alert from private.b28_budget_settle(${day}::date, ${tx.json(reserved)}, ${tx.json(actual)})`);
    for (const r of rows) if (r.alert) await this.alert({ service: r.service as Service, day, kind: r.alert as BudgetAlert["kind"] });
  }

  /** Each alert is sent once a day (the database remembers it). */
  private async alert(a: Omit<BudgetAlert, "spentUsd" | "capUsd">): Promise<void> {
    const [row] = await this.deps.db.service(null, (tx) => tx<{ spend: string; cap: string }[]>`
      select spend_micro_usd::text as spend, cap_micro_usd::text as cap from public.budget_days where day = ${a.day}::date and service = ${a.service}`);
    const full: BudgetAlert = { ...a, spentUsd: usd(row?.spend ?? 0), capUsd: usd(row?.cap ?? 0) };
    // The founder and ops are told through the log alert until B21's console shows breakers (STATUS request).
    this.deps.log.warn("tilly budget breaker", { service: full.service, day: full.day, kind: full.kind, spentUsd: full.spentUsd, capUsd: full.capUsd });
    this.onAlert?.(full);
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

/**
 * How many Asks each rung of the cost ladder answered, counted from the runs in `agent_runs`
 * (rules, parse cache, answer cache, model, live web; `none` for an Ask stopped before any reading;
 * `unknown` for a run whose outcome is not a finder outcome). The rung comes from the run's
 * `outcome` and `level_used`: facts only, no words of the person's are read or stored here.
 * The count is grouped in the database, so a day of Asks is a handful of rows, not one per Ask.
 */
export type RungCounts = Record<RungBucket | "unknown", number>;

export async function countRungs(deps: Deps, from: Date, to?: Date): Promise<RungCounts> {
  const counts = Object.fromEntries([...RUNG_BUCKETS, "unknown"].map((r) => [r, 0])) as RungCounts;
  const rows = await deps.db.service(null, (tx) => tx<{ outcome: string | null; levelUsed: number | null; n: number }[]>`
    select outcome, level_used, count(*)::int as n from public.agent_runs
     where agent = 'finder' and started_at >= ${from.toISOString()}::timestamptz
       and (${to ? to.toISOString() : null}::timestamptz is null or started_at < ${to ? to.toISOString() : null}::timestamptz)
     group by outcome, level_used`);
  for (const r of rows) counts[rungOfOutcome(r.outcome, r.levelUsed) ?? "unknown"] += r.n;
  return counts;
}

/**
 * Signed-out visitors: 10 Asks a day per device; many phones share one mobile IP (carrier NAT), so
 * the IP only has a high backstop (200 a day). With no device id the IP gets the 10. No live search,
 * no voice; the company breaker still guards the parse.
 */
export class AnonUsage implements UsagePort {
  static readonly ASKS_PER_DAY = 10;
  static readonly IP_BACKSTOP = 200;

  constructor(
    private readonly deps: Deps,
    private readonly subjects: string[],
  ) {}

  private limitOf(subject: string): number {
    const hasDevice = this.subjects.some((s) => s.startsWith("dev:"));
    return subject.startsWith("ip:") && hasDevice ? AnonUsage.IP_BACKSTOP : AnonUsage.ASKS_PER_DAY;
  }

  async take(_userId: string, meter: Meter, cap: number): Promise<boolean> {
    if (meter !== "asks") return false;
    // The device first: if it is over, the IP is not counted at all.
    const ordered = [...this.subjects].sort((a) => (a.startsWith("dev:") ? -1 : 1));
    return this.deps.db.service(null, async (tx) => {
      for (const s of ordered) {
        const bucket = hmac(this.deps.config.hashKey, `ask.anon.day:${s}`).slice(0, 40);
        const [row] = await tx<{ allowed: boolean }[]>`select allowed from private.rate_limit_hit(${bucket}, 86400, ${Math.min(cap, this.limitOf(s))})`;
        if (row?.allowed !== true) return false;
      }
      return true;
    });
  }

  async reserveSpend(userId: string, meter: Meter, usd: number): Promise<SpendHold | null> {
    // No personal month for a visitor: only the parse is ever paid for, under the company breaker.
    return { userId, meter, day: "", usd };
  }

  async settleSpend(): Promise<void> {}

  /** Asks used today by the busiest of this visitor's IP and device. */
  async used(_userId: string, meter: Meter): Promise<number> {
    if (meter !== "asks") return 0;
    const subject = this.subjects.find((s) => s.startsWith("dev:")) ?? this.subjects[0];
    if (!subject) return 0;
    const bucket = hmac(this.deps.config.hashKey, `ask.anon.day:${subject}`).slice(0, 40);
    const [row] = await this.deps.db.service(null, (tx) => tx<{ n: number }[]>`
      select coalesce(max(hits), 0)::int as n from public.rate_limits
       where bucket = ${bucket} and window_start = to_timestamp(floor(extract(epoch from now()) / 86400) * 86400)`);
    return Math.min(row?.n ?? 0, AnonUsage.ASKS_PER_DAY);
  }

  async monthSpentUsd(): Promise<number> {
    return 0;
  }

  async addSpend(): Promise<void> {
    // Visitors' Asks are answered from data (and the parse); the company breaker still counts it.
  }
}
