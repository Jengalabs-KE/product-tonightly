/**
 * Daily Ask caps for the fixture Tilly (plan/03 section 7; founder decision 18: 5 free live web
 * searches a day at beta). The server keeps the real counters (B28); the phone only shows what the
 * answer says is left. Counters reset at midnight in Nairobi and are kept per account (or per device
 * when signed out).
 */
import { TIERS } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import type { AskQuota } from "./contract";
import { localDayKey } from "./time";

/** pb2b: from the one tier settings file (packages/contracts tiers.ts), as on the server. */
export const ASKS_PER_DAY = TIERS.free.asksPerDay;
/** Founder decision 18 (30 Nov 2026): 5 a day at beta, review cost after 4 weeks. */
export const LIVE_PER_DAY = 5;

export const askKeys = {
  caps: (who: string) => `tonightly.ask.caps.${who}`,
  mic: (who: string) => `tonightly.ask.mic.${who}`,
};

interface Counts {
  day: string;
  asks: number;
  live: number;
}

export class CapsStore {
  constructor(
    private readonly kv: Kv,
    private readonly now: () => number = Date.now,
    readonly perDay = { asks: ASKS_PER_DAY, live: LIVE_PER_DAY },
  ) {}

  private async read(who: string): Promise<Counts> {
    const day = localDayKey(this.now());
    const raw = await this.kv.get(askKeys.caps(who)).catch(() => null);
    try {
      const c = raw ? (JSON.parse(raw) as Counts) : null;
      if (c && c.day === day && Number.isFinite(c.asks) && Number.isFinite(c.live)) return c;
    } catch {
      // A broken value counts as a new day.
    }
    return { day, asks: 0, live: 0 };
  }

  async quota(who: string): Promise<AskQuota> {
    const c = await this.read(who);
    return {
      asksLeft: Math.max(0, this.perDay.asks - c.asks),
      asksPerDay: this.perDay.asks,
      liveLeft: Math.max(0, this.perDay.live - c.live),
      livePerDay: this.perDay.live,
    };
  }

  /** Counts one use; false when the cap is already reached (nothing is counted then). */
  async take(who: string, what: "asks" | "live"): Promise<boolean> {
    const c = await this.read(who);
    if (c[what] >= this.perDay[what]) return false;
    c[what]++;
    await this.kv.set(askKeys.caps(who), JSON.stringify(c)).catch(() => undefined);
    return true;
  }
}
