/**
 * How batches reach the API. `httpTransport` for the apps; `memoryTransport` for tests and demos.
 */
import { TRACK_PATH, type TrackBatchRequest, type TrackBatchResponse } from "./contract.js";
import { checkEvent } from "./validate.js";

export interface Transport {
  send(batch: TrackBatchRequest): Promise<TrackBatchResponse>;
}

export interface HttpTransportOptions {
  /** The API's base address, for example `http://127.0.0.1:5185`. */
  baseUrl: string;
  /** The signed-in session's token, or null for a signed-out visitor. */
  getAuthToken?: () => Promise<string | null> | string | null;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function httpTransport(o: HttpTransportOptions): Transport {
  const f = o.fetch ?? globalThis.fetch;
  const url = o.baseUrl.replace(/\/+$/, "") + TRACK_PATH;
  return {
    async send(batch) {
      const token = o.getAuthToken ? await o.getAuthToken() : null;
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), o.timeoutMs ?? 8000) : null;
      try {
        const res = await f(url, {
          method: "POST",
          headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify(batch),
          keepalive: true, // lets the last batch leave as a web page closes
          signal: ctrl?.signal,
        });
        if (res.status === 400 || res.status === 413) {
          // The server refused the batch as a whole: retrying it would never help.
          return { accepted: 0, duplicates: 0, rejected: batch.events.length, reasons: { bad_shape: batch.events.length } };
        }
        if (!res.ok) throw new Error(`analytics: HTTP ${res.status}`);
        return (await res.json()) as TrackBatchResponse;
      } finally {
        if (t) clearTimeout(t);
      }
    },
  };
}

/** Keeps every accepted event in `sent`, with the database's checks and duplicate rule. */
export function memoryTransport(now: () => Date = () => new Date()): Transport & { sent: TrackBatchRequest["events"] } {
  const sent: TrackBatchRequest["events"] = [];
  const seen = new Set<string>();
  return {
    sent,
    async send(batch) {
      const res: TrackBatchResponse = { accepted: 0, duplicates: 0, rejected: 0, reasons: {} };
      for (const e of batch.events) {
        const why = checkEvent(e, now());
        if (why) {
          res.rejected++;
          res.reasons[why] = (res.reasons[why] ?? 0) + 1;
          continue;
        }
        const key = `${e.id}|${e.occurred_at}`;
        if (seen.has(key)) {
          res.duplicates++;
          continue;
        }
        seen.add(key);
        sent.push(e);
        res.accepted++;
      }
      return res;
    },
  };
}
