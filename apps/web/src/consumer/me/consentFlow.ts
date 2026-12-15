// pb6 web: the rules behind Me > Privacy and consents (prototype v3 `privacy` and its turn-off and turn-on screens).
// Contacts, location and health facts. Turning one off asks first, then records a withdrawal against the words that
// were agreed to (docs/legal/07 rule 7); the API deletes contact matches and the saved food needs. Turning contacts or
// location on shows the consent words again and records only a Yes. Health facts on goes through the food form.
// Same words as the phone (apps/mobile/src/features/settings/Consents.tsx).
import { C_CON, C_LOC, C_SEN } from "../session/onboarding";

export type ConsentKind = "contacts" | "location" | "sensitive_profile";
export type ConsentRow = { type: string; granted: boolean; at: string; wordingVersion: string };

export const SURFACE = "web.privacy";

export const ASK = { contacts: C_CON, location: C_LOC } as const;

export const CONSENT_ROWS: Array<{ type: ConsentKind; title: string; line: string }> = [
  { type: "contacts", title: "Contacts", line: "Used to find friends already on Plansy." },
  { type: "location", title: "Location", line: "Used for \"near me\" and fair travel." },
  { type: "sensitive_profile", title: "Health facts", line: "Allergies, diet and faith. Only used to filter places." },
];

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
};

/** The newest answer per type (rows are append-only). */
export function latestConsents<R extends ConsentRow>(rows: readonly R[]): Map<string, R> {
  const out = new Map<string, R>();
  for (const r of rows) {
    const had = out.get(r.type);
    if (!had || new Date(r.at).getTime() >= new Date(had.at).getTime()) out.set(r.type, r);
  }
  return out;
}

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

/** A Yes is recorded with the exact words' version; a No records nothing (it is already off). */
export function onAnswer(type: "contacts" | "location", yes: boolean) {
  return yes ? { type, granted: true as const, wordingVersion: ASK[type].version, surface: SURFACE } : null;
}
