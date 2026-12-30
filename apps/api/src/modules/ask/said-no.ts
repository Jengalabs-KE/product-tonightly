/**
 * The person's own answer about Tilly (C-AI, consent type `ai_assistant`), read here as well as on the phone: after a
 * recorded no their words are not read, listened to or sent to a model.
 *
 * - Only a recorded no refuses. No answer goes through (the website and older builds may never have asked), and the
 *   version of the words is not compared. Signed out nothing is recorded, so nothing changes.
 * - Only a recorded yes lets words go to an outside provider (`saidYes`). With no answer, and signed out, the rules
 *   answer: no model, no web search and no speech to text.
 * - The latest saved answer counts. An answer being saved at this moment is waited for (`latestConsent`), for a few
 *   seconds at most; a longer wait counts as a record that cannot be read.
 * - When the record cannot be read, nobody knows whether there is a no, so a signed-in person's words wait too.
 */
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { latestConsent } from "../consents/switch";

/** A save takes a few short steps. A wait past this means something is wrong, and others must not queue behind it. */
const WAIT = "3s";

/** The latest answer about Tilly, held until the transaction ends. Throws when an answer being saved takes too long. */
export async function latestTilly(tx: Tx, userId: string) {
  await tx`select set_config('lock_timeout', ${WAIT}, true)`;
  return latestConsent(tx, userId, "ai_assistant");
}

/** `go`: may be read. `no`: they said no. `unknown`: the record could not be read. */
export type TillyMay = "go" | "no" | "unknown";

export async function tillyMay(deps: Deps, userId: string | null): Promise<TillyMay> {
  if (!userId) return "go";
  try {
    const last = await deps.db.service(userId, (tx) => latestTilly(tx, userId));
    return last?.granted === false ? "no" : "go";
  } catch (e) {
    deps.log.error("tilly answer not read", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return "unknown";
  }
}

/** True only for a saved yes that could be read: then, and only then, may words go to an outside provider. */
export async function saidYes(deps: Deps, userId: string | null): Promise<boolean> {
  if (!userId) return false;
  try {
    return (await deps.db.service(userId, (tx) => latestTilly(tx, userId)))?.granted === true;
  } catch {
    return false;
  }
}

/** What people read. It says whose choice it was and where to change it, as each app names the place. */
export const SAID_NO = {
  app: "You turned Tilly off. To ask again, open Settings, then Permissions, and turn on \"Tilly, the AI helper\".",
  web: "You turned Tilly off. To ask again, open Me, then Privacy and consents, and turn on \"Tilly, the AI helper\".",
  takeDraft: "You turned Tilly off, so there is no help with writing. You can still write and post your Take yourself.",
} as const;

/** No yes on record: a voice note is not listened to, and a Take's words are only tidied. */
export const NO_YES = {
  voice: "Before you ask by voice, turn on \"Tilly, the AI helper\" in your privacy settings. Or type your question.",
  takeVoice: "Before a voice note, turn on \"Tilly, the AI helper\" in your privacy settings. Or type your Take.",
  takeText: "For help with writing, turn on \"Tilly, the AI helper\" in your privacy settings. This is your note with filler words removed.",
} as const;

/** The record could not be read. */
export const NOT_NOW = "I can't answer right now. You can still search our places and events.";
