import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { answerConsent } from "@/src/shell/consent";
import { C_SEN } from "@/src/shell/consents";
import type { Kv } from "@/src/shell/kv";
import { accountKeys } from "@/src/shell/prefs";
import { sensitiveBody, type BudgetKey, type Draft } from "./model";

export interface SaveDeps {
  api: Client;
  analytics: Analytics;
  kv: Kv;
  /** consents.surface, e.g. "ios.onboarding" (docs/legal/07 rule 8). */
  surface: string;
  /** The signed-in account; answers kept on the phone are filed under it and wiped at sign-out. */
  userId: string;
}

export { answerConsent };

/**
 * Answers the API has no place for yet, kept on the phone under the account until it does:
 * start areas (B09's listAreas turns slugs into area IDs), taste picks (needs a taste route), and
 * the budget, which no consent wording covers yet (C-SEN v1 names allergies, diet and faith only).
 */
export interface LocalAnswers {
  areas: string[];
  tastes: string[];
  budget: BudgetKey | null;
}

export async function readLocalAnswers(kv: Kv, userId: string): Promise<LocalAnswers | null> {
  try {
    const raw = await kv.get(accountKeys.localAnswers(userId));
    return raw ? (JSON.parse(raw) as LocalAnswers) : null;
  } catch {
    return null;
  }
}

/** Step 1: persona, on the public profile. */
export async function savePersona(d: SaveDeps, draft: Draft): Promise<void> {
  if (!draft.persona) return;
  await d.api.call("updateMyProfile", { body: { persona: draft.persona } });
}

/**
 * Step 2: allergies, diet and faith. Saved only after the separate C-SEN tick; "Skip" records a
 * no and keeps nothing (docs/legal/07: explicit consent needs the tick, not just Save).
 */
export async function saveDiet(d: SaveDeps, draft: Draft): Promise<void> {
  const granted = draft.sensitiveConsent === true;
  await answerConsent(d, C_SEN, granted);
  if (!granted) return;
  await d.api.call("putMySensitive", { body: sensitiveBody(draft) });
  // Only that an allergy was set, never which (packages/analytics).
  d.analytics.track("allergy_set", { has_any: draft.allergies.length > 0 });
}

/** Step 3: budget, areas and taste picks, kept on the phone for now (see LocalAnswers). */
export async function saveNight(d: SaveDeps, draft: Draft): Promise<void> {
  const local: LocalAnswers = { areas: draft.areas, tastes: draft.tastes, budget: draft.budget };
  await d.kv.set(accountKeys.localAnswers(d.userId), JSON.stringify(local)).catch(() => undefined);
  if (draft.tastes.length > 0) d.analytics.track("taste_picked", { count: draft.tastes.length });
}
