/**
 * Live Plan totals over Realtime (packages/contracts: private topic `plan:<planId>`, events
 * `totals` and `status`; only approved members may listen, and the payload never names a voter).
 *
 * A small client for the Realtime socket (Phoenix channels, JSON v1), so the app needs no extra
 * package. It joins with the API's access token, sends a heartbeat, swaps in a fresh token when
 * the session refreshes, and reconnects with back-off. When the address or key is not set, or the
 * socket is down, the Plan screens poll `planTotals` instead (usePlan), so totals still move.
 */
import { PlanTotals } from "@tonightly/contracts";
import type { Totals } from "../logic/types";

export interface RealtimeConfig {
  /** e.g. ws://127.0.0.1:54421/realtime/v1 (local) or wss://<project>.supabase.co/realtime/v1 */
  url: string;
  /** The project's public (anon) key. Not a secret; the access token decides what you may hear. */
  apiKey: string;
}

export function realtimeConfig(env: Record<string, string | undefined> = process.env): RealtimeConfig | null {
  const url = env.EXPO_PUBLIC_REALTIME_URL;
  const apiKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !apiKey) return null;
  return { url: url.replace(/\/$/, ""), apiKey };
}

export interface PlanChannelHandlers {
  onTotals(payload: unknown): void;
  onStatus(payload: unknown): void;
  /** True once joined; false when the socket drops (the caller polls meanwhile). */
  onLive(live: boolean): void;
}

interface Frame {
  topic: string;
  event: string;
  payload: Record<string, unknown>;
  ref: string | null;
}

type SocketLike = Pick<WebSocket, "send" | "close" | "readyState"> & {
  onopen: ((this: WebSocket, ev: Event) => unknown) | null;
  onmessage: ((this: WebSocket, ev: MessageEvent) => unknown) | null;
  onclose: ((this: WebSocket, ev: CloseEvent) => unknown) | null;
  onerror: ((this: WebSocket, ev: Event) => unknown) | null;
};

export interface SubscribeOptions {
  config: RealtimeConfig;
  getToken: () => Promise<string | null>;
  makeSocket?: (url: string) => SocketLike;
  heartbeatMs?: number;
  /** How often to offer the socket a fresh token (access tokens live 15 minutes). */
  tokenEveryMs?: number;
}

/**
 * What a "totals" event says for this Plan: the counts, "ask" when it carries none (the Plan is
 * still open, so only the API knows what this person may see), or null when it is not usable.
 */
export function readTotalsEvent(payload: unknown, planId: string): Totals | "ask" | null {
  const p = payload as { planId?: unknown; pitches?: unknown; voters?: unknown } | null;
  if (!p || p.planId !== planId) return null;
  if (p.pitches === undefined && p.voters === undefined) return "ask";
  const parsed = PlanTotals.safeParse(p);
  return parsed.success ? parsed.data : null;
}

/** Listens to one Plan's topic. Returns a function that stops listening. */
export function subscribePlan(planId: string, h: PlanChannelHandlers, o: SubscribeOptions): () => void {
  const topic = `realtime:plan:${planId}`;
  const make = o.makeSocket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  let ws: SocketLike | null = null;
  let ref = 0;
  let joinRef: string | null = null;
  let stopped = false;
  let tries = 0;
  let live = false;
  let beat: ReturnType<typeof setInterval> | null = null;
  let tokenTimer: ReturnType<typeof setInterval> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let lastToken: string | null = null;
  let beatRef: string | null = null;

  const setLive = (v: boolean) => {
    if (live === v) return;
    live = v;
    h.onLive(v);
  };
  const send = (f: Omit<Frame, "ref"> & { join_ref?: string | null }) => {
    if (!ws || ws.readyState !== 1) return null;
    const r = String(++ref);
    ws.send(JSON.stringify({ ...f, ref: r }));
    return r;
  };
  const clearTimers = () => {
    beatRef = null;
    if (beat) clearInterval(beat);
    if (tokenTimer) clearInterval(tokenTimer);
    beat = tokenTimer = null;
  };

  const open = async () => {
    if (stopped) return;
    const token = await o.getToken().catch(() => null);
    if (stopped) return;
    if (!token) {
      setLive(false);
      return schedule();
    }
    lastToken = token;
    const url = `${o.config.url.replace(/^http/, "ws")}/websocket?apikey=${encodeURIComponent(o.config.apiKey)}&vsn=1.0.0`;
    let sock: SocketLike;
    try {
      sock = make(url);
    } catch {
      return schedule();
    }
    ws = sock;
    // Give up on this socket at once: a dead connection can take a minute to finish closing, and we
    // should poll and reconnect now, not then.
    const drop = () => {
      sock.onopen = sock.onmessage = sock.onclose = sock.onerror = null;
      clearTimers();
      if (ws === sock) ws = null;
      setLive(false);
      schedule();
      try {
        sock.close();
      } catch {
        // already closed
      }
    };
    sock.onopen = () => {
      joinRef = send({
        topic,
        event: "phx_join",
        payload: { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: true }, access_token: token },
      });
      // A heartbeat still unanswered at the next beat means the socket is dead (e.g. Wi-Fi to mobile data):
      // close it, so polling speeds up and we reconnect.
      beat = setInterval(() => {
        if (beatRef) return drop();
        beatRef = send({ topic: "phoenix", event: "heartbeat", payload: {} });
      }, o.heartbeatMs ?? 25_000);
      tokenTimer = setInterval(() => void freshToken(), o.tokenEveryMs ?? 5 * 60_000);
    };
    sock.onmessage = (ev) => {
      let f: Frame;
      try {
        f = JSON.parse(String(ev.data)) as Frame;
      } catch {
        return;
      }
      if (f.topic === "phoenix" && f.event === "phx_reply" && f.ref === beatRef) {
        beatRef = null;
        return;
      }
      if (f.topic !== topic) return;
      if (f.event === "phx_reply" && f.ref === joinRef) {
        const ok = (f.payload as { status?: string }).status === "ok";
        if (ok) {
          tries = 0;
          setLive(true);
        } else {
          // Not a member (or the token was refused): stay on polling, try again later.
          drop();
        }
        return;
      }
      if (f.event === "phx_error" || f.event === "phx_close") {
        // The channel dropped: join again with back-off.
        drop();
        return;
      }
      if (f.event === "broadcast") {
        const b = f.payload as { event?: string; payload?: unknown };
        if (b.event === "totals") h.onTotals(b.payload);
        else if (b.event === "status") h.onStatus(b.payload);
      }
    };
    sock.onerror = () => undefined;
    sock.onclose = () => {
      clearTimers();
      ws = null;
      setLive(false);
      schedule();
    };
  };

  const freshToken = async () => {
    const t = await o.getToken().catch(() => null);
    if (t && t !== lastToken) {
      lastToken = t;
      send({ topic, event: "access_token", payload: { access_token: t } });
    }
  };

  const schedule = () => {
    if (stopped || retry) return;
    const wait = Math.min(30_000, 1000 * 2 ** Math.min(tries++, 5));
    retry = setTimeout(() => {
      retry = null;
      void open();
    }, wait);
  };

  void open();
  return () => {
    stopped = true;
    clearTimers();
    if (retry) clearTimeout(retry);
    if (ws) {
      send({ topic, event: "phx_leave", payload: {} });
      ws.onclose = null;
      ws.close();
    }
    ws = null;
  };
}
