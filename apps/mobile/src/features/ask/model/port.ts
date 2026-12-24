/**
 * What the Ask screens need from Tilly. Two implementations:
 * - `fixtureTilly` (model/fixtureTilly.ts): made-up Nairobi from packages/fixtures, on the phone, no
 *   network. Used until B28 adds the Ask routes, and by tests and flow F-6.
 * - `liveTilly` (model/liveTilly.ts): the proposed `POST /ask` stream and friends (README).
 */
import type { AskFeedback, AskQuota, AskRequest, AskStreamEvent } from "./contract";

export interface TillyPort {
  readonly mode: "fixture" | "live";
  /**
   * Streams one answer. A voice Ask is turned into text first (English, Swahili, Sheng) and the
   * stream starts with "heard". Resolves after the last event; rejects on a broken connection.
   */
  ask(req: AskRequest, onEvent: (e: AskStreamEvent) => void, signal?: AbortSignal): Promise<void>;
  /** "Wrong or missing? Tell us." */
  feedback(f: AskFeedback): Promise<void>;
  /** What is left today, before the first Ask of a visit. */
  quota(): Promise<AskQuota>;
}

/** Tilly's fixed lines (B04 `guardrails/topic.ts`, COPY), so both modes say the same thing. */
export const COPY = {
  offTopic: "I help with going out: food, things to do, events, family days and getaways. Try 'brunch this Sunday'.",
  unsafe: "Sorry, I can't help with that. I can help you find a good night out instead.",
  rateLimited: "You have reached today’s limit of finder requests. Come back tomorrow, or browse the feeds.",
  budgetBreaker: "Live search is busy right now; here is what we already know.",
  monthlyLimitReached: "You have used this month’s live searches, so these come from what we already know.",
  liveLimitReached: "You have used today’s live web searches, so these come from what we already know.",
  sourcesSlow: "Some sources were slow; showing what we have.",
  feedback: "Wrong or missing? Tell us",
  onlyUnconfirmed: "I found this on the web, but haven't confirmed it yet. Check the link before you go.",
  vague: "What are you in the mood for?",
  down: "I can't answer right now. You can still search our places and events.",
  bookingNeedsTap: "To book, tap Plan this or open the place. You'll see the exact details before anything is sent.",
} as const;
