/**
 * The free-host chain (plan/19 row 1.11). Tilly tries each OpenAI-compatible host in order, for
 * example Groq, then Cerebras, then Gemini Flash-Lite, and moves on as each one hits its free limit.
 *
 * Rules:
 * - No waiting inside a person's Ask: each host runs with `retries: 0`, and a failure moves straight
 *   to the next host. Nothing here sleeps.
 * - Moves on after: 429, a quota refusal, 5xx, a time-out, a network error, 401 or 403. A 400 or a
 *   reply that was not JSON also moves on, but does not rest the host (the next Ask may be fine).
 * - A host that hit its limit is rested until its Retry-After passes (or a default). A host whose key
 *   was refused (401, 403) is rested longer; a host that was down or slow, briefly.
 * - When every host fails or is resting, a ModelError is thrown. The finder then answers by its rules.
 * - Booking replies (`booking.read_reply`) go only to hosts named in the booking list. Plan row 1.13:
 *   a host that has not passed the booking-reply rules is never used for bookings. Empty by default,
 *   so the rules read the reply or a person does; a free host never decides a booking.
 * - A booking answer the caller's `check` refuses is not used and the next host is asked. A host is
 *   struck only when a later host's answer to the same call bears the fault out. With
 *   `BOOKING_STRIKES` strikes inside `BOOKING_STRIKE_MS` it reads no bookings until one ages out.
 *   When every answer is refused, the reply is empty, which the reader takes as unclear.
 * - Each host holds only its own key. Every error message is scrubbed of every key in the chain.
 */
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from './provider.js';

export interface ChainHost {
  /** Short name, for example "groq". Used in the booking list, logs and describeLive. */
  name: string;
  provider: ModelProvider;
  /** This host's key, kept only so error text can be scrubbed. Never sent anywhere from here. */
  apiKey?: string;
}

export interface FallbackConfig {
  hosts: ChainHost[];
  /** Host names allowed to read booking replies. Default: none. */
  bookingHosts?: string[];
  /** Injected for tests (milliseconds since 1970). */
  now?: () => number;
  /** Rest after a limit with no Retry-After. Default 60 s. */
  limitRestMs?: number;
  /** Rest after a refused key (401, 403). Default 15 min. */
  authRestMs?: number;
  /** Rest after a 5xx, a time-out or a network error. Default 30 s. */
  downRestMs?: number;
  /** Longest rest a Retry-After can ask for. Default 1 hour, then the host is tried again. */
  maxRestMs?: number;
  /** Called when a host fails or is skipped, for logs. The reason never holds a key. */
  onEvent?: (e: { host: string; event: 'failed' | 'resting' | 'not_for_bookings'; reason: string }) => void;
}

export const BOOKING_TASK = 'booking.read_reply';

/** Two, not one: the check reads words, so one odd but honest reply must not strike a host off. */
export const BOOKING_STRIKES = 2;

/** How long a strike counts: one day. */
export const BOOKING_STRIKE_MS = 86_400_000;

export class FallbackProvider implements ModelProvider {
  readonly name: string;
  private readonly restUntil = new Map<string, number>();
  /** When each host was struck (milliseconds). */
  private readonly strikes = new Map<string, number[]>();
  private readonly now: () => number;
  private readonly bookingHosts: Set<string>;
  private readonly keys: string[];

  constructor(private readonly cfg: FallbackConfig) {
    if (!cfg.hosts.length) throw new ModelError('The model chain has no usable host', 'config');
    const names = cfg.hosts.map((h) => h.name);
    if (new Set(names).size !== names.length) throw new ModelError('A host is named twice in the model chain', 'config');
    this.name = `chain(${names.join(',')})`;
    this.now = cfg.now ?? Date.now;
    this.bookingHosts = new Set((cfg.bookingHosts ?? []).map((h) => h.toLowerCase()));
    this.keys = cfg.hosts.map((h) => h.apiKey).filter((k): k is string => !!k);
  }

