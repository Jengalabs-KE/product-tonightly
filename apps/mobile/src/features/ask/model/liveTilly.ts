/**
 * Tilly over the network: the real Ask routes of apps/api (`src/modules/ask`, B28).
 *
 * - POST /ask                  AskBody → newline-delimited AskStreamEvent (cards stream as they are found)
 * - POST /ask/:runId/feedback  AskFeedback → { ok: true }
 * - GET  /ask/quota            → AskQuota
 *
 * Failures are thrown as `ApiCallError`, the error the shared typed client throws (`createClient` in
 * packages/contracts), so `classify` and `messageFor` read them the same way. The routes themselves
 * are not in `packages/contracts` yet (the API lists them in its own route table), and `POST /ask`
 * answers with a stream, not one JSON body, so this file makes the three calls with the same
 * headers as the typed client: the access token and `x-device-id`.
 *
 * Voice: this client never uploads a voice note. `POST /ask/voice-uploads` leads to a speech-to-text
 * host that costs money, and the rule for now is no paid service (Nilay, 2 Dec 2026). A voice Ask is
 * refused here, before any call; the screen shows "Voice is coming soon".
 */
import { ApiCallError, ErrorBody } from "@tonightly/contracts";
import type { AskFeedback, AskQuota, AskRequest, AskStreamEvent } from "./contract";
import { FAILURE_COPY } from "./failure";
import { COPY, type TillyPort } from "./port";

export interface LiveDeps {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  deviceId: string;
  /** A fetch whose response body can be read as it arrives (expo/fetch on phones): the Ask stream. */
  fetch: typeof fetch;
}

const EVENT_TYPES = new Set(["run", "heard", "understood", "searching", "options", "answer", "error"]);

/** The fields the screens read without checking; a line missing them is dropped, not shown half-made. */
function wellFormed(e: AskStreamEvent): boolean {
  switch (e.type) {
    case "options": return Array.isArray(e.options);
    case "answer": {
      const a = e.answer as { kind?: unknown; runId?: unknown; options?: unknown; closest?: unknown; buttons?: unknown } | undefined;
      if (!a || typeof a.kind !== "string" || typeof a.runId !== "string") return false;
      if (a.kind === "options") return Array.isArray(a.options);
      if (a.kind === "no_results") return Array.isArray(a.closest);
      if (a.kind === "clarify") return Array.isArray(a.buttons);
      return true;
    }
    case "understood": return Array.isArray(e.summary);
    default: return true;
  }
}

/**
 * B04's finder answer calls its ID `requestId` and may leave out the lists the screens read. Fill
 * those in, so an answer passed through as B04 builds it is shown, not dropped or crashed on.
 */
function normalise(e: AskStreamEvent): AskStreamEvent {
  if (e.type !== "answer" || !e.answer || typeof e.answer !== "object") return e;
  const a = { ...(e.answer as unknown as Record<string, unknown>) };
  if (typeof a.runId !== "string" && typeof a.requestId === "string") a.runId = a.requestId;
  if (a.kind === "options" || a.kind === "no_results") {
    if (!Array.isArray(a.notes)) a.notes = [];
    if (typeof a.feedback !== "string") a.feedback = COPY.feedback;
    if (!Array.isArray(a.followUps)) a.followUps = [];
  }
  return { ...e, answer: a as unknown as Extract<AskStreamEvent, { type: "answer" }>["answer"] };
}

/** Splits a byte stream into lines and hands each parsed event on. Unknown lines are skipped. */
export function lineReader(onEvent: (e: AskStreamEvent) => void) {
  let buf = "";
  const take = (line: string) => {
    const s = line.trim();
    if (!s) return;
    try {
      const raw = JSON.parse(s) as AskStreamEvent;
      if (!raw || typeof raw !== "object" || !EVENT_TYPES.has((raw as { type?: string }).type ?? "")) return;
      const e = normalise(raw);
      if (wellFormed(e)) onEvent(e);
    } catch {
      // A half line or a proxy's noise: not an event.
    }
  };
  return {
    push(chunk: string) {
      buf += chunk;
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const l of lines) take(l);
    },
    end() {
      take(buf);
      buf = "";
    },
  };
}

export function liveTilly(d: LiveDeps): TillyPort {
  const url = (p: string) => d.baseUrl.replace(/\/$/, "") + p;
  const headers = async (json = true): Promise<Record<string, string>> => {
    const t = await d.getToken();
    return { ...(json ? { "content-type": "application/json" } : {}), accept: "application/json", "x-device-id": d.deviceId, ...(t ? { authorization: `Bearer ${t}` } : {}) };
  };
  /** One call: a refused connection (offline, no signal) becomes `ApiCallError(0, "network")`; a stopped Ask stays an abort. */
  async function send(input: string, init: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await d.fetch(input, init);
    } catch (e) {
      if (init.signal?.aborted) throw e;
      throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
    }
    if (res.ok) return res;
    // The API's own error shape (`{ error: { code, message, retryAfterSeconds } }`), as the typed client reads it.
    let code: ApiCallError["code"] = res.status === 429 ? "rate_limited" : res.status >= 500 ? "unavailable" : "internal";
    let message = `HTTP ${res.status}`;
    let retry: number | undefined;
    try {
      const parsed = ErrorBody.safeParse(await res.json());
      if (parsed.success) ({ code, message, retryAfterSeconds: retry } = parsed.data.error);
    } catch {
      // Not JSON (a proxy's page): the status says enough.
    }
    throw new ApiCallError(res.status, code, message, retry);
  }

  return {
    mode: "live",

    async quota() {
      const res = await send(url("/ask/quota"), { headers: await headers(false) });
      return (await res.json()) as AskQuota;
    },

    async feedback(f: AskFeedback) {
      await send(url(`/ask/${encodeURIComponent(f.runId)}/feedback`), { method: "POST", headers: await headers(), body: JSON.stringify(f) });
    },

    async ask(req: AskRequest, onEvent, signal) {
      // No voice upload, so nothing paid can be reached from a voice note (see the header).
      if (req.voice || req.mode === "voice") throw new ApiCallError(400, "bad_request", FAILURE_COPY.voice);
      const body = { text: req.text, mode: req.mode, conversationId: req.conversationId, followUpOf: req.followUpOf, channel: req.channel };
      const res = await send(url("/ask"), { method: "POST", headers: { ...(await headers()), accept: "application/x-ndjson" }, body: JSON.stringify(body), signal });
      const lines = lineReader(onEvent);
      const reader = res.body?.getReader?.();
      if (!reader) {
        // No streaming body on this platform: the answer arrives at once.
        lines.push(await res.text().catch(() => ""));
        lines.end();
        return;
      }
      const dec = new TextDecoder();
      // Stopping the turn stops the download too, so the server can stop working on it.
      const stop = () => void reader.cancel?.().catch(() => undefined);
      signal?.addEventListener("abort", stop, { once: true });
      if (signal?.aborted) stop();
      try {
        for (;;) {
          let chunk: ReadableStreamReadResult<Uint8Array>;
          try {
            chunk = await reader.read();
          } catch (e) {
            // The connection dropped part-way: cards already shown stay, and the turn says it could not finish.
            if (signal?.aborted) return;
            throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
          }
          if (chunk.done || signal?.aborted) break;
          lines.push(dec.decode(chunk.value, { stream: true }));
        }
        lines.push(dec.decode());
        lines.end();
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
  };
}
