/**
 * One conversation with Tilly: each Ask is a turn that fills in as its stream arrives. A pure reducer,
 * so the screen and the tests share one set of rules.
 */
import type { AskAnswer, AskOption, AskQuota, AskStreamEvent } from "./contract";
import type { FailReason } from "./errors";
import { COPY } from "./port";

export interface Turn {
  id: string;
  /** What the person asked (for voice: what Tilly heard, once known). */
  text: string;
  mode: "text" | "voice";
  /** "stopped": a newer Ask replaced it before it finished. */
  status: "streaming" | "done" | "failed" | "stopped";
  runId?: string;
  understood: string[];
  /** The step running now, if any. */
  searching: { step: "ours" | "web"; detail?: string } | null;
  /** Whether a live web search ran (for the "Searching the web" row and the caps line). */
  usedWeb: boolean;
  options: AskOption[];
  /** The quiet lines under the list, also when the answer was cut short. */
  goodToKnow?: string[];
  answer?: AskAnswer;
  error?: string;
  /** Why it failed, so each failure has its own state (offline, error, slow, cut). */
  failure?: FailReason;
}

export interface Thread {
  turns: Turn[];
  quota?: AskQuota;
}

export type ThreadAction =
  | { type: "start"; id: string; text: string; mode: "text" | "voice" }
  | { type: "event"; id: string; event: AskStreamEvent }
  | { type: "fail"; id: string; message: string; reason?: FailReason }
  /** The route said "too many Asks" (HTTP 429): the same state as the daily cap. */
  | { type: "limited"; id: string; message: string }
  | { type: "stop"; id: string }
  /** Not asked after all (the server has a no to Tilly): the turn goes, and the question waits at the card. */
  | { type: "drop"; id: string }
  /** Out of time: ends with the cards already shown, or fails if there are none. */
  | { type: "slow"; id: string; message: string }
  | { type: "quota"; quota: AskQuota }
  | { type: "reset" };

export const EMPTY_THREAD: Thread = { turns: [] };

function patch(t: Thread, id: string, f: (turn: Turn) => Turn): Thread {
  return { ...t, turns: t.turns.map((x) => (x.id === id ? f(x) : x)) };
}

/** A quota line is shown only from whole numbers; anything else keeps the last good one. */
function goodQuota(q: AskQuota | undefined): q is AskQuota {
  return Boolean(q) && [q!.asksLeft, q!.asksPerDay, q!.liveLeft, q!.livePerDay].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0);
}

/** A live find is never shown as Verified, whatever a server sends (plan/03 G8). */
function honest(o: AskOption): AskOption {
  return o.origin === "live" && o.trust === "verified" ? { ...o, trust: "found" } : o;
}

/** A card the screens can draw safely; anything thinner is dropped, never half-shown. */
function usable(o: AskOption): boolean {
  return Boolean(o) && typeof o.refId === "string" && (o.origin === "database" || o.origin === "live") && (o.kind === "place" || o.kind === "event") && typeof o.title === "string"
    && (o.trust === "verified" || o.trust === "found" || o.trust === "unconfirmed") && Array.isArray(o.actions) && Array.isArray(o.sources) && Array.isArray(o.cautions)
    && typeof o.freshness?.checkedAt === "string" && typeof o.freshness?.label === "string";
}

/** Options keep their order and appear once, even if a level repeats one. */
function merge(a: AskOption[], b: AskOption[]): AskOption[] {
  const seen = new Set(a.map((o) => o.refId));
  return [...a, ...b.filter((o) => usable(o) && !seen.has(o.refId)).map(honest)];
}

export function threadReducer(t: Thread, a: ThreadAction): Thread {
  switch (a.type) {
    case "reset":
      return { turns: [], quota: t.quota };
    case "quota":
      return goodQuota(a.quota) ? { ...t, quota: a.quota } : t;
    case "start":
      return { ...t, turns: [...t.turns, { id: a.id, text: a.text, mode: a.mode, status: "streaming", understood: [], searching: null, usedWeb: false, options: [] }] };
    case "fail":
      return patch(t, a.id, (x) => (x.status === "streaming" ? { ...x, status: "failed", searching: null, error: a.message, failure: a.reason ?? "error" } : x));
    case "limited":
      return patch(t, a.id, (x) => (x.status === "streaming" ? { ...x, status: "done", searching: null, answer: { kind: "rate_limited", runId: x.runId ?? "", levelReached: 0, cached: false, message: a.message } } : x));
    case "slow":
      return patch(t, a.id, (x) => {
        if (x.status !== "streaming") return x;
        if (!x.options.length || !x.runId) return { ...x, status: "failed", searching: null, error: a.message, failure: "slow" };
        const answer: AskAnswer = { kind: "options", runId: x.runId, levelReached: x.usedWeb ? 2 : 1, cached: false, intro: "Here's what I found so far.", options: x.options, notes: [COPY.sourcesSlow], feedback: COPY.feedback, followUps: [] };
        return { ...x, status: "done", searching: null, answer };
      });
    case "drop":
      return { ...t, turns: t.turns.filter((x) => x.id !== a.id) };
    case "stop":
      return patch(t, a.id, (x) => (x.status === "streaming" ? { ...x, status: "stopped", searching: null } : x));
    case "event": {
      const e = a.event;
      if (e.type === "run") return { ...patch(t, a.id, (x) => ({ ...x, runId: e.runId })), quota: goodQuota(e.quota) ? e.quota : t.quota };
      if (e.type === "answer") {
        const answer = e.answer;
        // The final answer is the record: its options replace what streamed (same records, final order).
        const final = answer.kind === "options" ? answer.options : answer.kind === "no_results" ? [...(answer.toCheck ?? []), ...answer.closest] : null;
        if (t.turns.find((x) => x.id === a.id)?.status !== "streaming") return t;
        return { ...patch(t, a.id, (x) => ({ ...x, status: "done", searching: null, answer: final ? { ...answer, followUps: (answer as { followUps?: string[] }).followUps ?? [] } as AskAnswer : answer, options: final ? merge([], final) : x.options, goodToKnow: (answer as { goodToKnow?: string[] }).goodToKnow })), quota: goodQuota(e.quota) ? e.quota : t.quota };
      }
      return patch(t, a.id, (x) => {
        if (x.status !== "streaming") return x;
        switch (e.type) {
          case "heard": return { ...x, text: e.text };
          case "understood": return { ...x, understood: e.summary };
          case "searching": return { ...x, searching: { step: e.step, detail: e.detail }, usedWeb: x.usedWeb || e.step === "web" };
          case "options": return { ...x, options: merge(x.options, e.options), goodToKnow: [...new Set([...(x.goodToKnow ?? []), ...(e.goodToKnow ?? [])])] };
          case "error": return { ...x, status: "failed", searching: null, error: e.message, failure: "error" };
        }
      });
    }
  }
}

/** The options a Plan can start from: our own records only (a live find has no record yet). */
export function plannable(options: AskOption[]): AskOption[] {
  return options.filter((o) => o.origin === "database" && o.actions.some((x) => x.kind === "plan_this"));
}