  /** Host names in order, with whether each is resting now. For the health check. */
  status(): { host: string; resting: boolean; forBookings: boolean }[] {
    const t = this.now();
    return this.cfg.hosts.map((h) => ({ host: h.name, resting: (this.restUntil.get(h.name) ?? 0) > t, forBookings: this.bookingHosts.has(h.name) && !this.struckOff(h.name) }));
  }

  private struckOff(host: string): boolean {
    return this.recentStrikes(host).length >= BOOKING_STRIKES;
  }

  private recentStrikes(host: string): number[] {
    const t = this.now();
    return (this.strikes.get(host) ?? []).filter((at) => t - at < BOOKING_STRIKE_MS);
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    const failures: string[] = [];
    const booking = req.task === BOOKING_TASK;
    let allowed = 0;
    let refused: ModelResponse | undefined;
    // Refused answers waiting for a later host to bear them out.
    let doubted: { host: string; strikeIf: (laterAnswer: string) => boolean | undefined }[] = [];
    for (const h of this.cfg.hosts) {
      if (booking && (!this.bookingHosts.has(h.name) || this.struckOff(h.name))) {
        const why = this.bookingHosts.has(h.name) ? 'broke the booking-reply rules' : 'not in TILLY_BOOKING_HOSTS';
        this.emit(h.name, 'not_for_bookings', why);
        failures.push(`${h.name}: not used for booking replies`);
        continue;
      }
      allowed++;
      const until = this.restUntil.get(h.name) ?? 0;
      if (until > this.now()) {
        this.emit(h.name, 'resting', `until ${new Date(until).toISOString()}`);
        failures.push(`${h.name}: resting`);
        continue;
      }
      try {
        const res = await h.provider.complete(req);
        this.restUntil.delete(h.name);
        doubted = doubted.filter((d) => {
          const verdict = d.strikeIf(res.text);
          if (verdict) this.strikes.set(d.host, [...this.recentStrikes(d.host), this.now()]);
          return verdict === undefined;
        });
        const fault = req.check?.(res.text);
        if (!fault) return res;
        if (fault.strikeIf) doubted.push({ host: h.name, strikeIf: fault.strikeIf });
        this.emit(h.name, 'failed', fault.why);
        failures.push(`${h.name}: ${fault.why}`);
        refused = res;
        continue;
      } catch (e) {
        if (!(e instanceof ModelError) || e.code === 'budget') throw e;
        const rest = this.restFor(e);
        if (rest > 0) this.restUntil.set(h.name, this.now() + rest);
        const reason = this.scrub(e.message);
        this.emit(h.name, 'failed', reason);
        failures.push(`${h.name}: ${reason}`);
      }
    }
    // Hosts answered, but no answer could be used: nothing of theirs is passed on.
    if (refused) return { ...refused, text: '' };
    const err = new ModelError(`No model host could answer (${failures.join('; ')})`, 'http');
    err.unreachable = true;
    if (booking && !allowed) err.noBookingHost = true;
    throw err;
  }

  /** How long to leave a host alone after this error. 0: try it again on the next call. */
  private restFor(e: ModelError): number {
    const max = this.cfg.maxRestMs ?? 3_600_000;
    if (e.status === 429 || e.limited) return Math.min(max, e.retryAfterMs ?? this.cfg.limitRestMs ?? 60_000);
    if (e.status === 401 || e.status === 403) return this.cfg.authRestMs ?? 900_000;
    if (e.unreachable || (e.status !== undefined && e.status >= 500)) return Math.min(max, e.retryAfterMs ?? this.cfg.downRestMs ?? 30_000);
    return 0;
  }

  private scrub(text: string): string {
    let out = text;
    for (const k of this.keys) out = out.split(k).join('[key]');
    return out;
  }

  private emit(host: string, event: 'failed' | 'resting' | 'not_for_bookings', reason: string): void {
    this.cfg.onEvent?.({ host, event, reason: this.scrub(reason) });
  }
}
