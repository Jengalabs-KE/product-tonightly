/**
 * `track()` for the app, the web app and the guest page.
 *
 *   const analytics = createAnalytics({ platform: "ios", appVersion: "1.0.0", transport: httpTransport({ baseUrl }) });
 *   analytics.setContext({ cityId, areaId, screen: "plan/vote" });
 *   analytics.track("vote_cast", { value: "love", via: "swipe" }, { planId });
 *
 * Events wait in memory and go in batches (every 10 seconds, at 20 events, or on `flush()`).
 * A failed send keeps them for the next try, up to `maxQueue`; the oldest go first when full.
 * Nothing is written to cookies or browser storage unless the app passes a `storage` adapter
 * (the phone app may, for offline nights; the web does not, per docs/legal/06).
 */
import { MAX_BATCH, type Platform, type PropValue, type TrackBatchResponse, type TrackedEvent } from "./contract.js";
import type { ClientEventName, EventName, PropsOf, Screen } from "./plan.js";
import { checkEvent } from "./validate.js";
import type { Transport } from "./transport.js";

export interface Context {
  cityId?: string;
  areaId?: string;
  screen?: Screen;
}

export interface Refs {
  placeId?: string;
  eventId?: string;
  planId?: string;
}

/** Optional place to keep unsent events across app restarts. */
export interface QueueStorage {
  load(): Promise<TrackedEvent[]> | TrackedEvent[];
  save(events: TrackedEvent[]): Promise<void> | void;
}

export interface AnalyticsOptions {
  platform: Platform;
  appVersion?: string;
  transport: Transport;
  /** Throw on a bad event instead of dropping it. On by default outside production builds. */
  strict?: boolean;
  batchSize?: number;
  flushIntervalMs?: number;
  maxQueue?: number;
  storage?: QueueStorage;
  /** Off switch, for example in automated store review or when a test says so. */
  enabled?: boolean;
  now?: () => Date;
  newId?: () => string;
  onDrop?: (reason: string, event: Partial<TrackedEvent>) => void;
}

export interface Analytics {
  /** Records one event from the tracking plan. Returns false if it was dropped. */
  track<N extends ClientEventName>(name: N, props: PropsOf<N>, refs?: Refs): boolean;
  setContext(ctx: Context): void;
  /** Starts a new session ID (call on app open and after sign-in or sign-out). */
  newSession(): string;
  /** Sends what is waiting. Resolves with the server's answer, or null if nothing was sent. */
  flush(): Promise<TrackBatchResponse | null>;
  /** Drops what is waiting, unsent (when a session ends: it must not go out under the next person). */
  discard(): void;
  /** Events waiting to be sent. */
  pending(): number;
  shutdown(): Promise<void>;
}

