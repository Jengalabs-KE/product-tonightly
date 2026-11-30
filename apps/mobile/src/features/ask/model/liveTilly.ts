/**
 * Tilly over the network: the routes this workstream proposes to B28 and B09 (README, "Routes for B28
 * and B09"). Not used until `packages/contracts` has `askStream`; then `pickTilly` switches to it.
 *
 * - POST /ask                  AskRequest (voice as `voicePath`) → newline-delimited AskStreamEvent
 * - POST /ask/voice-uploads    { contentType, bytes, seconds } → { voicePath, uploadUrl, expiresAt }
 * - POST /ask/:runId/feedback  AskFeedback → { ok: true }
 * - GET  /ask/quota            → AskQuota
 *
 * The phone deletes nothing on the server; the voice note is deleted there once turned into text
 * (C-MIC: at most 7 days).
 */
import type { AskFeedback, AskQuota, AskRequest, AskStreamEvent } from "./contract";
import { COPY, type TillyPort } from "./port";

export interface LiveDeps {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  deviceId: string;
  /** A fetch whose response body can be read as it arrives (expo/fetch on phones): the Ask stream. */
  fetch: typeof fetch;
  /** The plain fetch, for reading the local voice file and the upload PUT (Android). Defaults to `fetch`. */
  plainFetch?: typeof fetch;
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
  async function ok(res: Response): Promise<Response> {
    if (res.ok) return res;
    let msg = `HTTP ${res.status}`;
    try {
      const j = (await res.json()) as { error?: { message?: string } };
      if (j?.error?.message) msg = j.error.message;
    } catch {
      // Not JSON.
    }
    throw new Error(msg);
  }

  return {
    mode: "live",

    async quota() {
      const res = await ok(await d.fetch(url("/ask/quota"), { headers: await headers(false) }));
      return (await res.json()) as AskQuota;
    },

    async feedback(f: AskFeedback) {
      await ok(await d.fetch(url(`/ask/${encodeURIComponent(f.runId)}/feedback`), { method: "POST", headers: await headers(), body: JSON.stringify(f) }));
    },

    async ask(req: AskRequest, onEvent, signal) {
      let voicePath: string | undefined;
      if (req.voice) {
        const plain = d.plainFetch ?? d.fetch;
        const blob = await (await plain(req.voice.uri)).blob();
        const up = await ok(await d.fetch(url("/ask/voice-uploads"), {
          method: "POST", headers: await headers(), signal,
          body: JSON.stringify({ contentType: req.voice.mimeType, bytes: blob.size, seconds: Math.round(req.voice.seconds) }),
        }));
        const { voicePath: path, uploadUrl } = (await up.json()) as { voicePath: string; uploadUrl: string };
        await ok(await plain(uploadUrl, { method: "PUT", headers: { "content-type": req.voice.mimeType }, body: blob, signal }));
        voicePath = path;
      }
      const body = { text: req.text, voicePath, mode: req.mode, conversationId: req.conversationId, followUpOf: req.followUpOf, channel: req.channel };
      const res = await ok(await d.fetch(url("/ask"), { method: "POST", headers: { ...(await headers()), accept: "application/x-ndjson" }, body: JSON.stringify(body), signal }));
      const lines = lineReader(onEvent);
      const reader = res.body?.getReader?.();
      if (!reader) {
        // No streaming body on this platform: the answer arrives at once.
        lines.push(await res.text());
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
          const { done, value } = await reader.read();
          if (done || signal?.aborted) break;
          lines.push(dec.decode(value, { stream: true }));
        }
        lines.push(dec.decode());
        lines.end();
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
  };
}
