import { RetryableError, type PushError, type PushMessage, type PushProvider, type PushReceipt, type PushTicket } from "./types";

/**
 * Expo's push service (https://docs.expo.dev/push-notifications/sending-notifications/). Free; an
 * access token is needed only if "enhanced push security" is switched on in the Expo project
 * (founder's account, not set up). No key exists here, and the tests never call the network: they
 * pass a fake `fetch` and read hand-written answers in Expo's documented shapes
 * (fixtures/expo/README.md).
 *
 * - send: POST /push/send, at most 100 messages a request; one ticket each, in order.
 * - receipts: POST /push/getReceipts with ticket IDs, at most 1,000 a request (we send 300);
 *   receipts are ready about 15 minutes later and kept for about 24 hours.
 * - DeviceNotRegistered (ticket or receipt) means the app was removed: delete that device.
 */

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push";
const SEND_CHUNK = 100;
const RECEIPT_CHUNK = 300;
const TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$/;
const MAX_BYTES = 4096;

export function isExpoToken(t: string): boolean {
  return TOKEN.test(t);
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export interface ExpoOptions {
  fetch: Fetch;
  /** Only if enhanced push security is on. Never logged. */
  accessToken?: string | null;
  baseUrl?: string;
  timeoutMs?: number;
}

const ERRORS: readonly PushError[] = ["DeviceNotRegistered", "MessageTooBig", "MessageRateExceeded", "MismatchSenderId", "InvalidCredentials"];
const asError = (v: unknown): PushError => (ERRORS.includes(v as PushError) ? (v as PushError) : "Unknown");
const short = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");

export class ExpoPush implements PushProvider {
  private readonly base: string;
  constructor(private readonly opts: ExpoOptions) {
    this.base = (opts.baseUrl ?? EXPO_PUSH_URL).replace(/\/$/, "");
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      accept: "application/json",
      "accept-encoding": "gzip, deflate",
      "content-type": "application/json",
    };
    if (this.opts.accessToken) headers.authorization = `Bearer ${this.opts.accessToken}`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.opts.timeoutMs ?? 10_000);
    let res;
    try {
      res = await this.opts.fetch(`${this.base}${path}`, { method: "POST", headers, body: JSON.stringify(body), signal: ctl.signal });
    } catch (e) {
      throw new RetryableError(`push service unreachable: ${e instanceof Error ? e.name : "error"}`);
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429 || res.status >= 500) {
      const after = Number(res.headers.get("retry-after"));
      throw new RetryableError(`push service answered ${res.status}`, Number.isFinite(after) && after > 0 ? after : null);
    }
    const json = (await res.json().catch(() => null)) as { data?: unknown; errors?: { code?: string; message?: string }[] } | null;
    if (res.status >= 400 || !json || json.data === undefined) {
      const code = json?.errors?.[0]?.code ?? `HTTP_${res.status}`;
      // A refused request (bad credentials, malformed) will not get better by retrying.
      throw new Error(`push service refused the request: ${short(code)}`);
    }
    return json.data;
  }

  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const out: PushTicket[] = new Array(messages.length);
    const toSend: { i: number; m: PushMessage }[] = [];
    messages.forEach((m, i) => {
      if (!isExpoToken(m.to)) out[i] = { status: "error", error: "InvalidToken", message: "not an Expo push token" };
      else if (Buffer.byteLength(JSON.stringify(m), "utf8") > MAX_BYTES) out[i] = { status: "error", error: "MessageTooBig", message: "over 4 KB" };
      else toSend.push({ i, m });
    });
    for (let c = 0; c < toSend.length; c += SEND_CHUNK) {
      const chunk = toSend.slice(c, c + SEND_CHUNK);
      const body = chunk.map(({ m }) => ({
        to: m.to,
        title: m.title,
        body: m.body,
        data: m.data,
        sound: "default",
        priority: m.priority,
        channelId: m.channelId,
        ttl: m.ttl,
      }));
      const data = await this.post("/send", body);
      const tickets = Array.isArray(data) ? data : [];
      chunk.forEach(({ i }, k) => {
        const t = tickets[k] as { status?: string; id?: string; message?: string; details?: { error?: string } } | undefined;
        if (t?.status === "ok" && typeof t.id === "string") out[i] = { status: "ok", id: t.id };
        else out[i] = { status: "error", error: asError(t?.details?.error), message: short(t?.message) || "no ticket" };
      });
    }
    return out;
  }

  async receipts(ticketIds: string[]): Promise<Record<string, PushReceipt>> {
    const out: Record<string, PushReceipt> = {};
    for (let c = 0; c < ticketIds.length; c += RECEIPT_CHUNK) {
      const data = (await this.post("/getReceipts", { ids: ticketIds.slice(c, c + RECEIPT_CHUNK) })) as Record<string, unknown>;
      for (const [id, r] of Object.entries(data ?? {})) {
        const x = r as { status?: string; message?: string; details?: { error?: string } };
        out[id] = x.status === "ok" ? { status: "ok" } : { status: "error", error: asError(x.details?.error), message: short(x.message) };
      }
    }
    return out;
  }
}
