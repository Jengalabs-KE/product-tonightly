/**
 * Free-tier pacing for the bake-off (plan/19 row 1.13).
 *
 * The free hosts allow few requests a minute and a fixed number a day. This file keeps a run inside
 * those limits. It wraps `fetch`, so the same pacing covers every call the model adapter makes,
 * retries included:
 * - at most `rpm` requests a minute (an even gap between them);
 * - a 429 with a short Retry-After is waited out, then the request is sent again;
 * - a daily limit (or any wait over `maxWaitMs`) ends the host as "incomplete": the wrapper marks the
 *   pacer as exhausted, answers every later request at once with a 429 and sends nothing more.
 *
 * Only the bake-off may wait like this. A person's Ask in the app may not.
 *
 * Time comes from an injected clock, so tests never wait.
 */

export interface PaceClock {
  /** Milliseconds on any steady scale. */
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const systemPaceClock: PaceClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export interface PacerOptions {
  /** Requests a minute this host allows us. Must be above 0. */
  rpm: number;
  clock?: PaceClock;
  /** The longest we wait for one 429 to clear. Longer than this means a daily or hourly limit. Default 2 minutes. */
  maxWaitMs?: number;
  /** How many 429s in a row we wait out before giving up on the host. Default 6. */
  maxConsecutive429?: number;
}

export interface PacerStats {
  /** Requests that went to the host. */
  requests: number;
  /** 429 answers seen. */
  rateLimited: number;
  /** Total time spent waiting (pacing gaps and 429 waits), in ms. */
  waitedMs: number;
}

/** A daily, hourly or "will not clear" limit says so in the reply; a per-minute one does not. */
const DAILY_TEXT = /per[\s_-]*day|\brpd\b|\btpd\b|daily|per[\s_-]*hour|\btph\b|hourly|quota exceeded for (?:the )?day/i;

export class Pacer {
  private readonly gapMs: number;
  private readonly clock: PaceClock;
  private readonly maxWaitMs: number;
  private readonly maxConsecutive429: number;
  private nextAt = 0;
  private consecutive429 = 0;
  /** Why the host ended, once it has. */
  exhaustedReason?: string;
  readonly stats: PacerStats = { requests: 0, rateLimited: 0, waitedMs: 0 };

  constructor(opts: PacerOptions) {
    if (!(opts.rpm > 0) || !Number.isFinite(opts.rpm)) throw new Error('Pacing needs a requests-per-minute number above 0');
    this.gapMs = Math.ceil(60_000 / opts.rpm);
    this.clock = opts.clock ?? systemPaceClock;
    this.maxWaitMs = opts.maxWaitMs ?? 120_000;
    this.maxConsecutive429 = opts.maxConsecutive429 ?? 6;
  }

  get exhausted(): boolean {
    return this.exhaustedReason !== undefined;
  }

  /** Waits for this request's turn. */
  async turn(): Promise<void> {
    const now = this.clock.now();
    const wait = Math.max(0, this.nextAt - now);
    if (wait > 0) {
      this.stats.waitedMs += wait;
      await this.clock.sleep(wait);
    }
    this.nextAt = Math.max(now, this.nextAt) + this.gapMs;
    this.stats.requests++;
  }

  /** Sleeps through a 429, and keeps the next turn after it. */
  async waitOut(ms: number): Promise<void> {
    this.stats.waitedMs += ms;
    await this.clock.sleep(ms);
    this.nextAt = Math.max(this.nextAt, this.clock.now());
  }

  /** What a 429 means: wait this long and retry, or the host has run out. */
  judge429(retryAfter: string | null, body: string): { waitMs: number } | { exhausted: string } {
    this.stats.rateLimited++;
    this.consecutive429++;
    if (DAILY_TEXT.test(body)) return { exhausted: 'daily limit reached' };
    const waitMs = parseRetryAfterMs(retryAfter, this.clock.now()) ?? Math.min(this.maxWaitMs, 15_000 * 2 ** Math.min(this.consecutive429 - 1, 3));
    if (waitMs > this.maxWaitMs) return { exhausted: `limit needs a wait of ${Math.round(waitMs / 1000)} s (over ${Math.round(this.maxWaitMs / 1000)} s): a daily or hourly limit` };
    if (this.consecutive429 > this.maxConsecutive429) return { exhausted: `still rate limited after ${this.maxConsecutive429} waits` };
    return { waitMs };
  }

  markOk(): void {
    this.consecutive429 = 0;
  }

  markExhausted(reason: string): void {
    this.exhaustedReason ??= reason;
  }
}

/** Retry-After is seconds, or an HTTP date. Returns ms, or undefined when absent or unreadable. */
export function parseRetryAfterMs(value: string | null, nowMs: number): number | undefined {
  if (!value) return undefined;
  const secs = Number(value);
  if (Number.isFinite(secs) && secs >= 0) return Math.ceil(secs * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - nowMs);
}

/** A 429 the pacer makes up once a host has run out, so no request leaves the machine. */
function stoppedResponse(reason: string): Response {
  return new Response(JSON.stringify({ error: { message: `Bake-off stopped for this host: ${reason}` } }), { status: 429, headers: { 'retry-after': '0' } });
}

/**
 * Wraps a fetch so every request is paced and a 429 is waited out or ends the host.
 * Give the model adapter this as `fetchImpl`.
 */
export function pacedFetch(inner: typeof fetch, pacer: Pacer): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    for (;;) {
      if (pacer.exhausted) return stoppedResponse(pacer.exhaustedReason!);
      await pacer.turn();
      const res = await inner(input, init);
      if (res.status !== 429) {
        pacer.markOk();
        return res;
      }
      const body = await res.clone().text();
      const verdict = pacer.judge429(res.headers.get('retry-after'), body);
      if ('exhausted' in verdict) {
        pacer.markExhausted(verdict.exhausted);
        return res;
      }
      await pacer.waitOut(verdict.waitMs);
    }
  }) as typeof fetch;
}
