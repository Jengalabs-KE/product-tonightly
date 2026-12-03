/**
 * Consent words B17 shows, from docs/legal/07-consent-wording.md v1: the C-MIC ask (first voice
 * note) and the "Settings line" of each consent (Settings › Privacy › Permissions, rule 7: withdraw
 * in one tap). The app is now called Plansy (founder, 30 Nov 2026), so "Tonightly" in the legal text
 * reads "Plansy" here; `me/__tests__/rules.test.ts` compares these words with the document under
 * that one substitution. B37 renames the document in the rename pass.
 */
import type { ConsentWords } from "@/src/shell/consents";
import { C_CON, C_LOC, C_PER } from "@/src/shell/consents";

export type ConsentType = "location" | "contacts" | "microphone" | "notifications" | "sensitive_profile" | "personalisation" | "marketing" | "whatsapp_reminders" | "ai_chat";

/**
 * The same shape as the shell's ConsentWords, for asks the shell does not carry. `ai_chat` is left out
 * on purpose: these words are tracked through analytics, whose consent list has no `ai_chat` yet
 * (packages/analytics is outside this part), so C-AI has its own type and card (`AiWords`).
 */
export type AskWords = Omit<ConsentWords, "id" | "type"> & { id: string; type: Exclude<ConsentType, "ai_chat"> };
export type AiWords = Omit<AskWords, "type"> & { type: "ai_chat" };

export const C_MIC: AskWords = {
  id: "C-MIC",
  type: "microphone",
  version: "c-mic-1",
  title: "Use your microphone?",
  body: "Hold to talk for up to 60 seconds. Plansy turns your voice note into text for your review or search. The recording is deleted once your review is posted, or after 7 days if you don't post it. It's never used to train AI.",
  yes: "Allow microphone",
  no: "Type instead",
  // docs/legal/07 gives C-MIC no "if no" line; the No button already says what happens.
  ifNo: "",
};

/**
 * C-AI v1 (DRAFT for the advocate, docs/legal/07): asked once, before a signed-in person's first Ask to
 * Tilly, typed or spoken. Apple 5.1.2(i): say that the words go to a third-party AI, and ask first.
 * The provider is not named here (the code and the docs do not name one); the document has a marked
 * blank for Nilay. `ask/__tests__/aiConsent.test.tsx` compares these words with the document.
 */
export const C_AI: AiWords = {
  id: "C-AI",
  type: "ai_chat",
  version: "c-ai-1",
  title: "Let Tilly use AI to answer you?",
  body: "Tilly is an AI. To answer you, Plansy sends the words of your Ask, typed or spoken, to an AI provider, a company we pay to run it. We don't send your name or phone number. We keep your Asks for 90 days. If you say no, nothing you type or say is sent to an AI provider.",
  yes: "Yes, let Tilly use AI",
  no: "No, use listings only",
  ifNo: "No problem. Tilly still shows places and events from our listings. Voice Asks, live web search and Tilly's picks for a plan need AI, so they stay off. You can change this any time in Settings.",
};

/** The shell's words with the app's new name (its copy still says Tonightly; B12's rename pass). */
export function plansy<W extends { title: string; body: string; yes: string; no: string; ifNo: string; checkbox?: string }>(w: W): W {
  const r = (s: string) => s.replace(/Tonightly/g, "Plansy");
  return { ...w, title: r(w.title), body: r(w.body), yes: r(w.yes), no: r(w.no), ifNo: r(w.ifNo), ...(w.checkbox !== undefined ? { checkbox: r(w.checkbox) } : {}) };
}

/** The asks Settings can show again when someone turns a consent back on (C-AI is shown by Privacy.tsx with its own card). */
export const ASKS: Partial<Record<ConsentType, AskWords>> = {
  location: plansy(C_LOC),
  contacts: plansy(C_CON),
  personalisation: plansy(C_PER),
  microphone: C_MIC,
};

/** One Settings line per consent (docs/legal/07 "Settings line"), in the order Settings lists them. */
export const SETTINGS_LINES: Array<{ type: ConsentType; label: string; line: string; offNote?: string }> = [
  { type: "location", label: "Location", line: "Used for \"near me\" and fair travel." },
  { type: "contacts", label: "Contacts", line: "Used to find friends already on Plansy.", offNote: "Turning it off deletes your matches." },
  { type: "microphone", label: "Microphone", line: "Only for voice notes." },
  { type: "ai_chat", label: "Tilly and AI", line: "Your Asks go to an AI provider so Tilly can answer.", offNote: "Off: Tilly answers from our own listings only." },
  { type: "personalisation", label: "Personalised picks", line: "Learns what you like from what you open, save, vote for and book.", offNote: "Off stops new learning and deletes your taste profile within 24 hours." },
  { type: "notifications", label: "Plan notifications", line: "When friends vote, when a plan is locked, and before you head out." },
  { type: "whatsapp_reminders", label: "WhatsApp reminders", line: "Only messages about your plans and bookings." },
  { type: "marketing", label: "News and offers", line: "Occasional messages about new features and deals." },
];

/** The latest answer per type from GET /me/consents (rows are append-only; newest wins). */
export function latestConsents<C extends { type: string; granted: boolean; at: string }>(rows: C[]): Map<string, C> {
  const out = new Map<string, C>();
  for (const r of rows) {
    const had = out.get(r.type);
    if (!had || new Date(r.at).getTime() >= new Date(had.at).getTime()) out.set(r.type, r);
  }
  return out;
}
