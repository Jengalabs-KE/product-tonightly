/**
 * Consent words B17 shows, from docs/legal/07-consent-wording.md v1: the C-MIC ask (first voice
 * note) and the "Settings line" of each consent (Settings › Privacy › Permissions, rule 7: withdraw
 * in one tap). The app is called Plansy (founder, 30 Nov 2026), as the legal text now is;
 * `me/__tests__/rules.test.ts` compares these words with the document.
 */
import type { ConsentWords } from "@/src/shell/consents";
import { C_CON, C_LOC, C_PER } from "@/src/shell/consents";
import { C_AI } from "../ask/aiConsent";
import { C_NOT } from "../plan/ui/cNot";

export type ConsentType = "location" | "contacts" | "microphone" | "notifications" | "sensitive_profile" | "personalisation" | "marketing" | "whatsapp_reminders" | "ai_assistant";

/** The same shape as the shell's ConsentWords, for asks the shell does not carry. */
export type AskWords = Omit<ConsentWords, "id" | "type"> & { id: string; type: ConsentType };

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

/** The shell's words, with a guard that turns the old name into Plansy. */
export function plansy<W extends { title: string; body: string; yes: string; no: string; ifNo: string; checkbox?: string }>(w: W): W {
  const r = (s: string) => s.replace(/Tonightly/g, "Plansy");
  return { ...w, title: r(w.title), body: r(w.body), yes: r(w.yes), no: r(w.no), ifNo: r(w.ifNo), ...(w.checkbox !== undefined ? { checkbox: r(w.checkbox) } : {}) };
}

/** The asks Settings can show again when someone turns a consent back on. */
export const ASKS: Partial<Record<ConsentType, AskWords>> = {
  location: plansy(C_LOC),
  contacts: plansy(C_CON),
  personalisation: plansy(C_PER),
  microphone: C_MIC,
  ai_assistant: { ...C_AI },
  notifications: { ...C_NOT },
};

/**
 * Things the app cannot do yet: no screen asks for a yes to them. A yes already on record can still be
 * withdrawn. Plain status words, not consent words. Remove an entry when the thing works.
 */
export const OPENS_SOON: Partial<Record<ConsentType, string>> = {
  contacts: "Finding friends from contacts opens soon.",
  microphone: "Voice notes open soon.",
};

/** One Settings line per consent (docs/legal/07 "Settings line"), in the order Settings lists them. */
export const SETTINGS_LINES: Array<{ type: ConsentType; label: string; line: string; offNote?: string }> = [
  { type: "location", label: "Location", line: "Used for \"near me\" and fair travel." },
  { type: "contacts", label: "Contacts", line: "Used to find friends already on Plansy.", offNote: "Turning it off deletes your matches." },
  { type: "microphone", label: "Microphone", line: "Only for voice notes." },
  { type: "ai_assistant", label: "Tilly, the AI helper", line: "Asks Groq, Cerebras or Google Gemini to answer your questions, and Brave Search for web results." },
  { type: "personalisation", label: "Personalised picks", line: "Learns what you like from what you open, save, vote for and book.", offNote: "Off stops new learning and deletes your taste profile within 24 hours." },
  { type: "notifications", label: "Plan notifications", line: "When friends vote, when a plan is locked, and before you head out." },
  { type: "whatsapp_reminders", label: "WhatsApp reminders", line: "Only messages about your plans and bookings." },
  { type: "marketing", label: "News and offers", line: "Occasional messages about new features and deals." },
];

/**
 * Said after a yes that follows a no: what the no deleted and the yes cannot bring back, and where to
 * set it again. Plain notes, not consent words. The web says the same (src/consumer/me/consentFlow.ts).
 */
export const ON_AGAIN: Partial<Record<ConsentType, string>> = {
  personalisation: "Personalised picks are on. Your old taste profile was deleted: open Settings, then Interests, and save what you like again. Until then you get no \"New near you\" alerts.",
  microphone: "Microphone is on. Voice notes you hadn't posted were deleted, so record them again.",
};

/** Under a permission that is off and that this page has no question for. */
export const ON_ELSEWHERE = "To turn it on again, sign in on the Plansy website and open Privacy.";

/** The latest answer per type from GET /me/consents (rows are append-only; newest wins). */
export function latestConsents<C extends { type: string; granted: boolean; at: string }>(rows: C[]): Map<string, C> {
  const out = new Map<string, C>();
  for (const r of rows) {
    const had = out.get(r.type);
    if (!had || new Date(r.at).getTime() >= new Date(had.at).getTime()) out.set(r.type, r);
  }
  return out;
}
