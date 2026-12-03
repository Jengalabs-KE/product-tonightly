/**
 * The AI consent (C-AI, docs/legal/07; Apple 5.1.2(i)). Before a person's first request to Tilly the
 * app asks, in plain words, whether their text may go to an AI provider. The answer is the newest
 * `ai_chat` row in `consents` (append-only; a withdrawal is its own row).
 *
 * The server is where this is enforced, not the phone: no yes on record means no model is called,
 * no speech-to-text host is called, and no live web search runs for that person. The Ask still
 * answers from our own listings, so a no is never an error. Visitors with no account have nowhere
 * to record a yes, so they are always answered from our listings.
 */
import type { Deps } from "../../deps";
import { latestConsent } from "../consents/routes";

/** Same words the phones show in Settings (Privacy › Permissions). */
const WHERE = "Settings > Privacy > Permissions";

export const AI_OFF_NOTE = `AI is off for your Asks, so this answer comes from our own listings only. You can turn it on in ${WHERE}.`;
/** For a visitor with no account: there is nowhere to record a yes, so the way to AI is to sign in. */
export const AI_OFF_SIGNED_OUT = "Sign in to let Tilly use AI and search the web too. These answers come from our own listings.";
export const AI_OFF_VOICE = `Voice notes need AI to turn them into text. Turn it on in ${WHERE}, or type your Ask.`;
export const AI_OFF_PICKS = `AI is off for your account, so Tilly can't pick for this Plan. Turn it on in ${WHERE}, or pitch your own.`;

/** True only when the person's newest answer is a yes. No answer, a no or a withdrawal are all false. */
export async function hasAiConsent(deps: Deps, who: { userId: string; signedIn: boolean }): Promise<boolean> {
  if (!who.signedIn) return false;
  const row = await deps.db.service(who.userId, (tx) => latestConsent(tx, who.userId, "ai_chat"));
  return row?.granted === true;
}