function defaultId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  // Fallback for old runtimes: v4 layout from Math.random (IDs only need to be unique, not secret).
  const h = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < 32; i++) s += h[Math.floor(Math.random() * 16)];
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-${h[8 + Math.floor(Math.random() * 4)]}${s.slice(17, 20)}-${s.slice(20, 32)}`;
}

function isProduction(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env?.NODE_ENV === "production";
}

/** Builds one checked event. Used by `track()` and by the API and worker for server events. */
export function buildEvent<N extends EventName>(
  name: N,
  props: PropsOf<N>,
  base: { platform: Platform; appVersion?: string; sessionId?: string; now?: Date; id?: string } & Context & Refs,
): TrackedEvent {
  const e: TrackedEvent = {
    id: base.id ?? defaultId(),
    name,
    occurred_at: (base.now ?? new Date()).toISOString(),
    platform: base.platform,
    properties: props as Record<string, PropValue>,
  };
  if (base.sessionId) e.session_id = base.sessionId;
  if (base.appVersion) e.app_version = base.appVersion;
  if (base.cityId) e.city_id = base.cityId;
  if (base.areaId) e.area_id = base.areaId;
  if (base.screen) e.screen = base.screen;
  if (base.placeId) e.place_id = base.placeId;
  if (base.eventId) e.event_id = base.eventId;
  if (base.planId) e.plan_id = base.planId;
  return e;
}

export function createAnalytics(opts: AnalyticsOptions): Analytics {
  const now = opts.now ?? (() => new Date());
  const newId = opts.newId ?? defaultId;
  const strict = opts.strict ?? !isProduction();
  const batchSize = Math.min(opts.batchSize ?? 20, MAX_BATCH);
  const maxQueue = opts.maxQueue ?? 500;
  const enabled = opts.enabled ?? true;
  let ctx: Context = {};
  let sessionId = newId();
  let queue: TrackedEvent[] = [];
  let sending: Promise<TrackBatchResponse | null> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let loaded = !opts.storage;

  const drop = (reason: string, e: Partial<TrackedEvent>) => {
    opts.onDrop?.(reason, e);
    if (strict) throw new Error(`analytics: ${e.name ?? "event"} refused (${reason})`);
  };

  const persist = () => {
    if (opts.storage) void Promise.resolve(opts.storage.save(queue)).catch(() => undefined);
  };

  const load = async () => {
    if (loaded || !opts.storage) return;
    loaded = true;
    try {
      const saved = await opts.storage.load();
      // Keep only events that still pass (old ones age out at 7 days).
      const ok = saved.filter((e) => checkEvent(e, now()) === null);
      queue = [...ok, ...queue].slice(-maxQueue);
    } catch {
      /* a broken store never stops tracking */
    }
  };

  const sendOnce = async (): Promise<TrackBatchResponse | null> => {
    await load();
    if (queue.length === 0) return null;
    const batch = queue.slice(0, batchSize);
    let res: TrackBatchResponse;
    try {
      res = await opts.transport.send({ events: batch });
    } catch {
      return null; // keep the batch for the next try
    }
    // By event, not by count: the queue may have been emptied while this was on its way.
    queue = queue.filter((e) => !batch.includes(e));
    persist();
    return res;
  };

  const flush = async (): Promise<TrackBatchResponse | null> => {
    if (sending) return sending;
    sending = (async () => {
      await load();
      let last: TrackBatchResponse | null = null;
      const total = { accepted: 0, duplicates: 0, rejected: 0, reasons: {} as TrackBatchResponse["reasons"] };
      // Send in batches until empty or a send fails.
      while (queue.length > 0) {
        const before = queue.length;
        last = await sendOnce();
        if (!last || queue.length === before) break;
        total.accepted += last.accepted;
        total.duplicates += last.duplicates;
        total.rejected += last.rejected;
        for (const [k, n] of Object.entries(last.reasons)) {
          const key = k as keyof TrackBatchResponse["reasons"];
          total.reasons[key] = (total.reasons[key] ?? 0) + (n ?? 0);
        }
      }
      return last ? total : null;
    })().finally(() => {
      sending = null;
    });
    return sending;
  };

  if (enabled && (opts.flushIntervalMs ?? 10_000) > 0) {
    timer = setInterval(() => void flush().catch(() => undefined), opts.flushIntervalMs ?? 10_000);
    (timer as { unref?: () => void }).unref?.();
  }

  return {
    track(name, props, refs) {
      if (!enabled) return false;
      const e = buildEvent(name, props, {
        platform: opts.platform,
        appVersion: opts.appVersion,
        sessionId,
        now: now(),
        id: newId(),
        ...ctx,
        ...refs,
      });
      const why = checkEvent(e, now());
      if (why) {
        drop(why, e);
        return false;
      }
      queue.push(e);
      if (queue.length > maxQueue) {
        const lost = queue.splice(0, queue.length - maxQueue);
        for (const l of lost) opts.onDrop?.("queue_full", l);
      }
      persist();
      if (queue.length >= batchSize) void flush().catch(() => undefined);
      return true;
    },
    setContext(next) {
      ctx = { ...ctx, ...next };
    },
    newSession() {
      sessionId = newId();
      return sessionId;
    },
    flush,
    discard() {
      queue = [];
      persist();
    },
    pending: () => queue.length,
    async shutdown() {
      if (timer) clearInterval(timer);
      timer = null;
      await flush().catch(() => null);
    },
  };
}
