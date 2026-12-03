/**
 * C-AI v1 (docs/legal/07, DRAFT for the advocate): the ask before a signed-in person's first request
 * to Tilly. The account's newest `ai_chat` row on the server is the answer; the phone keeps nothing of
 * its own, so withdrawing in Settings (or on another phone) takes effect at once. The server is what
 * refuses to call a model without a yes; this file only asks and records.
 *
 * Analytics is not told the type: the analytics plan's consent list does not have `ai_chat` yet
 * (packages/analytics is outside this part), and a strict client refuses an unknown value.
 */
import type { Client } from "@tonightly/contracts";
import { PLATFORM } from "@/src/shell/config";
import { C_AI, latestConsents } from "@/src/features/settings/consents";

/** What the account has said: yes, no, or never asked. */
export type AiAnswer = "yes" | "no" | "unasked";

export async function aiAnswer(api: Client): Promise<AiAnswer> {
  const { consents } = await api.call("listConsents");
  const row = latestConsents(consents).get("ai_chat");
  return !row ? "unasked" : row.granted ? "yes" : "no";
}

/** One answer, stored with the words' version and where it was given (docs/legal/07 rule 8). Throws if the API does not take it. */
export async function recordAi(api: Client, granted: boolean, where: "ask" | "settings"): Promise<void> {
  await api.call("recordConsent", { body: { type: "ai_chat", granted, wordingVersion: C_AI.version, surface: `${PLATFORM}.${where}` } });
}

/** Shown when a spoken Ask is held back because AI is off (voice needs a speech-to-text provider). */
export const VOICE_NEEDS_AI = "Voice Asks need AI to turn your voice into text. Turn it on in Settings > Privacy > Permissions, or type your Ask.";
