/**
 * C-AI v1 (docs/legal/07): asked before the first question to Tilly leaves the phone, and never
 * after a "Not now" until the person asks again. Apple 5.1.2(i): the app names the outside AI
 * services and gets permission before the first send.
 *
 * Signed in, the account's latest answer (GET /me/consents) is the truth, so turning it off in
 * Settings asks again here. Signed out, the answer lives on the phone only.
 */
import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import { choose, inDoubt, takenBack } from "../me/data/choices";

export const C_AI = {
  id: "C-AI",
  type: "ai_assistant",
  version: "c-ai-1",
  title: "Ask Tilly, our AI helper?",
  body: "To answer, Plansy sends your question, and the details Tilly needs such as area, time, budget and group size, to an outside AI service: Groq, Cerebras or Google Gemini. When Tilly looks on the web, search words from your question go to Brave Search. We don't send your name, phone number or contacts, so please leave personal details out of your questions. These services may keep what they receive under their own terms. Tilly can get things wrong, so check before you go.",
  yes: "Allow and ask",
  no: "Not now",
  ifNo: "You can still explore places and plan with friends without Tilly.",
} as const;

export type AiAnswer = "yes" | "no" | null;

export const aiKey = (who: string) => `tonightly.ask.ai.${who}`;

/** The current answer: the account's latest when signed in (no answer if that read fails, and `failed` is told), else the phone's. */
export async function aiAnswer(d: { kv: Kv; who: string; api: Client | null; failed?: () => void }): Promise<AiAnswer> {
  if (d.api) {
    const back = takenBack("consent", C_AI.type);
    // Being taken back counts as taken back, whatever the server still says.
    if (back()) return "no";
    try {
      const { consents } = await d.api.call("listConsents");
      if (back()) return "no";
      let latest: (typeof consents)[number] | null = null;
      for (const c of consents) {
        if (c.type !== "ai_assistant") continue;
        if (!latest || new Date(c.at).getTime() >= new Date(latest.at).getTime()) latest = c;
      }
      if (!latest) return null;
      // A yes counts only for the current words (docs/legal/07 rule 9); new words ask again.
      // After a withdrawal that nobody confirmed, a yes may be the one from before it: ask again.
      if (latest.granted) return latest.wordingVersion === C_AI.version && !inDoubt("consent", C_AI.type) ? "yes" : null;
      return "no";
    } catch {
      // Signed in, the account's answer is the truth (it may have been turned off in Settings): ask again.
      d.failed?.();
      return null;
    }
  }
  const v = await d.kv.get(aiKey(d.who)).catch(() => null);
  return v === `yes:${C_AI.version}` ? "yes" : v === "no" ? "no" : null;
}

/**
 * Records the answer: with the API when signed in (ID and version, docs/legal/07 rule 8), and on the
 * phone. Signed in, a "yes" counts only once the API has it; returns false if it did not save, with why in `failed`. A "no" counts from the
 * tap: it is kept until the API has it, also when the page is closed, and leaves a line when it was not saved.
 */
export async function answerAi(d: { kv: Kv; who: string; api: Client | null; analytics: Analytics; surface: string; failed?: (e: unknown) => void }, yes: boolean): Promise<boolean> {
  d.analytics.track(yes ? "consent_given" : "consent_declined", { type: "ai_assistant" });
  const api = d.api;
  if (api) {
    const send = () => api.call("recordConsent", { body: { type: "ai_assistant", granted: yes, wordingVersion: C_AI.version, surface: d.surface } });
    if (!yes) void choose({ about: "consent", field: C_AI.type, value: false, what: "turning off Tilly, the AI helper", queue: C_AI.type, unsure: true, run: async () => (await send()).consent });
    else if (!(await send().then(() => true, (e: unknown) => { d.failed?.(e); return false; }))) return false;
  }
  await d.kv.set(aiKey(d.who), yes ? `yes:${C_AI.version}` : "no").catch(() => undefined);
  return true;
}
