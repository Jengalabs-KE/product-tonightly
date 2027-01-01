// pb6 web: the rules behind Me > Privacy and consents (prototype v3 `privacy` and its turn-off and turn-on screens).
// Contacts, location, health facts and Tilly. Turning one off asks first, then records a withdrawal against the words that
// were agreed to (docs/legal/07 rule 7); the API deletes contact matches and the saved food needs. Turning contacts or
// location on shows the consent words again and records only a Yes. Health facts on goes through the food form.
// Same words as the phone (apps/mobile/src/features/settings/Consents.tsx).
import { C_CON, C_LOC, C_SEN } from "../session/onboarding";

/** What is turned on by reading its words and saying yes. */
export type AskKind = "contacts" | "location" | "ai_assistant";
export type ConsentKind = AskKind | "sensitive_profile";
export type ConsentRow = { type: string; granted: boolean; at: string; wordingVersion: string; surface?: string };

export const SURFACE = "web.privacy";

/** C-AI, exactly as docs/legal/07-consent-wording.md v1 and the phone (apps/mobile/src/features/ask/aiConsent.ts). */
export const C_AI = {
  type: "ai_assistant" as const,
  version: "c-ai-1",
  title: "Ask Tilly, our AI helper?",
  body: "To answer, Plansy sends your question, and the details Tilly needs such as area, time, budget and group size, to an outside AI service: Groq, Cerebras or Google Gemini. When Tilly looks on the web, search words from your question go to Brave Search. We don't send your name, phone number or contacts, so please leave personal details out of your questions. These services may keep what they receive under their own terms. Tilly can get things wrong, so check before you go.",
  yes: "Allow and ask",
  no: "Not now",
  ifNo: "You can still explore places and plan with friends without Tilly.",
};

export const ASK = { contacts: C_CON, location: C_LOC, ai_assistant: C_AI } as const;

export const CONSENT_ROWS: Array<{ type: ConsentKind; title: string; line: string }> = [
  { type: "contacts", title: "Contacts", line: "Used to find friends already on Plansy." },
  { type: "location", title: "Location", line: "Used for \"near me\" and fair travel." },
  { type: "sensitive_profile", title: "Health facts", line: "Allergies, diet and faith. Only used to filter places." },
  { type: "ai_assistant", title: "Tilly, the AI helper", line: "Asks Groq, Cerebras or Google Gemini to answer your questions, and Brave Search for web results." },
];

/** With no answer the switch is off and a question waits at the card (app/(consumer)/ask/AskAnswer.tsx). */
export const TILLY_UNANSWERED = "You haven't answered yet, so we ask you before your first question, except on a plan link.";

/** A save that failed, or got no reply: it may be there all the same. */
export const NOT_SAVED = "We couldn't confirm that your answer was saved.";

/** A no from this browser that the API does not have yet (tillyAnswer.ts). */
export const TILLY_UNSAVED = "Off, not saved yet. No AI service gets your questions from this browser. Your other devices may not know yet.";

/** Said after it when the account holds a yes from another device that this browser had not heard of. Nobody can say which came first. */
export const TILLY_SINCE = "There is also a yes from another device. Answer here if you want to change it.";

export const OFF: Record<ConsentKind, { title: string; body: string; button: string; done: string }> = {
  contacts: {
    title: "Turn off contacts?",
    body: "Plansy stops using your contacts to find friends. Turning it off deletes your matches.",
    button: "Turn off and delete",
    done: "Contacts are off. Your matches are deleted.",
  },
  location: {
    title: "Turn off location?",
    body: "Plansy stops using where you are. Distances stop showing everywhere. We never keep a history of where you've been.",
    button: "Turn off",
    done: "Location is off. Distances stop showing everywhere.",
  },
  sensitive_profile: {
    title: "Turn off health facts?",
    body: "Your allergies, diet and faith rules are deleted at once and we stop filtering places for them. You can add them again any time.",
    button: "Turn off and delete",
    done: "Health facts are off. Your food needs are deleted.",
  },
  ai_assistant: {
    title: "Turn off Tilly?",
    body: "Plansy stops sending your questions to the AI services. You can still explore places and plan with friends without Tilly.",
    button: "Turn off",
    done: "Tilly is off.",
  },
};

/**
 * Said after a yes that follows a no: what does not come back by itself, and where to set it again. Plain
 * notes, not consent words. The phone says the same for its own (apps/mobile/src/features/settings/consents.ts).
 */
const ON_AGAIN: Partial<Record<string, string>> = {
  personalisation: "Suggestions for you are on. Your old taste profile was deleted: in the Plansy app, open Settings, then Interests, and save what you like again. Until then you get no \"New near you\" alerts.",
  notifications: "Notifications are on. Close the Plansy app on your phone and open it again to get them there.",
  whatsapp_reminders: "WhatsApp reminders are on. If your number was linked before, it is linked again. If you sent STOP on WhatsApp, send START there too.",
};

/** The note after a yes: only when the answer before it was a no. */
export function onAgainNote(type: string, before: boolean | undefined): string | null {
  return before === false ? ON_AGAIN[type] ?? null : null;
}

/** The newest answer per type (rows are append-only). */
export function latestConsents<R extends ConsentRow>(rows: readonly R[]): Map<string, R> {
  const out = new Map<string, R>();
  for (const r of rows) {
    const had = out.get(r.type);
    if (!had || new Date(r.at).getTime() >= new Date(had.at).getTime()) out.set(r.type, r);
  }
  return out;
}

/**
 * Things the app cannot do yet: no yes is asked for them. A yes already on record can still be withdrawn.
 * Plain status words, the same as the phone's (apps/mobile/src/features/settings/consents.ts).
 */
export const OPENS_SOON: Partial<Record<ConsentKind, string>> = { contacts: "Finding friends from contacts opens soon." };

/** What tapping a switch does: ask before turning off; show the words (or the food form) before turning on. */
export function tapConsent(type: ConsentKind, on: boolean): "confirm-off" | "ask" | "food" {
  if (on) return "confirm-off";
  return type === "sensitive_profile" ? "food" : "ask";
}

const currentVersion = (type: ConsentKind) => (type === "sensitive_profile" ? C_SEN.version : ASK[type].version);

/** The withdrawal, against the words that were agreed to (or today's, with nothing on record). */
export function withdrawalBody(type: ConsentKind, latest: Map<string, ConsentRow>) {
  return { type, granted: false as const, wordingVersion: latest.get(type)?.wordingVersion ?? currentVersion(type), surface: SURFACE };
}

/**
 * A Yes is recorded with the exact words' version; a No records nothing (it is already off). Except a No to Tilly:
 * an account with no answer is asked again at the next question, here and on the phone, so it is recorded. Also a second
 * one: this page may still show an older No while she was turned on elsewhere.
 */
export function onAnswer(type: AskKind, yes: boolean) {
  return yes || type === "ai_assistant" ? { type, granted: yes, wordingVersion: ASK[type].version, surface: SURFACE } : null;
}
