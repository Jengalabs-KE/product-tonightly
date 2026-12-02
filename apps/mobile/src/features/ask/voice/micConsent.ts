/**
 * C-MIC v1 (docs/legal/07), asked at the first spoken Ask and never before. The words are the
 * document's, with the app's new name (Plansy, founder, 30 Nov 2026); B37 updates the document.
 * Our ask comes first; "Type instead" never triggers the phone's own pop-up (rule 6).
 *
 * Not asked today: the voice button records nothing while there is no free on-device speech-to-text
 * (voice/VoiceSheet.tsx). These words come back in front of the first recording once there is one.
 */
import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import { askKeys } from "../model/caps";

export const C_MIC = {
  id: "C-MIC",
  type: "microphone",
  version: "c-mic-1",
  title: "Use your microphone?",
  body: "Hold to talk for up to 60 seconds. Plansy turns your voice note into text for your review or search. The recording is deleted once your review is posted, or after 7 days if you don't post it. It's never used to train AI.",
  yes: "Allow microphone",
  no: "Type instead",
  ifNo: "You can type your Ask instead.",
} as const;

/** Longest voice note (C-MIC: "up to 60 seconds"). */
export const MAX_SECONDS = 60;

export type MicAnswer = "yes" | "no" | null;

export async function micAnswer(kv: Kv, who: string): Promise<MicAnswer> {
  const v = await kv.get(askKeys.mic(who)).catch(() => null);
  return v === "yes" || v === "no" ? v : null;
}

/**
 * Records the answer: with the API when signed in (ID and version, docs/legal/07 rule 8), and on the
 * phone so we ask once. Signed in, the phone keeps it only once the API has it: if that call fails we
 * ask again next time rather than lose the record. Analytics carries only the type.
 */
export async function answerMic(d: { kv: Kv; who: string; api: Client | null; analytics: Analytics; surface: string }, yes: boolean): Promise<void> {
  d.analytics.track(yes ? "consent_given" : "consent_declined", { type: "microphone" });
  if (d.api) {
    const saved = await d.api.call("recordConsent", { body: { type: "microphone", granted: yes, wordingVersion: C_MIC.version, surface: d.surface } }).then(() => true, () => false);
    if (!saved) return;
  }
  await d.kv.set(askKeys.mic(d.who), yes ? "yes" : "no").catch(() => undefined);
}
